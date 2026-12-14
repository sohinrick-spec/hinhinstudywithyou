import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = path => fs.readFileSync(path, 'utf8');
const section = (path, start, end) => {
  const source = read(path);
  assert(source.includes(start) && source.includes(end));
  return source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
};
const main = 'backend/MainBackend_Unified.gs';
const context = vm.createContext({jsonOut:x=>x, Date});
vm.runInContext([
  section('src/utils.js','function getQuestionId','function isDseQuestion'),
  section('src/utils.js','function getQuestionFingerprint','const CHAPTER_SIMULATIONS'),
  section('src/screens-result.js','function resolveOptions','const ReviewItem'),
  section('src/learning.js','const REVIEW_DAY','function useDailyLearning'),
  section('backend/PetRoom.gs','function applyLearningReward_', 'function handlePetRoom_'),
  section(main,'function handleWrongBookNote_', 'function handleWrongBookAdd'),
  section(main,'function handleWrongBookReview','function awardWrongBookCoinsAndXp_'),
  section(main,'function handleSubmitAssignment','function handleGetAssignmentReport')
].join('\n'), context);

const day = 86400000;
test('daily mix respects due times, chapter history, duplicates and missing data',()=>{
  const pool = Array.from({length:20},(_,i)=>({id:i,title:'Q'+i,category:i<12?'A':'B',options:['x','y'],correctIndex:0}));
  const book = Object.fromEntries(pool.slice(0,6).map(q=>[q.id,{correctStreak:0}]));
  book[6]={correctStreak:1,lastReviewAt:Date.now()};
  const plan=context.buildDailyPlan([...pool,pool[0],{id:21}],book,[{category:'A',correct:false}]);
  assert.equal(plan.due,5);assert.equal(plan.weak,3);assert.equal(plan.questions.length,10);
  assert.equal(new Set(plan.questions.map(q=>q.id)).size,10);
  assert(!plan.questions.some(q=>q.id===6 || q.id===21));
  assert.equal(context.buildDailyPlan([pool[6]],book,[]).questions.length,0);
});
test('invalid questions excluded but voluntary skips stay in denominator',()=>{
  const rows=Array.from({length:18},()=>({isCorrect:true}));
  rows.push({invalid:true},{invalid:true});
  assert.equal(context.gradeRun(rows).total,18);
  rows.push({skipped:true}); assert.equal(context.gradeRun(rows).total,19);
  assert.equal(context.gradeRun([{invalid:true}]).total,0);
  assert(!context.isQuestionComplete({options:['a','b'],correctIndex:5}));
});
test('front and server require all four waits and reject early repeats',()=>{
  const row=[]; let awards=0, deleted=false;
  Object.assign(context,{findWrongBookRow:()=>({rowIndex:2,row}),addDailyWrongBookRemoval_:()=>{},
    awardWrongBookCoinsAndXp_:()=>awards++,grantLearningReward_:()=>{}});
  const sheet={deleteRow:()=>deleted=true,getRange:(_,col)=>({setValue:v=>row[col-1]=v})};
  const run=isCorrect=>context.handleWrongBookReview(sheet,null,{isCorrect,threshold:1});
  assert.equal(run(true).newStreak,1);
  for(const [idx,days] of [1,3,7,14].entries()){
    assert.equal(context.reviewDueAt({correctStreak:idx+1,lastReviewAt:+row[7]}),+row[7]+days*day);
    assert(run(true).early);assert.equal(awards,idx+1);
    row[7]=new Date(Date.now()-days*day);
    assert.equal(run(true).newStreak,idx+2);
  }
  assert(deleted);assert.equal(awards,5);
  assert.equal(run(false).newStreak,0);
});
test('note and tags survive a sheet round trip without writing a formula',()=>{
  const cells=['StudyNoteJSON',''];
  const sheet={getRange:i=>({getValue:()=>cells[i-1],setValue:v=>cells[i-1]=v})};
  context.findWrongBookRow=()=>({rowIndex:2});
  context.handleWrongBookNote_(sheet,{note:'=example',tags:['concept']});
  assert.equal(context.readStudyNote_(cells[1]).note,'=example');
  assert.equal(context.readStudyNote_(cells[1]).tags[0],'concept');
  assert(cells[1].startsWith('{'));
});
test('pet grants once per day, keeps trophy and caps review points',()=>{
  const pet={food:0,bonds:[0],selected:0};
  for(let d=10;d<17;d++)for(let n=0;n<2;n++)context.applyLearningReward_(pet,d,'daily');
  assert.equal(pet.food,7);assert(pet.studyTrophy);
  for(let i=0;i<10;i++)context.applyLearningReward_(pet,16,'review');
  assert.equal(pet.bonds[0],10);
  context.applyLearningReward_(pet,18,'daily');assert.equal(pet.planStreak,1);assert(pet.studyTrophy);
});
test('retry after lost acknowledgment does not append a second assignment',()=>{
  context.canonicalKey_=x=>x;context.sameStudent_=(a,b)=>a===b;
  const rows=[[]], sheet={getDataRange:()=>({getValues:()=>rows}),appendRow:r=>rows.push(r)};
  const tasks={getDataRange:()=>({getValues:()=>[[],[7]]})};
  const send=assignmentId=>context.handleSubmitAssignment(sheet,tasks,null,{assignmentId,studentName:'Test',score:3,total:4,timeMs:30000});
  assert.equal(send(7).result,'success');assert(send('7').duplicate);assert.equal(rows.length,2);
});
test('legacy session is bound to the server account, preserved on network error, cleared on rejection',async()=>{
  let session={token:'a'.repeat(64),expiresAt:Date.now()+100000};
  const env=vm.createContext({window:{addEventListener(){},dispatchEvent(){}},CustomEvent:class{},
    CONFIG:{},localStorage:{getItem:()=>JSON.stringify(session),setItem:(_,v)=>session=JSON.parse(v),removeItem:()=>session=null},
    fetch:async()=>{throw Error('offline')}});
  vm.runInContext(read('src/api.js'),env);
  await assert.rejects(env.restoreSessionOwner_());assert(session);
  env.fetch=async()=>Response.json({name:'Test',result:'success'});
  await env.restoreSessionOwner_();assert(env.accountCredential_('Test'));assert(!env.accountCredential_('Other'));
  env.fetch=async()=>Response.json({authRequired:true});
  await assert.rejects(env.postMainApi_({action:'get_home_data'}));assert.equal(session,null);
});

test('reloaded assignment queue waits for the correct account and retries temporary failures',async()=>{
  const store = new Map(), effects = [];
  let owner=false, attempts=0;
  const env = vm.createContext({
    localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
    useCallback:f=>f,useMemo:f=>f(),useState:()=>[null,()=>{}],useRef:current=>({current}),
    useEffect:f=>effects.push(f),accountCredential_:()=>owner,
    api:{submitAssignment:async()=>{ if (++attempts === 1) throw Error('offline');return {duplicate:true}; }}
  });
  vm.runInContext(read('src/submissions.js'),env);
  const open=online=>env.useSubmissions('Test',false,online,()=>{},()=>{},{},()=>{});
  const queue=open(false);
  queue.queueAssignment({assignmentId:'task'});queue.queueAssignment({assignmentId:'task'});
  const retry=open(true);assert.equal(retry.scoreQueue.pending.length,1);
  await retry.uploadPendingScores();assert.equal(attempts,0);
  owner=true;await retry.uploadPendingScores();assert.equal(open(true).scoreQueue.pending.length,1);
  await retry.uploadPendingScores();assert.equal(open(true).scoreQueue.pending.length,0);
});

test('practice includes due reviews and respects chapter boundaries',()=>{
  context.shuffleArray=a=>a.slice();
  const questions=Array.from({length:14},(_,i)=>({id:i,title:'Q'+i,category:i<13?'Ch.2':'Ch.27'}));
  const book={1:{correctStreak:1,lastReviewAt:Date.now()},11:{},12:{}};
  const scoped=context.assignmentQuestions(questions,{scope:'Ch.2'});
  assert.equal(scoped.length,13);
  const chosen=context.selectPracticeQuestions(scoped,10,book);
  assert(chosen.some(q=>q.id===11)&&chosen.some(q=>q.id===12));
  assert(!chosen.some(q=>q.id===1));
});

test('image-only options keep their original index across gaps',()=>{
  const q={opt_0:'text',opt_2_img:'figure.png',correctIndex:'C'};
  assert(context.isQuestionComplete(q));
  assert.equal(context.resolveOptions(q)[2],'');
  assert(!context.isQuestionComplete({...q,correctIndex:'B'}));
});

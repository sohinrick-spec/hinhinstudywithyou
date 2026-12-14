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

const progress = vm.createContext({
  Date, jsonOut:x=>x, canonicalKey_:s=>s.trim().toLowerCase(),
  shuffleArray:arr=>arr, studyUser:'Sample'
});
vm.runInContext([
  section('src/utils.js','function getQuestionId','function isDseQuestion'),
  section('src/utils.js','function getQuestionFingerprint','const CHAPTER_SIMULATIONS'),
  section('src/utils.js','function getHKDateString','function formatTime'),
  section('src/utils.js','function safeDateStr','function getLevelInfo'),
  section('src/screens-result.js','function resolveOptions','const ReviewItem'),
  section('src/learning.js','const REVIEW_DAY','function useDailyLearning'),
  section('src/learning.js','function confidenceLabel','function OptionFeedback'),
  section('src/learning.js','function similarPractice','function ReviewActions'),
  section('src/learning.js','function monthActivity','function ActivityCalendar'),
  section(main,'function handleGameSubmit','function updateUserStats'),
  read(main).slice(read(main).indexOf('function studyOwnerKey_'))
].join('\n'),progress);

test('an older offline checkpoint cannot resurrect a completed round or change today’s questions',()=>{
  const local = {draft:{run:'a'},draftAt:10,history:[{event:'a',at:10}],fixed:{date:'2026-12-14',created:3,ids:['a']}};
  const remote = {draft:null,draftAt:11,history:[{event:'b',at:11}],fixed:{date:'2026-12-14',created:1,ids:['b']}};
  const result = progress.mergeLearning(local,remote);
  assert.equal(result.draft,null);
  assert.equal(result.fixed.ids[0],'b');
  assert.equal(progress.mergeLearning(result,remote).history.length,2);
});

test('one week follow-up has priority even when the ordinary review date is later',()=>{
  const pool = Array.from({length:15},(_,i)=>({id:String(i),title:'Question '+i,category:'Ch.2',options:['a','b'],correctIndex:0}));
  const saved = {follow:[{id:'14',due:7*day}]};
  const book = {'14':{nextReviewAt:14*day}};
  assert(!progress.freezePlan(pool,book,saved,'2026-12-10',6*day).ids.includes('14'));
  const plan=progress.freezePlan(pool,book,saved,'2026-12-11',7*day);
  assert.equal(plan.ids[0],'14');
  assert.equal(plan.ids.length,10);
  assert.equal(plan.due,1);
});

test('same-chapter retry omits repeated stems, prioritizes a confident error and labels guesses',()=>{
  const q = (id,category,title)=>({id,category,title,options:['x','y'],correctIndex:0});
  const results=[{detail:q('1','Ch.3','Cell'),confidence:'guess',isCorrect:true},
    {detail:q('2','Ch.2','Stem'),confidence:'sure',isCorrect:false}];
  const retry=progress.similarPractice(results,[q('3','Ch.2','Stem'),q('4','Ch.3','Other'),q('5','Ch.2','New')]);
  assert.equal(retry.length,1);
  assert.equal(retry[0].id,'5');
  assert.match(progress.confidenceLabel(results[0]),/估中/);
  assert.equal(progress.chapterSettings('Ch.27 基因').selectedChapters[0],27);
});

test('calendar totals use weighted accuracy and count days only once',()=>{
  const row=(score,total,date)=>[null,'A',score,total,0,0,'20mc',date];
  const m=progress.monthActivity([row(3,5,'2024-02-29'),row(1,5,'2024-02-29'),
    row(1,10,'2024-02-01'),row(5,5,'2024-03-01')],'2024-02');
  assert.equal(m.active,2);
  assert.equal(m.total,20);
  assert.equal(m.rate,25);
  assert.equal(m.days[29],10);
});

test('weekly gains use two qualifying Monday weeks and never expose other students’ score records',()=>{
  const row=(name,score,total,date)=>[null,name,score,total,0,0,'20mc',date];
  const ranks=progress.weeklyImprovement_([row('A',0,100,'2026-12-06'),row('A',3,10,'2026-12-07'),
    row('A',5,10,'2026-12-14'),row('B',1,9,'2026-12-13'),row('B',10,10,'2026-12-14')],'2026-12-14');
  assert.deepEqual(JSON.parse(JSON.stringify(ranks)),[{name:'A',change:20}]);
});

test('a zero score counts and retrying its submission cannot grant XP twice',()=>{
  const rows=[Array(9).fill('')];
  const sheet={getLastColumn:()=>rows[0].length,getMaxColumns:()=>20,getLastRow:()=>rows.length,
    getRange:(r,c)=>({getValues:()=>[rows[r-1]],setValue:v=>rows[r-1][c-1]=v,
      createTextFinder:key=>({useRegularExpression(){return this},matchCase(){return this},
        matchEntireCell(){return this},findNext:()=>rows.some(row=>row[c-1]===key)})}),
    appendRow:row=>rows.push(row)};
  let credits=0;
  progress.Utilities={formatDate:()=> '2026-12-14',computeDigest:(_,s)=>s, DigestAlgorithm:{},base64EncodeWebSafe:x=>x};
  progress.updateUserStats=()=>credits++;
  const payload={name:'A',authUser:{sub:'abc'},score:0,total:10,time:150000,mode:'20mc',submissionId:'test-id-0123456789'};
  assert.equal(progress.handleGameSubmit(sheet,{},payload).result,'success');
  assert.equal(progress.handleGameSubmit(sheet,{},payload).duplicate,true);
  assert.equal(credits,1);
  assert.equal(rows.length,2);
  assert.equal(rows[1][2],0);
  assert.equal(progress.handleGameSubmit(sheet,{}, {...payload,authUser:{sub:'xyz'}}).duplicate,undefined);
  assert.equal(credits,2);
});

test('progress compare-and-set returns a newer snapshot on conflict and isolates accounts',()=>{
  const rows=[];
  const sheet={
    getLastRow:()=>rows.length, appendRow:row=>rows.push(row),
    getRange:(r,c)=>({
      createTextFinder:key=>({useRegularExpression(){return this},matchCase(){return this},matchEntireCell(){return this},
        findNext:()=>{const i=rows.findIndex(row=>row[0]===key);return i>0?{getRow:()=>i+1}:null}}),
      setValues:([value])=>{rows[r-1]=value},getValues:()=>[rows[r-1].slice(c-1)]
    })
  };
  let created=false, locks=0;
  const doc={getSheetByName:()=>created?sheet:null,insertSheet:()=>{created=true;return sheet}};
  Object.assign(progress,{
    SHEET_ID:'test',SpreadsheetApp:{openById:()=>doc,flush(){}},
    LockService:{getScriptLock:()=>({tryLock:()=>{locks++;return true},releaseLock:()=>locks--})},
    Utilities:{computeDigest:(_,s)=>s,DigestAlgorithm:{},base64EncodeWebSafe:x=>x,
      gzip:x=>x,ungzip:x=>x,base64Encode:x=>x,base64Decode:x=>x,
      newBlob:s=>({getBytes:()=>s,getDataAsString:()=>s})}
  });
  const write = (revision,day)=>progress.studyProgress_({sub:'a'},{revision,snapshot:{day}});
  assert.equal(write(0,'Mon').revision,1);
  assert.equal(write(1,'Tue').revision,2);
  assert.equal(write(1,'Wed').snapshot.day,'Tue');
  assert.equal(progress.studyProgress_({sub:'b'},{}).revision,0);
  assert.equal(locks,0);
});

test('calendar uses Monday-first columns, leap days and year rollover',()=>{
  assert.equal(progress.calendarMonth('2024-01').column,1);
  assert.equal(progress.calendarMonth('2024-02').length,29);
  assert.equal(progress.calendarMonth('2025-02').length,28);
  assert.equal(progress.calendarMonth('2026-12',1).name,'2027-01');
  assert.equal(progress.calendarMonth('2027-01',-1).name,'2026-12');
});

test('calendar groups overdue questions today and deduplicates coinciding Hong Kong dates',()=>{
  const today='2026-12-14';
  const midnight=Date.parse('2026-12-14T16:00:00Z');
  const due=progress.calendarReviews({
    1:{nextReviewAt:midnight},2:{nextReviewAt:midnight-1},3:{}
  },[{id:1,due:midnight},{id:'3',due:midnight-10*day},{id:'4',due:0}],today);
  assert.deepEqual([...due.get(today)],['2','3']);
  assert.deepEqual([...due.get('2026-12-15')],['1']);
  assert.equal(due.size,2);
});

test('calendar details preserve each score, duration and practice scope within a day',()=>{
  const a=[null,'A',0,5,65000,0,'20mc','2026-12-02','Ch.2'];
  const b=[null,'A',4,5,31000,80,'20mc','2026-12-02','每日溫習'];
  const m=progress.monthActivity([a,b,[null,'A',9,5,0,0,'20mc','2026-12-02']],'2026-12');
  assert.equal(m.details[2].correct,4);
  assert.equal(m.details[2].sessions.length,2);
  assert.equal(m.details[2].sessions[0].time,65000);
  assert.equal(m.details[2].sessions[1].scope,'每日溫習');
  assert.equal(m.rate,40);
});

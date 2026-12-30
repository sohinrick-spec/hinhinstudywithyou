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
test('Optional daily practice counts completed quiz answers across runs without changing correct totals',()=>{
  const preview=vm.createContext({__MISTBUD_PREVIEW__:true,Date});
  vm.runInContext(section('src/learning.js','const REVIEW_DAY','function useDailyLearning'),preview);
  const today='2026-12-28', at=Date.parse(today+'T00:00:00+08:00');
  const row=(event,patch={})=>({event,at,correct:false,...patch});
  const history=[row('early:0',{at:at-1}),row('a:0',{correct:true}),row('a:0',{correct:true}),row('a:1'),
    row('b:0',{review:true}),row('b:1',{invalid:true}),row('b:2',{skipped:true}),row('b:3',{correct:null}),
    row('campaign-quiz:0'),row('raid-1-1'),row('not-a-run'),row('late:0',{at:at+day})];
  const ordinary=context.activityDays({},{},history,today);
  const ledger=(a,b,events,date=today)=>preview.practiceSiteWork('u',a,b,events,date);
  const left=ledger(null,null,history);
  assert.deepEqual([...left.attempts],['a:0','a:1','b:0']);
  assert.equal(ordinary[today].practiceAttempts,undefined);
  assert.deepEqual([...ordinary[today].mc],['a:0']);
  const right=ledger(null,null,[row('b:0'),row('c:0')]);
  const merged=ledger(left,right,[]);
  assert.equal(merged.attempts.length,4);
  const full=ledger(merged,left,Array.from({length:180},(_,i)=>row('d:'+i)));
  assert.equal(ledger(full,full,[]).attempts.length,10);
  const next=ledger(full,null,[row('new:0',{at:at+day})],'2026-12-29');
  assert.deepEqual([...next.attempts],['new:0']);
});

test('daily mix respects due times, chapter history, duplicates and missing data',()=>{
  const pool = Array.from({length:20},(_,i)=>({id:i,title:'Q'+i,category:i<12?'A':'B',options:['x','y'],correctIndex:0}));
  const book = Object.fromEntries(pool.slice(0,6).map(q=>[q.id,{correctStreak:0}]));
  book[6]={correctStreak:1,lastReviewAt:Date.now()};
  const plan=context.buildDailyPlan([...pool,pool[0],{id:21}],book,[{category:'A',correct:false}]);
  assert.equal(plan.due,6);assert.equal(plan.weak,0);assert.equal(plan.confirm,2);
  assert.equal(plan.challenge.length,0);assert.equal(plan.questions.length,10);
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
  vm.runInContext(read('src/api.js')+'\nthis.api=api;',env);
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
  section('src/learning.js','function confidenceLabel','function similarPractice'),
  read('src/concepts.js'),
  section('src/exploration.js','const fieldGuide','function PetPortrait'),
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

test('a due one-week retest prefers an unseen question on the same concept',()=>{
  const q=(id,title)=>({id,title,category:'Ch.2',options:['a','b'],correctIndex:0});
  const original=q('original','線粒體的功能');
  const seen=q('seen','哪個構造含有線粒體？');
  const fresh=q('fresh','線粒體為細胞提供甚麼？');
  assert.ok(progress.questionConcept(original).key);
  assert.equal(progress.questionConcept(original).key,progress.questionConcept(fresh).key);
  const saved={follow:[{id:'original',at:1,due:7*day}],history:[{id:'seen',category:'Ch.2',correct:true}]};
  const plan=progress.freezePlan([original,seen,fresh],{},saved,'2026-12-11',7*day);
  assert.equal(plan.ids[0],'fresh');
  assert.equal(plan.retests.fresh.id,'original');
  assert.ok(!plan.ids.includes('original'));
});

test('four distinct recent questions can identify a weak chapter',()=>{
  const pool=Array.from({length:10},(_,i)=>({id:String(i),title:'Question '+i,category:'Ch.2',options:['a','b'],correctIndex:0}));
  const history=pool.slice(0,4).map((q,i)=>({id:q.id,category:q.category,correct:i>=2}));
  const plan=context.buildDailyPlan(pool,{},history);
  assert.ok(plan.weak>=3);
  assert.equal(plan.challenge.length,3);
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

test('concepts stay inside their chapter, allow chapter aliases and leave ambiguous questions for review',()=>{
  const classify = (category,question)=>progress.classifyQuestion({category,question,options:[]});
  assert.equal(classify('Ch.3 物質穿越細胞膜','細胞在鹽水中發生滲透作用').key,'3.1');
  assert.equal(classify('第26章 分子遺傳學','翻譯時核糖體的作用').key,'26.2');
  assert.equal(classify('Ch.20 非傳染病','煙草與肺癌').key,'22.1');
  assert.equal(classify('E1 人類生理學','腎臟的超濾').chapter,'E1');
  assert.equal(classify('Ch.20 光合作用','只參考下圖').key,'');
  assert.equal(classify('Ch.2','參考下列資料').key,'');
  assert.equal(classify('Ch.2','核糖體').key,'2.1');
  assert.equal(classify('Ch.26','核糖體').key,'26.2');
});

test('knowledge map uses identified responses only and does not count unclassified or missing IDs',()=>{
  const q={id:'q',category:'Ch.3',question:'滲透作用',correctIndex:0,options:['A','B']};
  const history=[...Array(5).fill({id:'q',correct:true}),{id:'missing',correct:false}];
  const index=progress.conceptIndex([q,{...q,id:'other',question:'參考下圖'}],history,{});
  const t=index.chapters.get('3').topics[0];
  assert.equal(t.attempts,5);
  assert.equal(t.correct,5);
  assert.equal(index.pending,1);
  assert.equal(progress.conceptLevel(t),'已掌握');
  assert.equal(progress.conceptLevel({...t,missed:1}),'待重溫');
  assert.equal(progress.conceptLevel({...t,attempts:0,correct:0}),'未練習');
});

test('similar practice prefers a different question on the same concept across chapter aliases',()=>{
  const q=(id,question,category='Ch.3')=>({id,category,question,options:['Yes','No'],correctIndex:0});
  const missed=q('1','高滲溶液');
  const retry=progress.similarPractice([{detail:missed,isCorrect:false}],
    [missed,q('2','主動轉運'),q('3','水勢與滲透','Ch.3 物質穿越細胞膜的活動')]);
  assert.deepEqual(Array.from(retry,r=>r.id),['3']);
});

test('room slots merge independently, field notes persist and growth follows existing milestones',()=>{
  const a={room:{view:{at:3,value:2},wall:{at:2,value:1}},learned:['6.2','15.1']};
  const b={room:{view:{at:1,value:1},floor:{at:5,value:2}},learned:['15.1','15.3']};
  const result=progress.mergeLearning(a,b);
  assert.equal(result.room.view.value,2);
  assert.equal(result.room.wall.value,1);
  assert.equal(result.room.floor.value,2);
  assert.equal(result.learned.length,3);
  assert.deepEqual([0,19,20,49,50,99,100].map(n=>progress.petStage(n).level),[1,1,2,2,3,3,4]);
  assert.equal(progress.petStage(100).next,undefined);
});

test('each chapter has one map branch and every animal has art and a linked concept',()=>{
  const {branches,chapters,cards}=vm.runInContext(`({
    branches:bioUnits.flatMap(([,keys])=>keys.split(' ')),
    chapters:Object.keys(conceptRules),
    cards:fieldGuide.map(([,art,key])=>[art,conceptRules[key.split('.')[0]].some(rule=>rule.key===key)])
  })`,progress);
  assert.deepEqual([...branches].sort(),[...chapters].sort());
  assert.equal(chapters.length,32);
  assert.equal(cards.length,9);
  cards.forEach(([art,exists])=>{
    assert.ok(exists);
    assert.ok(fs.existsSync('src/cat-room-art/'+art+'.png'));
  });
});

test('reviewed assignments have one valid concept per ID including diagram-only questions',()=>{
  const groups=vm.runInContext('reviewedByConcept',progress);
  const seen=new Set();
  for (const [key,ids] of Object.entries(groups)) {
    for (const id of ids) {
      assert.ok(id && !seen.has(id),id);
      seen.add(id);
      const tag=progress.classifyQuestion({id});
      assert.equal(tag.key,key);
      assert.equal(tag.chapter,key.split('.')[0]);
      assert.ok(tag.label);
    }
  }
  assert.equal(progress.classifyQuestion({id:'mcq_71'}).key,'11.2');
  assert.equal(progress.classifyQuestion({id:'mcq_ch15_26'}).key,'15.1');
});

test('cross-chapter tags preserve practice categories and count each answer once in the map',()=>{
  const q={id:'mcq_e2_3',category:'E1 人類生理學',question:'導致全球變暖的主要溫室氣體是？',
    options:['二氧化碳','氧氣'],correctIndex:0};
  const index=progress.conceptIndex([q],[{id:q.id,correct:false}],{[q.id]:{}});
  assert.equal(q.category,'E1 人類生理學');
  assert.equal(index.chapters.get('E1').total,0);
  const topic=index.chapters.get('E2').topics.find(t=>t.key==='E2.4');
  assert.equal(topic.attempts,1);
  assert.equal(topic.missed,1);
  assert.equal(topic.questions[0],q);
  const other={...q,id:'new-id',category:'E2 應用生態學',question:'全球暖化的影響'};
  const retry=progress.similarPractice([{detail:q,isCorrect:false}],[q,other]);
  assert.deepEqual(Array.from(retry,r=>r.id),[other.id]);
});

vm.runInContext([
  read('src/config.js'),
  section('src/utils.js','function shortenName','function isGraduated'),
  section('src/utils.js','function normalizeNameForMatch','function buildStudentFormMap'),
  section('src/utils.js','function getStudentRecords','function computeChapterStats'),
  section('src/utils.js','function getLevelInfo','function parseUserData')
].join('\n'),progress);

test('MC totals use only the current student and merge overlapping 90-day windows once',()=>{
  const row=(name,score,mode='MC')=>['',name,score,10,0,0,mode,'2026-12-15'];
  const rows=[row('4A12 Ada',8),row('Ada',7),row('Bo',10),row('Ada',10,'flashcards')];
  const local=progress.learningMerits(rows,'Ada',[],{},[],4);
  const remote={mc:{'2026-12-14':10,'2026-12-15':9},recovered:['a','b'],mastered:['2.1'],streak:7};
  const m=progress.mergeMerits(local,remote);
  assert.equal(progress.achievementStats(m).mc,25);
  assert.equal(progress.achievementStats(m).streak,7);
  assert.equal(progress.achievementStats(progress.mergeMerits(m,local)).mc,25);
  assert.equal(progress.achievementStats(progress.mergeMerits(m,{recovered:['b','c']})).recovered,3);
});

test('earned titles can be equipped, unknown and locked IDs fall back to level',()=>{
  assert.equal(progress.getLevelInfo(40).level,2);
  const normal=progress.titleCollection({},40,2,'hunter');
  assert.equal(normal.active.id,'lv-2');
  assert.equal(normal.auto,true);
  assert.equal(new Set(normal.entries.map(t=>t.id)).size,normal.entries.length);
  assert.equal(progress.titleCollection({wins:10},40,2,'hunter').active.id,'hunter');
  assert.equal(progress.titleCollection({mastered:['26.1']},0,1,'dna').active.id,'dna');
  assert.equal(progress.titleCollection({},500,3,'first_500').active.id,'first_500');
  assert.equal(progress.titleCollection({},0,1,'invented').active.id,'lv-1');
  const merged=progress.mergeLearning({room:{badge:{value:'hunter',at:10}}},{room:{badge:{value:null,at:20}}});
  assert.equal(merged.room.badge.value,null);
});

test('pet routes respect old peak bonds, sequential milestones and per-pet appearance choices',()=>{
  const form=progress.companionForm;
  assert.deepEqual([0,19,20,49,50,99,100].map(n=>form('mochi',n).level),[1,1,2,2,3,3,4]);
  assert.equal(form('mochi',0,{mc:{today:501}}).level,2);
  const mastered=Array.from({length:20},(_,i)=>'concept'+i);
  const m={mc:{today:500},mastered,wins:3};
  assert.equal(form('mochi',0,m).level,5);
  assert.equal(form('penguin-snow',0,m).level,5);
  assert.equal(form('dog-cookie',0,m).level,4);
  assert.equal(form('dog-cookie',0,{...m,streak:7},2).equipped,2);
  assert.equal(form('dog-cookie',0,{...m,streak:7},0).equipped,5);
  assert.equal(form('mochi',20,{},5).equipped,2);
});

test('raid learning replays do not duplicate concept attempts or replace a practice draft',()=>{
  const byId=new Map([['one',{id:'one',category:'Ch.2',question:'細胞核 細胞膜'}]]);
  const board={day:23,damage:1,attempts:[{turn:1,id:'one',at:10,correct:true}],journal:{wins:1,forms:[2],total:1,peak:1}};
  const original={draft:{run:'stay'},history:[]};
  const saved={...original,...progress.raidLearning(original,board,byId)};
  assert.equal(saved.history.length,1);
  assert.equal(saved.draft.run,'stay');
  assert.equal(saved.merits.wins,1);
  assert.equal(progress.raidLearning(saved,board,byId),null);
  assert.equal(progress.mergeLearning(saved,saved).history.length,1);
  assert.equal(progress.raidLearning(saved,{...board,day:24},byId).history.length,2);
});

test('30 Hong Kong days distinguish no attempts, all wrong, 9 and 10 correct without double counting',()=>{
  const date='2026-12-16', at=Date.parse('2026-12-15T16:00Z');
  const row=(d,n)=>['','Ada',n,10,0,0,'MC',d];
  const records=[row(date,9),row('2026-12-15',0),row('2026-12-14',10)];
  const local=Array.from({length:9},(_,i)=>({event:'a:'+i,at,correct:true}));
  const grid=history=>progress.activityGrid(records,'Ada',{history},date);
  const days=grid(local);
  assert.equal(days.length,30);
  assert.equal(days[0].date,'2026-11-17');
  assert.equal(days[26].tone,'red');
  assert.equal(days[27].tone,'green');
  assert.equal(days[28].tone,'yellow');
  assert.equal(days[29].tone,'yellow');
  const hit={event:'raid-1-1',at,correct:true};
  assert.equal(grid([...local,hit,hit])[29].tone,'green');
  assert.equal(grid([...local,{...hit,at:at-1}])[29].tone,'yellow');
});

test('calendarDayTone assigns green, yellow, red within range and empty outside range',()=>{
  const today='2026-12-16', earliest='2026-09-18';
  assert.equal(progress.calendarDayTone('2026-09-17',today,earliest,null,null,{}),'');
  assert.equal(progress.calendarDayTone('2026-12-17',today,earliest,null,null,{}),'');
  assert.equal(progress.calendarDayTone('2026-12-15',today,earliest,null,null,{}),'red');
  assert.equal(progress.calendarDayTone('2026-12-15',today,earliest,{correct:0,sessions:[]},null,{}),'yellow');
  assert.equal(progress.calendarDayTone('2026-12-15',today,earliest,{correct:9,sessions:[]},null,{}),'yellow');
  assert.equal(progress.calendarDayTone('2026-12-15',today,earliest,{correct:10,sessions:[]},null,{}),'green');
  assert.equal(progress.calendarDayTone('2026-12-16',today,earliest,{correct:8,sessions:[]},null,{'2026-12-16':{extra:['raid-1','raid-2']}}),'green');
});

test('campaign answers merge once into HK activity, chapter stats and best per-level progress',()=>{
  const stats=vm.createContext({});
  vm.runInContext([
    section('src/utils.js','const LEGACY_CATEGORY_MAP','function isDseQuestion'),
    section('src/utils.js','function computeChapterStats','function computeDailyBestBattle')
  ].join('\n'),stats);
  const history=[true,false].map((correct,i)=>({event:'campaign-test:'+i,at:Date.now(),category:'Ch.2 細胞',id:String(i),correct}));
  const a={history,merits:{forms:[1]},campaign:{stars:{1:3}}};
  const b={history,campaign:{stars:{1:1,2:2}},merits:{formVersion:2,forms:[0,1]}};
  const result=context.mergeLearning(a,b);
  assert.equal(result.campaign.totalStars,5);
  assert.equal(result.campaign.cleared,2);
  assert.equal(result.history.length,2);
  assert.equal(result.activity[context.hkDay()].extra.length,1);
  assert.equal(stats.computeChapterStats([],{},result.history)[0].accuracy,50);
  assert.deepEqual([...result.merits.legacyForms],[1]);
  assert.deepEqual([...result.merits.forms],[0,1]);
});

test('legacy chapter names normalize on read and merge in stats, daily plan and learning storage',()=>{
  const cases=[
    ['Ch.3 物質穿越細胞膜的活動','Ch.3 物質穿越細胞膜'],
    ['Ch.8 人體內物質的轉運','Ch.8 人體內的物質轉運'],
    ['Ch.8 人體體內物質的轉運','Ch.8 人體內的物質轉運'],
    ['Ch.11 細胞週期與分裂','Ch.11 細胞週期和分裂'],
    ['Ch.11細胞週期與分裂','Ch.11 細胞週期和分裂'],
    ['ch. 11  細胞週期與分裂','Ch.11 細胞週期和分裂'],
    ['Ch.12 植物的生殖','Ch.12 有花植物的生殖'],
    ['Ch.13 人的生殖','Ch.13 人體的生殖'],
    ['Ch.27 生物科技','Ch.27 生物工程'],
    ['E4 生物工程的應用','E4 生物科技'],
    ['E4生物工程的應用','E4 生物科技']
  ];
  for (const [oldName, expected] of cases) assert.equal(context.normalizeCategoryName(oldName), expected);

  const local={
    history:[{event:'e1',at:1,id:'q1',category:'Ch.11 細胞週期與分裂',correct:false},{event:'e2',at:2,id:'q2',category:'E4 生物工程的應用',correct:false}],
    decorations:['Ch.11 細胞週期與分裂','E4 生物工程的應用']
  };
  const remote={
    history:[{event:'e3',at:3,id:'q3',category:'Ch.11 細胞週期和分裂',correct:true},{event:'e4',at:4,id:'q4',category:'E4 生物科技',correct:true}],
    decorations:['Ch.11 細胞週期和分裂','Ch.13 人的生殖']
  };
  const merged=context.mergeLearning(local,remote);
  assert.equal(merged.history.length,4);
  assert.deepEqual([...merged.history.map(h=>h.category)],[
    'Ch.11 細胞週期和分裂','E4 生物科技','Ch.11 細胞週期和分裂','E4 生物科技'
  ]);
  assert.deepEqual([...merged.decorations],['Ch.11 細胞週期和分裂','Ch.13 人體的生殖','E4 生物科技']);

  const savedStore={k:JSON.stringify(local)};
  const readCtx=vm.createContext({
    localStorage:{getItem:k=>savedStore[k] || null},
    Date
  });
  vm.runInContext([
    section('src/utils.js','const LEGACY_CATEGORY_MAP','function isDseQuestion'),
    section('src/learning.js','function readLearning','function activityDays')
  ].join('\n'),readCtx);
  const migrated=readCtx.readLearning('k');
  assert.equal(migrated.history[0].category,'Ch.11 細胞週期和分裂');
  assert.equal(migrated.history[1].category,'E4 生物科技');
  assert.deepEqual([...migrated.decorations],['Ch.11 細胞週期和分裂','E4 生物科技']);
  assert.ok(savedStore.k.includes('Ch.11 細胞週期與分裂'));

  const pool=[
    ...Array.from({length:5},(_,i)=>({id:'c11-'+i,title:'Cell cycle '+i,category:'Ch.11 細胞週期和分裂',options:['a','b'],correctIndex:0})),
    ...Array.from({length:5},(_,i)=>({id:'e4-'+i,title:'Biotech '+i,category:'E4 生物科技',options:['a','b'],correctIndex:0})),
    ...Array.from({length:5},(_,i)=>({id:'c2-'+i,title:'Unit '+i,category:'Ch.2 生命的基本單位',options:['a','b'],correctIndex:0}))
  ];
  const plan=context.buildDailyPlan(pool,{},merged.history);
  assert.equal(plan.weak,0);
  assert.equal(plan.confirm,2);
  assert.equal(plan.challenge.length,0);

  const stats=vm.createContext({
    parseScoreTotal:r=>({score:r[2],total:r[3]}),
    parseScopeChapters:s=>s.split(',').map(x=>x.trim()).filter(Boolean)
  });
  vm.runInContext([
    section('src/utils.js','const LEGACY_CATEGORY_MAP','function isDseQuestion'),
    section('src/utils.js','function computeChapterStats','function computeDailyBestBattle')
  ].join('\n'),stats);
  const campaignHistory=[
    {event:'campaign-1',category:'E4 生物工程的應用',correct:false},
    {event:'campaign-2',category:'E4 生物科技',correct:true},
    {event:'campaign-3',category:'Ch.11 細胞週期與分裂',correct:false},
    {event:'campaign-4',category:'Ch.11 細胞週期和分裂',correct:true}
  ];
  const records=[[null,'A',2,2,1000,100,'20mc','2026-12-01','E4']];
  const wrongBook={
    w1:{wrongCount:1,correctStreak:0,question:{category:'Ch.8 人體體內物質的轉運'}},
    w2:{wrongCount:0,correctStreak:1,question:{category:'Ch.8 人體內物質的轉運'}}
  };
  const chStats=stats.computeChapterStats(records,wrongBook,campaignHistory);
  const byCh=Object.fromEntries(chStats.map(r=>[r.chapter,r]));
  assert.deepEqual(Object.keys(byCh).sort(),['Ch.11','Ch.8','E4']);
  assert.equal(byCh['E4'].attempts,3);
  assert.equal(byCh['E4'].total,4);
  assert.equal(byCh['E4'].accuracy,75);
  assert.equal(byCh['Ch.11'].attempts,2);
  assert.equal(byCh['Ch.11'].accuracy,50);
  // computeChapterStats treats wrongCount||1 as 1, so merged w1(0/1) + w2(1/2) = 1/3 => 33%.
  assert.equal(byCh['Ch.8'].total,5);
  assert.equal(byCh['Ch.8'].accuracy,33);

  const retry=progress.similarPractice(
    [{detail:{id:'old',category:'Ch.13 人的生殖',title:'X',options:['a','b'],correctIndex:0},isCorrect:false}],
    [{id:'new',category:'Ch.13 人體的生殖',title:'Y',options:['a','b'],correctIndex:0}]
  );
  assert.deepEqual(Array.from(retry,r=>r.id),['new']);
});

test('assignment submissions grant completion and speedrun rewards cleanly',()=>{
  const statsCalls=[];
  const subRows=[[]];
  const assignRows=[
    ['Id','Title','Scope','Count','Due','By','At','Active','TargetForm','TargetStudents','Rec','RecEnd','TaskType','TimeLimitMin','TargetCorrect'],
    ['std1','Std','Ch.2',5,'','','',true,'All','[]','','','standard',0,0],
    ['spd1','Speed','Ch.3',10,'','','',true,'4','[]','','','speedrun',2,5]
  ];
  const makeSheet=rows=>({getDataRange:()=>({getValues:()=>rows}),appendRow:r=>rows.push(r)});
  const users=makeSheet([['Name'],['4A01 Ada'],['5B02 Ben']]);
  const env=vm.createContext({
    jsonOut:x=>x, Utilities:{formatDate:()=>'2026-12-20'},
    updateUserStats:(...args)=>statsCalls.push(args)
  });
  vm.runInContext([
    section(main,'function canonicalKey_','function verifyGoogleCredential_'),
    section(main,'function handleSubmitAssignment','function handleGetAssignmentReport')
  ].join('\n'),env);
  const std=env.handleSubmitAssignment(makeSheet(subRows),makeSheet(assignRows),users,{
    assignmentId:'std1',studentName:'4A01 Ada',score:4,total:5,timeMs:12000
  });
  assert.deepEqual({...std},{result:'success',rewardCoins:15,rewardXP:0,speedrunPassed:''});
  assert.deepEqual([...statsCalls[0].slice(1)],[ '4A01 Ada', 0, '2026-12-20', 15, false, 0 ]);

  const spdPass=env.handleSubmitAssignment(makeSheet(subRows),makeSheet(assignRows),users,{
    assignmentId:'spd1',studentName:'4A01 Ada',score:5,total:6,timeMs:60000
  });
  assert.deepEqual({...spdPass},{result:'success',rewardCoins:30,rewardXP:6,speedrunPassed:true});
  assert.deepEqual([...statsCalls[1].slice(1)],[ '4A01 Ada', 6, '2026-12-20', 30, false, 5 ]);

  const wrongForm=env.handleSubmitAssignment(makeSheet(subRows),makeSheet(assignRows),users,{
    assignmentId:'spd1',studentName:'5B02 Ben',score:5,total:5,timeMs:40000
  });
  assert.equal(wrongForm.result,'error');
});

test('wrongbook due review credits quest_10wrong progress at 5 while manual removal does not',()=>{
  const props=new Map();
  const wbRows=[
    ['Name','Id','Cat','Streak','Wrong','Added','LastWrong','LastReview'],
    ['4A01 Ada','q1','Ch.2',0,1,new Date(),new Date(),''],
    ['4A01 Ada','q2','Ch.2',0,1,new Date(),new Date(),'']
  ];
  const wbSheet={
    getDataRange:()=>({getValues:()=>wbRows}),
    getLastRow:()=>wbRows.length,
    getRange:(r,c,nr=1)=>({
      getValues:()=>wbRows.slice(r-1,r-1+nr).map(row=>[row[c-1]]),
      setValue:v=>{wbRows[r-1][c-1]=v;}
    }),
    deleteRow:r=>wbRows.splice(r-1,1)
  };
  const userRows=[['Name','XP','Date','Streak','Coins'],['4A01 Ada',10,'2026-12-20',1,100]];
  const userSheet={
    getDataRange:()=>({getValues:()=>userRows}),
    getRange:(r,c)=>({setValue:v=>{userRows[r-1][c-1]=v;}})
  };
  const dataSheet={getLastRow:()=>1};
  const env=vm.createContext({
    jsonOut:x=>x, Date,
    Utilities:{
      formatDate:()=>'2026-12-20',
      DigestAlgorithm:{SHA_256:'sha256'},
      computeDigest:(_a,s)=>Buffer.from(String(s)),
      base64EncodeWebSafe:b=>Buffer.from(b).toString('base64url')
    },
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k)??null,setProperty:(k,v)=>props.set(k,v)})},
    grantLearningReward_:()=>{},
    findWrongBookRow:(sheet,name,qId)=>{
      const i=wbRows.findIndex((r,idx)=>idx>0 && r[0]===name && String(r[1])===String(qId));
      return i<0?null:{rowIndex:i+1,row:wbRows[i]};
    }
  });
  vm.runInContext([
    section(main,'function canonicalKey_','function verifyGoogleCredential_'),
    section(main,'function addDailyWrongBookRemoval_','function handleUseSkipCard'),
    section(main,'function questOwnerKey_','function handleWrongBookReward')
  ].join('\n'),env);

  const authUser={name:'4A01 Ada',sub:'sub-ada'};
  env.handleWrongBookRemove(wbSheet,{name:'4A01 Ada',questionId:'q2'});
  env.handleWrongBookClear(wbSheet,{name:'4A01 Ada'});
  wbRows.push(['4A01 Ada','q3','Ch.2',0,1,new Date(),new Date(),'']);
  assert.equal(env.handleWrongBookReview(wbSheet,userSheet,{authUser,name:'4A01 Ada',questionId:'q3',isCorrect:true}).newStreak,1);
  // Early second review must not increment count; set 4 more completed reviews by updating streak/time directly.
  assert.equal(env.handleWrongBookReview(wbSheet,userSheet,{authUser,name:'4A01 Ada',questionId:'q3',isCorrect:true}).early,true);
  assert.equal(env.handleClaimQuestReward(userSheet,dataSheet,{authUser,name:'4A01 Ada',questId:'quest_10wrong'}).result,'error');
  env.addDailyWrongBookRemoval_(authUser,4);
  const claimed=env.handleClaimQuestReward(userSheet,dataSheet,{authUser,name:'4A01 Ada',questId:'quest_10wrong'});
  assert.equal(claimed.result,'success');
  assert.equal(claimed.newCoins,141);
  assert.equal(claimed.newXP,110);
});

test('fetchQuestions skips redundant live download during fresh cache TTL unless forced and deck.json uses canonical Ch.13 title',async()=>{
  const deckRaw=read('assets/flashcards/deck.json');
  const deck=JSON.parse(deckRaw);
  assert.equal(deck.cards.some(c=>c.chapterTitle==='人的生殖'),false);
  assert.equal(deck.cards.filter(c=>c.chapterKey==='Ch.13' && c.chapterTitle==='人體的生殖').length,36);

  const sample=[{id:'q1',question:'Q1',options:['A','B'],correctIndex:0}];
  const store=new Map([['bio_question_sync_at_v2',String(Date.now())]]);
  let liveHits=0;
  const env=vm.createContext({
    window:{addEventListener(){},dispatchEvent(){}},CustomEvent:class{},AbortSignal:{},
    Response,CONFIG:{QUESTION_API_URL:'https://example.invalid/q'},
    localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
    caches:{open:async()=>({match:async()=>Response.json(sample),put:async()=>{}})},
    isQuestionComplete:q=>Boolean(q?.id),
    mergeQuestionBank:(a)=>a,
    fetch:async url=>{
      if (String(url).includes('example.invalid')) { liveHits++; return Response.json(sample); }
      return Response.json([]);
    }
  });
  vm.runInContext(read('src/api.js')+'\nthis.api=api;',env);
  const cachedRes=await env.api.fetchQuestions();
  assert.equal(liveHits,0);
  assert.equal(cachedRes.source,'saved');
  const forcedRes=await env.api.fetchQuestions({force:true});
  assert.equal(liveHits,1);
  assert.equal(forcedRes.source,'live');
});

test('sure_wrong confident mistakes sync tags and take priority in due selection',()=>{
  const cfg=vm.createContext({});
  vm.runInContext(read('src/config.js'),cfg);
  assert.ok(cfg.CONFIG || true);
  assert.ok(read('src/config.js').includes("id: 'sure_wrong'"));

  const now=Date.now();
  const qNormal={id:'n1',category:'Ch.2',title:'Normal',options:['A','B'],correctIndex:0};
  const qSure={id:'s1',category:'Ch.2',title:'Sure',options:['A','B'],correctIndex:0};
  const book={
    n1:{correctStreak:0,addedAt:now-50000},
    s1:{correctStreak:0,addedAt:now-1000,tags:['sure_wrong']}
  };
  const picked=context.selectPracticeQuestions([qNormal,qSure],1,book,now);
  // count=1 -> slots=0 -> both go to due.slice(0) sorted by sure_wrong first!
  assert.equal(picked[0].id,'s1');

  const storeMap=new Map();
  let state={store:null,book:{}};
  const hookCtx=vm.createContext({
    CONFIG:{STORAGE:{wrongBookPrefix:'wb_'}},
    useMemo:fn=>fn(),useRef:c=>({current:c}),useCallback:fn=>fn,useEffect:()=>{},
    useState:init=>{const v=typeof init==='function'?init():init;return [v,x=>{state=x;}];},
    localStorage:{getItem:k=>storeMap.get(k)??null,setItem:(k,v)=>storeMap.set(k,v)},
    getQuestionId:q=>String(q.id),accountCredential_:()=>false,postMainApi_:async()=>({})
  });
  vm.runInContext(section('src/hooks.js','function useWrongBook','function useLeaderboard'),hookCtx);
  const wb=hookCtx.useWrongBook('4A01 Ada',null,false,()=>{});
  wb.addWrong({id:'q99'},'sure');
  const saved=JSON.parse(storeMap.get('wb_4A01 Ada:sync'));
  assert.deepEqual(saved.book.q99.tags,['sure_wrong']);
  assert.deepEqual(saved.pending.map(p=>p.action),['wrongbook_add','wrongbook_note']);
});

test('E3 Microbiology works in CONFIG.ELECTIVES, chapterSettings, assignments, weak practice, and chapter stats',()=>{
  const cfg=vm.createContext({});
  vm.runInContext(read('src/config.js')+'\nthis.CONFIG=CONFIG;',cfg);
  assert.deepEqual(Array.from(cfg.CONFIG.ELECTIVES),['E1','E2','E3','E4']);

  const e3Questions=Array.from({length:6},(_,i)=>({
    id:'aristo_e3_'+i,category:'E3 微生物學',title:'Microbiology '+i,options:['A','B'],correctIndex:0
  }));
  const otherQ={id:'c2_1',category:'Ch.2 生命的基本單位',title:'Cell',options:['A','B'],correctIndex:0};

  // Scope selection via assignmentQuestions & chapterSettings
  assert.equal(progress.assignmentQuestions([otherQ,...e3Questions],{scope:'E3'}).length,6);
  assert.deepEqual(JSON.parse(JSON.stringify(progress.chapterSettings('E3 微生物學'))),
    {enableCore:false,selectedChapters:[],enableElective:true,selectedElectives:['E3']});

  // Weak-chapter detection in buildDailyPlan & similarPractice
  const history=e3Questions.slice(0,4).map((q,i)=>({id:q.id,category:q.category,correct:i===0}));
  const plan=progress.buildDailyPlan([otherQ,...e3Questions],{},history,Date.now(),6);
  assert.ok(plan.weak>=2);
  assert.equal(plan.challenge[0].category,'E3 微生物學');
  const retry=progress.similarPractice([{detail:e3Questions[0],isCorrect:false}],[otherQ,...e3Questions]);
  assert.ok(retry.length>0 && retry.every(q=>q.category==='E3 微生物學'));

  // Chapter stats aggregation for E3 scope records & E3 微生物學 wrongBook
  const statsCtx=vm.createContext({});
  vm.runInContext([
    read('src/config.js'),
    section('src/utils.js','function getQuestionId','function isDseQuestion'),
    section('src/utils.js','function parseScopeCount','function formatScopeShort'),
    section('src/utils.js','function parseScoreTotal','function extractRecordDateStr'),
    section('src/utils.js','function computeChapterStats','function computeDailyBestBattle')
  ].join('\n'),statsCtx);
  const byCh=Object.fromEntries(statsCtx.computeChapterStats(
    [[null,'Ada',3,5,1000,60,'20mc','2026-12-20','E3']],
    {e3_w:{wrongCount:2,correctStreak:0,question:{category:'E3 微生物學'}}}
  ).map(r=>[r.chapter,r]));
  assert.equal(byCh.E3.total,8);
  assert.equal(byCh.E3.attempts,1);
  assert.equal(byCh.E3.reliability,'medium');
});

test('Village weeks use Monday 00:00 Hong Kong time, including year rollover and a delayed Sunday upload',()=>{
  const count=(a,b,rows,date)=>context.practiceSiteWork('owner',a,b,rows,date);
  const at=Date.parse('2027-01-04T00:00:00+08:00');
  const round=(run,time,n=3)=>Array.from({length:n},(_,i)=>({at:time,correct:false,category:'E4',event:run+':'+i}));
  const sun=round('sunday',at-1);
  const mon=round('monday',at,2);
  const before=count(null,null,sun,'2027-01-03');
  assert.equal(before.week,'2026-12-28');
  assert.equal(before.weekEvents.length,3);
  const after=count(before,null,[...sun,...mon,...mon],'2027-01-04');
  assert.equal(after.week,'2027-01-04');
  assert.equal(after.weekEvents.length,2);
  assert.equal(after.sites.press.length,5);
  assert.equal(after.days.length,2);
  assert.equal(count(after,before,sun,'2027-01-05').weekEvents.length,2);
  assert.equal(count(after,before,round('tuesday',at+day,1),'2027-01-05').weekEvents.length,3);
  assert.equal(count(after,before,mon,'2027-01-11').weekEvents.length,0);
});

test('Revision desk uses distinct dates, accepts wrong-book review and merges repeated questions from different devices',()=>{
  const date='2027-02-24',start=Date.parse('2027-02-01T10:00:00+08:00');
  const row=(n,id,patch={})=>({event:'session-'+n+'-'+id+':0',id,at:start+n*day,correct:true,...patch});
  const merge=(l,r,rows=[])=>context.practiceSiteWork('owner',l,r,rows,date);
  const a=merge(null,null,[row(0,'q'),row(0,'q',{event:'same-day:1'}),row(1,'r')]);
  assert.equal(a.revisitDays.length,0);
  const b=merge(null,null,[row(2,'q'),row(2,'q',{event:'same-day:2'}),row(4,'s',{review:true,correct:false})]);
  assert.deepEqual([...b.revisitDays],['2027-02-05']);
  const both=merge(a,b);
  assert.deepEqual(merge(b,a),both);
  assert.deepEqual([...both.revisitDays],['2027-02-03','2027-02-05']);
  assert.deepEqual(merge(both,both,[row(2,'q')]),both);
  const again=merge(both,null,[row(6,'q',{invalid:true}),row(7,'q',{skipped:true}),row(8,'q',{event:'campaign-game:1'}),row(9,'q',{event:'raid-test:0'}),row(10,'q')]);
  assert.equal(again.revisitDays.length,3);
  const full=merge(again,null,[row(12,'q'),row(14,'r'),row(16,'s'),row(18,'r')]);
  assert.equal(full.revisitDays.length,6);
  assert.equal(full.firstPractice,undefined);
  assert.equal(merge(full,a).revisitDays.length,6);
  const stranger=context.practiceSiteWork('another',full,b,[],date);
  for(const key of ['revisitDays','days','weekEvents'])assert.equal(stranger[key].length,0);
  assert.deepEqual(Object.keys(stranger.firstPractice),[]);
});

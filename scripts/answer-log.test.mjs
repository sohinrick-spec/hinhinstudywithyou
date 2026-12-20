import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {transformSync} from '@babel/core';
import {gzipSync,gunzipSync} from 'node:zlib';

const read=file=>fs.readFileSync(file,'utf8');
function storage() {
  const map=new Map();
  return {getProperty:k=>map.get(k),setProperty:(k,v)=>map.set(k,v),deleteProperty:k=>map.delete(k),
    setProperties:values=>Object.entries(values).forEach(([k,v])=>map.set(k,v))};
}
function backend() {
  const sheets=new Map(), properties=storage(), mail=[];
  const doc={getSheetByName:name=>sheets.get(name),insertSheet(name) {
    const rows=[];
    const sheet={rows,getName:()=>name,getLastRow:()=>rows.length,getMaxRows:()=>1000,
      getDataRange:()=>({getValues:()=>structuredClone(rows)}),
      getRange:(r,c,h,w)=>({
        getValues:()=>rows.slice(r-1,r-1+h).map(row=>row.slice(c-1,c-1+w)),
        setValues:values=>{
          if (sheet.fail && r>1) {sheet.fail=false;throw Error('interrupted')}
          values.forEach((row,i)=>{rows[r-1+i]=Array.from(row)});
        }
      })};
    sheets.set(name,sheet);return sheet;
  }};
  const ctx=vm.createContext({Date,console:{error(){}},jsonOut:x=>x,studyOwnerKey_:()=>'u_pseudonym',
    PropertiesService:{getScriptProperties:()=>properties},SpreadsheetApp:{flush(){}},
    MailApp:{sendEmail:(...args)=>mail.push(args)},Utilities:{
      formatDate:date=>new Date(+date+8*3600000).toISOString().slice(0,7).replace('-',''),
      newBlob:v=>Buffer.from(v),gzip:v=>({getBytes:()=>gzipSync(v)}),ungzip:v=>({getDataAsString:()=>gunzipSync(v).toString()}),
      base64Encode:v=>v.toString('base64'),base64Decode:v=>Buffer.from(v,'base64')
    }});
  vm.runInContext(read('src/answer-rules.js')+read('backend/AnswerLog.gs'),ctx);
  return {doc,ctx,mail,sheets};
}
const user={name:'4A11 Student',email:'s@example.org',sub:'private'};
const event=(i=0)=>({eventId:crypto.randomUUID(),answeredAt:new Date(Date.now()-i*1000).toISOString(),
  questionId:'mcq_CT I',category:'Ch.2',conceptKey:'test',mode:'practice',sessionId:crypto.randomUUID(),
  attemptType:'first',selectedIndex:i%4,correctIndex:1,confidence:'unsure',durationMs:500,
  hintUsed:false,explanationViewed:true,questionHash:'abc'});
test('monthly batch, validation, retry after partial write and anonymous aggregate agree',()=>{
  const {doc,ctx,sheets}=backend();
  doc.insertSheet('QuestionStats').fail=true;
  const events=Array.from({length:5},(_,i)=>event(i));
  const send=rows=>ctx.submitAnswerLog_(doc,user,rows);
  assert.equal(send(Array(101).fill(events[0])).result,'error');
  assert.throws(()=>send(events),/interrupted/);
  const res=send([...events,{...events[0],selectedIndex:8}]);
  assert.deepEqual([res.accepted,res.duplicates,res.skipped],[0,5,1]);
  const stats=doc.getSheetByName('QuestionStats').rows[1];
  assert.deepEqual(stats.slice(3,13),[5,1,2,1,1,1,2500,0,5,0]);
  const logs=[...sheets].filter(([name])=>name.startsWith('AnswerLog_')).flatMap(([,s])=>s.rows.slice(1));
  assert.equal(logs.length,5);
  for(const r of logs) {
    const e=events.find(e=>e.eventId===r[0]);
    assert.deepEqual(r.slice(11,14),[e.selectedIndex,e.correctIndex,e.selectedIndex===e.correctIndex]);
    assert.deepEqual(r.slice(3,5),['u_pseudonym','F.4']);
  }
  assert.doesNotMatch(JSON.stringify(logs),/Student|example.org|private/);
});
test('reports persist before mail, deduplicate by ID and question and limit hourly volume',()=>{
  const {doc,ctx,mail}=backend(), report={reportId:crypto.randomUUID(),questionId:'q0',category:'Ch.2',reason:'其他',comment:'=test',mode:'review',selectedIndex:null};
  const send=(changes={})=>ctx.submitQuestionReport_(doc,user,{...report,...changes});
  assert.equal(send().result,'success');
  assert.equal(send().duplicate,true);
  assert.equal(send({reportId:crypto.randomUUID()}).duplicate,true);
  assert.equal(mail.length,1);
  assert.equal(mail[0][0],'sohinrick@muse.ai');
  assert.equal(mail[0][1],'[題目回報] q0 其他');
  assert.doesNotMatch(mail[0][2],/Student|example.org|private/);
  const deliver=ctx.MailApp.sendEmail;
  ctx.MailApp.sendEmail=()=>{throw Error('quota')};
  for(let i=1;i<10;i++) assert.equal(send({reportId:crypto.randomUUID(),questionId:'q'+i}).result,'error');
  ctx.MailApp.sendEmail=deliver;
  assert.equal(send({questionId:'q1',reportId:crypto.randomUUID()}).result,'success');
  assert.equal(send({questionId:'q1',reportId:crypto.randomUUID()}).duplicate,true);
  assert.equal(mail.length,2);
  assert.equal(send({reportId:crypto.randomUUID(),questionId:'another'}).result,'error');
  assert.equal(send({reason:'invalid'}).result,'error');
  const rows=doc.getSheetByName('QuestionReports').rows;
  assert.equal(rows.length,11);
  assert.deepEqual(rows[1].slice(5,11),["'=test",'u_pseudonym','F.4','review','','open']);
});
test('first displayed choice uses original index for reviewed feedback and offline queue, then merges after login',async()=>{
  const db={},sent=[];let online=false,name='',calls=0;
  const localStorage=new Proxy(db,{get:(o,k)=> k==='setItem'?((key,v)=>o[key]=v):k==='getItem'?(key=>o[key]??null):k==='removeItem'?(key=>delete o[key]):o[k]});
  const ctx=vm.createContext({localStorage,crypto,TextEncoder,document:{hidden:false},getGoogleCredential_:()=>null,
    getAppSession_:()=>name?{name}:null,questionConcept:()=>({key:'existing'}),getQuestionFingerprint:()=> 'stem',
    sendMainApi_:async()=>{calls++;return {json:async()=>({questions:{q:{feedback_status:'reviewed',feedback_2:'原文'}}})}},
    postCheckedMainApi_:async p=>{if(!online)throw Error();sent.push(p.events);return {accepted:p.events.length,duplicates:0,skipped:0}}});
  const code=read('src/answer-rules.js')+read('src/answer-log.js');
  vm.runInContext(transformSync(code,{presets:['@babel/preset-react']}).code,ctx);
  const shuffled=[{origIdx:2},{origIdx:0},{origIdx:3},{origIdx:1}];
  const selected=shuffled[0].origIdx;
  ctx.loadOptionFeedback(['q','q']);ctx.loadOptionFeedback(['q']);
  const row=await vm.runInContext("feedbackCache.get('q')",ctx);
  assert.equal(calls,1);
  assert.equal(ctx.selectedFeedback(row,selected),'原文');
  assert.equal(ctx.selectedFeedback({...row,feedback_status:'draft'},selected),'');
  ctx.recordAnswer({question:{id:'q'},mode:'practice',sessionId:crypto.randomUUID(),selectedIndex:selected,correctIndex:0,started:Date.now()});
  await ctx.flushAnswers();
  const saved=JSON.parse(Object.values(db)[0]).event;
  assert.equal(saved.selectedIndex,2);
  name='student';await ctx.flushAnswers();
  assert.equal(Object.keys(db).length,1);
  online=true;await ctx.flushAnswers();
  assert.equal(sent[0][0].answeredAt,saved.answeredAt);
  assert.equal(sent[0][0].eventId,saved.eventId);
  assert.deepEqual(Object.keys(db),[]);
});

test('FlashCard click and diagnostic panel both use the original option on a shuffled card',()=>{
  const selected=[],state=[];
  let cursor=0;
  const ctx=vm.createContext({React:{createElement:(type,props,...children)=>({type,props,children})},
    useState:init=>{const i=cursor++;if(!(i in state))state[i]=typeof init==='function'?init():init;return [state[i],v=>state[i]=v]},
    useRef:v=>({current:v}),useEffect(){},useMemo:f=>f(),useCallback:f=>f,useToast:()=>()=>{},
    shuffleArray:a=>[a[2],a[0],a[3],a[1]],resolveOptions:q=>q.options,resolveCorrectIndex:Number,isQuestionComplete:()=>true,
    formatText:x=>x,collectImageUrls:()=>[],recordAnswer:e=>selected.push(e),playQuizSound(){},
    QuestionProgressBar:'progress',GameTimer:'timer',StudyIcon:'icon',ImageLightbox:'lightbox',QuestionReport:'report',OptionFeedback:'diagnostic'});
  const jsx=read('src/screens-practice.js').split('function LeaderboardScreen')[0];
  vm.runInContext(transformSync(jsx,{presets:['@babel/preset-react']}).code,ctx);
  const render=()=>{cursor=0;return ctx.FlashCard({data:{id:'q',correctIndex:1,options:['a','b','c','d']},onSubmit(){},
    mode:'practice',sessionId:crypto.randomUUID(),study:true,currentIndex:0,totalCount:1})};
  function find(tree,predicate) {
    if (Array.isArray(tree)) return tree.map(n=>find(n,predicate)).find(Boolean);
    if (!tree || typeof tree!=='object') return;
    return predicate(tree)?tree:find(tree.children,predicate);
  }
  const button=find(render(),n=>n.props?.className?.startsWith('practice-option '));
  button.props.onClick({currentTarget:{blur(){}}});
  assert.equal(selected[0].selectedIndex,2);
  assert.equal(find(render(),n=>n.type==='diagnostic').props.index,2);
});

test('all quiz modes retain their own names, review attempts and source-choice distribution',()=>{
  const {doc,ctx}=backend();
  const modes=['daily','practice','assignment','review','campaign','world_boss','pvp','pet_room'];
  const events=modes.map((mode,i)=>({...event(i),mode,attemptType:mode==='review'?'review':mode==='pet_room'?'retry':'first'}));
  const result=ctx.submitAnswerLog_(doc,user,events);
  assert.equal(result.accepted,8);
  const month=ctx.Utilities.formatDate(new Date(events[0].answeredAt));
  const log=doc.getSheetByName('AnswerLog_'+month).rows.slice(1);
  assert.deepEqual(log.map(row=>row[8]),modes);
  assert.deepEqual(log.map(row=>row[10]),events.map(e=>e.attemptType));
  assert.deepEqual(doc.getSheetByName('QuestionStats').rows[1].slice(3,9),[8,2,2,2,2,2]);
});

test('weeklyCorrectFromLogs_ counts correct answers across all 8 modes, spans months, hides account keys and avoids double counting',()=>{
  const makeSheet=(name,rows)=>({rows,getName:()=>name,getLastRow:()=>rows.length,
    getRange:(r,c,h=1,w=1)=>({
      getValue:()=>rows[r-1]?.[c-1],
      getValues:()=>rows.slice(r-1,r-1+h).map(row=>row.slice(c-1,c-1+w))
    })});
  const header=[...Array(9),'PetRoomV1'];
  const users=[
    header,
    ['4A01 Ada',50,'',1,0,0,0,0,0,JSON.stringify({subject:'sub-ada'})],
    ['4A02 Ben',20,'',1,0,0,0,0,0,JSON.stringify({subject:'sub-ben'})],
    ['4A03 Cam',10,'',1,0,0,0,0,0,''],
    ['4A04 Dan',15,'',1,0,0,0,0,0,JSON.stringify({subject:'sub-dan'})],
    ['訪客 (未登入)',0,'',0,0,0,0,0,0,JSON.stringify({subject:'sub-guest'})]
  ];
  const logRow=(at,key,mode,isCorrect)=>['evt',at,at,key,'F.4','q','Ch.1','k',mode,'s','first',1,1,isCorrect];
  const modes=['daily','practice','campaign','world_boss','pvp','assignment','review','pet_room'];
  const novRows=[
    ['eventId'],
    // Monday 2026-11-30 HK: counts in this week
    logRow('2026-11-30T01:00:00.000Z','u_sub-ada','daily',true),
    // Sunday 2026-11-29 23:59 HK (15:59 UTC): excluded (previous week)
    logRow('2026-11-29T15:59:00.000Z','u_sub-ada','practice',true),
    // Ben only has a wrong answer this week -> must NOT fall back to Data
    logRow('2026-11-30T02:00:00.000Z','u_sub-ben','practice',false)
  ];
  const decRows=[
    ['eventId'],
    ...modes.map((m,i)=>logRow(`2026-12-01T0${i}:00:00.000Z`,'u_sub-ada',m,true)),
    logRow('2026-12-01T10:00:00.000Z','u_sub-ada','campaign',false),
    logRow('2026-12-01T11:00:00.000Z','u_sub-ada','world_boss','TRUE'),
    logRow('2026-12-01T11:00:00.000Z','u_sub-dan','pvp','FALSE'),
    logRow('2026-12-01T12:00:00.000Z','u_sub-guest','practice',true)
  ];
  const sheets=new Map([
    ['AnswerLog_202611',makeSheet('AnswerLog_202611',novRows)],
    ['AnswerLog_202612',makeSheet('AnswerLog_202612',decRows)]
  ]);
  const doc={getSheetByName:n=>sheets.get(n)};
  const main=read('backend/MainBackend_Unified.gs');
  const fn=main.slice(main.indexOf('function weeklyCorrectFromLogs_'),main.indexOf('\n// ==========================================\n// 9.'));
  const ctx=vm.createContext({Date,PET_ROOM_COLUMN_:10,PET_ROOM_HEADER_:'PetRoomV1',
    studyOwnerKey_:u=>'u_'+u.sub,
    canonicalKey_:s=>String(s||'').replace(/^[456][A-Z]\d+\s*/i,'').trim().toLowerCase(),
    dailyRecordDay_:v=>v instanceof Date?new Date(+v+8*3600000).toISOString().slice(0,10):String(v||''),
    Utilities:{formatDate:d=>new Date(+d+8*3600000).toISOString().slice(0,10)}});
  vm.runInContext(read('backend/AnswerLog.gs').split('\n')[0]+'\n'+read('backend/AnswerLog.gs').split('\n')[3]+'\n'+fn,ctx);
  const records=[
    // Ada already in AnswerLog -> must NOT double-count Data score
    [new Date('2026-12-01T00:00:00.000Z'),'4A01 Ada',18,20,60000,90,'20mc','2026-12-01','Ch.1'],
    // Ben only answered wrong in AnswerLog -> must NOT fall back to Data
    [new Date('2026-12-01T00:00:00.000Z'),'4A02 Ben',7,10,60000,70,'20mc','2026-12-01','Ch.1'],
    // Cam has NO AnswerLog rows -> keeps Data mc score
    [new Date('2026-12-01T00:00:00.000Z'),'4A03 Cam',5,10,60000,50,'20mc','2026-12-01','Ch.1'],
    // Dan has 1 wrong AnswerLog row -> must NOT fall back
    [new Date('2026-12-01T00:00:00.000Z'),'4A04 Dan',9,10,60000,90,'20mc','2026-12-01','Ch.1']
  ];
  const result=ctx.weeklyCorrectFromLogs_(doc,makeSheet('Users',users),users,records,'2026-11-30','2026-12-02');
  assert.deepEqual(Array.from(result,r=>Array.from(r)),[['4A01 Ada',10],['4A03 Cam',5]]);
  assert.doesNotMatch(JSON.stringify(result),/u_sub|sub-/);
  assert.equal(ctx.weeklyCorrectFromLogs_({getSheetByName:()=>null},makeSheet('Users',users),users,records,'2026-11-30','2026-12-02'),null);
});

test('computeRankings uses server weeklyCorrect without double counting and falls back to Data records when absent',()=>{
  const utils=read('src/utils.js');
  const fn=utils.slice(utils.indexOf('function computeRankings('),utils.indexOf('\nfunction getStudentRecords('));
  const ctx=vm.createContext({
    getHKDateString:()=>'2026-12-21',
    getWeekStartHK:()=>'2026-12-21',
    extractRecordDateStr:r=>String(r[7]||''),
    parseScoreTotal:()=>null,
    filterTodayMCQRecords:()=>[]
  });
  vm.runInContext(fn,ctx);
  const data={
    users:[['4A01 Ada',50],['4A02 Ben',80],['4A03 Cam',20]],
    records:[[Date.now(),'4A01 Ada',10,10,1000,100,'20mc','2026-12-21','Ch.1']],
    weeklyCorrect:[['4A01 Ada',14],['4A02 Ben',14],['4A03 Cam',6],['訪客 (未登入)',99]]
  };
  const currentRun={name:'4A01 Ada',score:10,total:10,battlePoint:100};
  const withServer=ctx.computeRankings(data,'4A01 Ada',currentRun,Date.now());
  assert.deepEqual(Array.from(withServer.weeklyRank,r=>({name:r.name,correctCount:r.correctCount,totalQuestions:r.totalQuestions})),[
    {name:'4A02 Ben',correctCount:14,totalQuestions:80},
    {name:'4A01 Ada',correctCount:14,totalQuestions:50},
    {name:'4A03 Cam',correctCount:6,totalQuestions:20}
  ]);
  const fallback=ctx.computeRankings({users:data.users,records:data.records},'4A01 Ada',currentRun,Date.now());
  assert.deepEqual(Array.from(fallback.weeklyRank,r=>({name:r.name,correctCount:r.correctCount})),[
    {name:'4A01 Ada',correctCount:20}
  ]);
});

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

function avatarBackendFixture() {
  const members = {
    alice:{name:'4A01 Ada',sub:'alice-private'},
    secondDevice:{name:'4A01 Ada',sub:'alice-private'},
    bob:{name:'4A02 Ben',sub:'bob-private'}
  };
  const sheets = new Map();
  function sheet(rows = []) {
    return {
      rows,
      getLastRow:()=>rows.length,
      getRange:(r,c,h=1,w=1)=>{
        const getValue = ()=>rows[r-1]?.[c-1] || '';
        return {
          getValue,
          getValues:()=>rows.slice(r-1,r-1+h).map(row=>row.slice(c-1,c-1+w)),
          setValues:values=>values.forEach((row,i)=>{rows[r-1+i]=Array.from(row)}),
          createTextFinder:key=>({
            useRegularExpression(){return this},
            matchCase(){return this},
            matchEntireCell(){return this},
            findNext(){
              const idx=rows.findIndex((row,i)=>i>=r-1 && i<r-1+h && row[c-1]===key);
              return idx<0 ? null : {getRow:()=>idx+1};
            }
          })
        };
      }
    };
  }
  const users = sheet([
    ['Name', 'PetRoomV1'],
    [members.alice.name, JSON.stringify({subject:members.alice.sub})],
    [members.bob.name, JSON.stringify({subject:members.bob.sub})]
  ]);
  sheets.set('Users',users);
  const doc = {getSheetByName:name=>sheets.get(name),insertSheet(name){
    const target=sheet();sheets.set(name,target);return target;
  }};
  let writes=0;
  const ctx=vm.createContext({
    SHEET_ID:'mock',PET_ROOM_COLUMN_:2,PET_ROOM_HEADER_:'PetRoomV1',
    jsonOut:result=>result,verifyAppSession_:key=>members[key],verifyGoogleCredential_:()=>null,
    SpreadsheetApp:{openById:()=>doc,flush(){}},
    LockService:{getScriptLock:()=>({tryLock(){writes++;return true},releaseLock(){}})},
    Utilities:{DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(_,value)=>Buffer.from(value),
      base64EncodeWebSafe:bytes=>Buffer.from(bytes).toString('base64url'),base64Decode:value=>Array.from(Buffer.from(value,'base64'))}
  });
  const main = read('backend/MainBackend_Unified.gs');
  const piece=(from,to)=>main.slice(main.indexOf(from),main.indexOf(to,main.indexOf(from)));
  vm.runInContext([
    piece('function canonicalKey_','function sameStudent_'),
    piece('function doPost','// 共用工具').replace(/\/\/ =+\s*$/,''),
    piece('const PLAYER_AVATAR_SHEET_','// One versioned snapshot')
  ].join('\n'),ctx);
  const request=(action,appSession,params={})=>ctx.doPost({postData:{contents:JSON.stringify({action,appSession,...params})}});
  return {request,users,members,sheets,writeCount:()=>writes};
}

const avatarPng = 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAIAAABt+uBvAAAACXBIWXMAAAPoAAAD6AG1e1JrAAABCElEQVR4nO3ZsQ3DMADEQA/nGbhE9u8zQdIYxqs4QBMQfEaKr/uTc/+GcKFz/1UEoADqyUoYFEAxqPd+akwsgGJQJtbqQqtBARSDMrE0qDP/VxDpAIpBmVga1LzHIh1AMSgTa94dF8UAikGZWPMAeawGUAzKxNKg5jEW6QCKQZlY8+i4KAZQDMrEOuT4shpAMSgTS4Oa91ikAygGZWLNu+OiGEAxKBNrHiCP1QCKQZlYGtQ8xiIdQDEoE2seHRfFAIpBmViHHF9WAygGZWJpUPMei3QAxaBMrHl3XBQDKAZlYs0D5LEaQDEoE0uDmsdYpAMoBmVizaPjohhAMSgT65Djy2oA9cSgLzPUth1xCM9KAAAAAElFTkSuQmCC';
test('avatar uploads use verified ownership and are visible across sessions and on the leaderboard',()=>{
  const {request,users,members,sheets,writeCount}=avatarBackendFixture();
  assert.equal(request('avatar_list','unknown',{names:[members.alice.name]}).authRequired,true);
  assert.equal(request('avatar_save','alice',{image:'A'.repeat(48004)}).result,'error');
  assert.equal(request('avatar_save','alice',{image:Buffer.from('<svg/>').toString('base64')}).result,'error');
  assert.equal(sheets.has('PlayerAvatars'),false);
  assert.equal(request('avatar_save','alice',{image:avatarPng}).result,'success');
  assert.equal(request('avatar_get','secondDevice').image,avatarPng);
  assert.equal(request('avatar_get','bob',{name:members.alice.name}).image,'');
  const beforeRead=writeCount();
  const names=[members.alice.name,members.bob.name];
  const publicView=request('avatar_list','bob',{names});
  assert.equal(JSON.stringify(publicView.avatars),JSON.stringify([[members.alice.name,avatarPng]]));
  assert.doesNotMatch(JSON.stringify(publicView),/private|AccountKey/);
  assert.equal(writeCount(),beforeRead);
  assert.equal(request('avatar_list','bob',{names:Array(61).fill(members.alice.name)}).result,'error');
  users.rows.push(['5A09 Ada',JSON.stringify({subject:'other-ada'})]);
  assert.equal(request('avatar_list','bob',{names}).avatars.length,0);
  users.rows.pop();
  assert.equal(request('avatar_save','bob',{image:'',name:members.alice.name}).result,'success');
  assert.equal(request('avatar_get','alice').image,avatarPng);
  assert.equal(request('avatar_save','secondDevice',{image:''}).result,'success');
  assert.equal(request('avatar_get','alice').image,'');
  assert.equal(request('avatar_list','bob',{names}).avatars.length,0);
});

function reportRewardFixture(reportRows, userRows, userFormulas = []) {
  function makeSheet(name, initialRows, initialFormulas = []) {
    const rows = initialRows.map(r => Array.from(r));
    const formulas = initialFormulas.map(r => Array.from(r));
    let maxCols = Math.max(1, ...rows.map(r => r.length));
    const sheet = {
      rows,
      formulas,
      getName: () => name,
      getLastRow: () => rows.length,
      getLastColumn: () => Math.max(0, ...rows.map(r => r.length)),
      getMaxRows: () => 1000,
      getMaxColumns: () => maxCols,
      insertColumnsAfter: (_after, count) => { maxCols += count; },
      appendRow: (row) => { rows.push(Array.from(row)); },
      getDataRange: () => ({ getValues: () => rows.map(r => r.slice(0, Math.max(1, ...rows.map(x => x.length)))) }),
      getRange: (r, c, h = 1, w = 1) => ({
        getValue: () => rows[r - 1]?.[c - 1] ?? '',
        getValues: () => Array.from({ length: h }, (_, i) =>
          Array.from({ length: w }, (_, j) => rows[r - 1 + i]?.[c - 1 + j] ?? '')
        ),
        getFormulas: () => Array.from({ length: h }, (_, i) =>
          Array.from({ length: w }, (_, j) => formulas[r - 1 + i]?.[c - 1 + j] ?? '')
        ),
        isBlank: () => {
          for (let i = 0; i < h; i++) {
            for (let j = 0; j < w; j++) {
              const v = rows[r - 1 + i]?.[c - 1 + j];
              if (v !== '' && v != null) return false;
            }
          }
          return true;
        },
        setValue: (value) => {
          if (!rows[r - 1]) rows[r - 1] = [];
          rows[r - 1][c - 1] = value;
          maxCols = Math.max(maxCols, c);
        },
        setValues: (values) => {
          values.forEach((vals, i) => {
            if (!rows[r - 1 + i]) rows[r - 1 + i] = [];
            vals.forEach((v, j) => {
              if (typeof v === 'string' && v.startsWith('=')) {
                if (!formulas[r - 1 + i]) formulas[r - 1 + i] = [];
                formulas[r - 1 + i][c - 1 + j] = v;
              }
              rows[r - 1 + i][c - 1 + j] = v;
              maxCols = Math.max(maxCols, c + j);
            });
          });
        }
      })
    };
    return sheet;
  }

  const reports = makeSheet('QuestionReports', reportRows);
  const users = makeSheet('Users', userRows, userFormulas);
  const sheets = new Map([['QuestionReports', reports], ['Users', users]]);
  const doc = { getSheetByName: name => sheets.get(name) || null };
  let lockCalls = 0;
  let flushes = 0;
  const ctx = vm.createContext({
    Date,
    console: { error() {}, warn() {} },
    jsonOut: x => x,
    roomStarter: ['pet-bed'],
    studyOwnerKey_: u => 'u_' + u.sub,
    canonicalKey_: s => String(s || '').replace(/^[456][A-Z]\d+\s*/i, '').trim().toLowerCase(),
    LockService: { getScriptLock: () => ({ tryLock: () => { lockCalls++; return true; }, releaseLock() {} }) },
    SpreadsheetApp: { flush: () => { flushes++; } },
    Utilities: {
      formatDate: (d, _tz, fmt) => {
        const iso = new Date(+d + 8 * 3600000).toISOString();
        return fmt === 'yyyyMM' ? iso.slice(0, 7).replace('-', '') : iso.slice(0, 10);
      }
    }
  });
  vm.runInContext(read('src/answer-rules.js') + '\n' + read('backend/AnswerLog.gs') + '\n' + read('backend/PetRoom.gs'), ctx);
  return { doc, reports, users, ctx, lockCalls: () => lockCalls, flushes: () => flushes };
}

test('claimQuestionReportRewards_ migrates 13-col QuestionReports, pays resolved_valid backlog, and preserves formulas', () => {
  const legacyHeaders = 'reportId reportedAt questionId category reason comment accountKey classGroup mode selectedIndex status handledAt resolution'.split(' ');
  const alice = { name: '4A01 Alice', sub: 'alice-sub' };
  const bob = { name: '4A02 Bob', sub: 'bob-sub' };
  const rRow = (id, owner, status) => [id, '2026-12-20T00:00:00.000Z', 'q_' + id, 'Ch.2', '其他', '', owner, 'F.4', 'practice', 0, status, '2026-12-21T00:00:00.000Z', 'fixed'];
  const reportRows = [
    legacyHeaders,
    rRow('rep-alice-valid-001', 'u_alice-sub', 'resolved_valid'),
    rRow('rep-alice-open-0001', 'u_alice-sub', 'open'),
    rRow('rep-alice-invalid-1', 'u_alice-sub', 'resolved_invalid'),
    rRow('rep-alice-valid-002', 'u_alice-sub', 'resolved_valid'),
    rRow('rep-bob-valid-00001', 'u_bob-sub', 'resolved_valid')
  ];
  const userRows = [
    ['Name', 'Total', 'Last', 'Streak', 'Coins', 'Shields', 'DoubleXP', 'Skip', 'Cum', 'PetRoomV1'],
    ['4A01 Alice', 10, '2026-12-20', 2, 50, 1, 0, 0, 8, ''],
    ['4A99 Corrupt', 1, '2026-12-20', 1, 0, 0, 0, 0, 0, '{bad-json']
  ];
  const userFormulas = [[], ['', '', '', '', '', '=SUM(1,0)', '=A2&""', '', '', '']];
  const { doc, reports, users, ctx, lockCalls, flushes } = reportRewardFixture(reportRows, userRows, userFormulas);

  const res = ctx.claimQuestionReportRewards_(doc, users, alice);
  assert.deepEqual(
    { count: res.count, coins: res.coins, reportIds: Array.from(res.reportIds) },
    { count: 2, coins: 200, reportIds: ['rep-alice-valid-001', 'rep-alice-valid-002'] }
  );
  assert.equal(lockCalls(), 1);
  assert.equal(flushes(), 2);
  assert.equal(reports.rows[0][13], 'rewardPaidAt');
  assert.ok(Date.parse(reports.rows[1][13]) > 0);
  assert.equal(reports.rows[2][13] ?? '', '');
  assert.equal(reports.rows[3][13] ?? '', '');
  assert.ok(Date.parse(reports.rows[4][13]) > 0);
  assert.equal(reports.rows[5][13] ?? '', '');

  assert.equal(users.rows[1][4], 250);
  assert.equal(users.rows[1][5], '=SUM(1,0)');
  assert.equal(users.rows[1][6], '=A2&""');
  assert.equal(users.rows[1][8], 8);
  const state = JSON.parse(users.rows[1][9]);
  assert.equal(state.subject, 'alice-sub');
  assert.deepEqual(state.reportRewardIds, ['rep-alice-valid-001', 'rep-alice-valid-002']);

  // Bob's row remains untouched until Bob syncs.
  assert.equal(reports.rows[5][13] ?? '', '');
  assert.equal(users.rows.length, 3);
  const bobRes = ctx.claimQuestionReportRewards_(doc, users, bob);
  assert.equal(bobRes.coins, 100);
  assert.equal(users.rows.length, 4);
  assert.equal(users.rows[3][0], '4A02 Bob');
  assert.equal(users.rows[3][4], 100);
  assert.ok(Date.parse(reports.rows[5][13]) > 0);
});

test('claimQuestionReportRewards_ is idempotent by reportId, skips lock when clean, backfills rewardPaidAt, and PetRoom hides receipt IDs', () => {
  const headers = 'reportId reportedAt questionId category reason comment accountKey classGroup mode selectedIndex status handledAt resolution rewardPaidAt'.split(' ');
  const alice = { name: '4A01 Alice', sub: 'alice-sub' };
  const row = (id, paid = '') => [id, '2026-12-20T00:00:00.000Z', 'q_' + id, 'Ch.2', '其他', '', 'u_alice-sub', 'F.4', 'practice', 0, 'resolved_valid', '2026-12-21T00:00:00.000Z', 'fixed', paid];
  const { doc, reports, users, ctx, lockCalls } = reportRewardFixture(
    [
      headers,
      row('rep-dup-0000000001'),
      row('rep-dup-0000000001')
    ],
    [
      ['Name', 'Total', 'Last', 'Streak', 'Coins', 'Shields', 'DoubleXP', 'Skip', 'Cum', 'PetRoomV1'],
      ['4A01 Alice', 10, '2026-12-20', 2, 20, 0, 0, 0, 5, JSON.stringify({
        subject: 'alice-sub', version: 3, loginDay: 20810, food: 0, selected: 0,
        day: 1, bonds: [0], owned: ['mochi'], fed: false, fedPets: [], interactions: [],
        surprise: null, surpriseUsed: false, roomOwned: ['pet-bed'], reportRewardIds: []
      })]
    ]
  );

  // Duplicate reportId across two rows credits 100 only once and stamps both rows.
  const first = ctx.claimQuestionReportRewards_(doc, users, alice);
  assert.deepEqual(
    { count: first.count, coins: first.coins, reportIds: Array.from(first.reportIds) },
    { count: 1, coins: 100, reportIds: ['rep-dup-0000000001'] }
  );
  assert.equal(users.rows[1][4], 120);
  assert.ok(Date.parse(reports.rows[1][13]) > 0);
  assert.ok(Date.parse(reports.rows[2][13]) > 0);

  // Second call returns null without acquiring the script lock.
  const beforeLock = lockCalls();
  assert.equal(ctx.claimQuestionReportRewards_(doc, users, alice), null);
  assert.equal(lockCalls(), beforeLock);
  assert.equal(users.rows[1][4], 120);

  // Clearing rewardPaidAt (simulating crash after wallet write) backfills timestamp without double paying.
  reports.rows[1][13] = '';
  const recovered = ctx.claimQuestionReportRewards_(doc, users, alice);
  assert.equal(recovered, null);
  assert.equal(users.rows[1][4], 120);
  assert.ok(Date.parse(reports.rows[1][13]) > 0);

  // PetRoom response must strip internal reportRewardIds.
  const petRes = ctx.handlePetRoom_(users, { authUser: alice, command: 'get' }, null);
  assert.equal(petRes.result, 'success');
  assert.equal('reportRewardIds' in petRes.room, false);
});

test('app.js shows question report reward toast once per reportId', () => {
  const app = read('src/app.js');
  const start = app.indexOf('const shownReportRewardsRef = useRef(new Set());');
  const end = app.indexOf('}, [leaderboardData, toast]);', start) + '}, [leaderboardData, toast]);'.length;
  assert.ok(start > 0 && end > start);
  const snippet = app.slice(start, end);
  const messages = [];
  const refs = [];
  const ctx = vm.createContext({
    useRef: init => { const r = { current: init }; refs.push(r); return r; },
    useEffect: fn => fn(),
    toast: (msg, type, duration) => messages.push({ msg, type, duration }),
    leaderboardData: null
  });
  const runWith = data => {
    ctx.leaderboardData = data;
    vm.runInContext(`(function(){ ${snippet.replace('const shownReportRewardsRef = useRef(new Set());', 'if(!globalThis._shownRef) globalThis._shownRef = useRef(new Set()); const shownReportRewardsRef = globalThis._shownRef;')} })()`, ctx);
  };
  runWith({ reportReward: { count: 1, coins: 100, reportIds: ['r1'] } });
  runWith({ reportReward: { count: 1, coins: 100, reportIds: ['r1'] } });
  runWith({ reportReward: { count: 2, coins: 200, reportIds: ['r2', 'r3'] } });
  assert.deepEqual(messages.map(m => m.msg), [
    '多謝你回報，題目已修正，獎勵 100 金幣',
    '多謝你回報，題目已修正，獎勵 200 金幣（2 條回報）'
  ]);
});

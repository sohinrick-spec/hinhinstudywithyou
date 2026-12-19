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

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';

class Sheet {
  constructor(rows=[]) { this.rows=rows }
  appendRow(row){this.rows.push(row)}
  getLastRow(){ return this.rows.length }
  getMaxRows(){ return 1000 }
  getRange(row,col,n=1,width=1) {
    const idx=row-1, start=col-1;
    const getValues=()=>Array.from({length:n},(_,i)=>Array.from({length:width},(_,j)=>this.rows[idx+i]?.[start+j]??''));
    const setValues=data=>data.forEach((r,i)=>r.forEach((v,j)=>{(this.rows[idx+i]??=[])[start+j]=v}));
    return {getValue:()=>getValues()[0][0],getValues,setValues,setValue:value=>setValues([[value]]),getFormulas:()=>Array.from({length:n},()=>Array(width).fill('')),
      clearContent:()=>this.rows.splice(idx,n)};
  }
}

function fixture() {
  let now=Date.parse('2026-12-15T04:55:00+08:00'),locked=false;
  const users=['Ada','Bo','Cy'].map((name,i)=>({name,sub:'sub-'+i}));
  const wallet=new Sheet([['Name'],...users.map(u=>[u.name,0,'',0,30,0,0,0,0,JSON.stringify({subject:u.sub})])]);
  const wrong=new Sheet([['Name','ID'],['Ada','old'],['Bo','missing']]);
  const sheets={Users:wallet,WrongBook:wrong}, cache=new Map();
  const doc={getSheetByName:n=>sheets[n],insertSheet:n=>(sheets[n]=new Sheet())};
  const feed=[[{id:'live',question:'Live',options:['x','y'],correctIndex:'B'}],
    [{id:'old',question:'Past',options:['x','',''],opt_2_img:'https://img.test/old',correctIndex:2}],
    [{id:'old',before:{opt_2_img:'https://img.test/old'},after:{opt_2_img:'https://img.test/fixed'}}]];
  const ctx=vm.createContext({
    Date:class extends Date {static now(){return now}},jsonOut:x=>x, Utilities:{getUuid:randomUUID},SpreadsheetApp:{flush(){}},
    CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v),putAll:obj=>Object.entries(obj).forEach(([k,v])=>cache.set(k,v)),
      getAll:keys=>Object.fromEntries(keys.filter(k=>cache.has(k)).map(k=>[k,cache.get(k)])),remove:k=>cache.delete(k)})},
    UrlFetchApp:{fetchAll:()=>{assert.ok(!locked);return feed.map(rows=>({getContentText:()=>JSON.stringify(rows)}))}},
    LockService:{getScriptLock:()=>({tryLock:()=>{assert.ok(!locked);return locked=true},releaseLock:()=>{locked=false}})}
  });
  const main=fs.readFileSync('backend/MainBackend_Unified.gs','utf8');
  vm.runInContext([main.slice(main.indexOf('function canonicalKey_'),main.indexOf('function sameStudent_')),
    main.slice(main.indexOf('function getWrongBookSheet('),main.indexOf('function addDailyWrongBookRemoval_')),
    fs.readFileSync('backend/PetRoom.gs','utf8'),fs.readFileSync('backend/WorldBoss.gs','utf8')].join('\n'),ctx);
  const status=i=>ctx.worldBoss_(doc,users[i],{command:'status'});
  const draw=i=>{const s=status(i);return ctx.worldBoss_(doc,users[i],{command:'draw',day:s.day,turns:s.turns})};
  const answer=(i,s,choice)=>ctx.worldBoss_(doc,users[i],{command:'answer',day:s.day,token:s.question.token,choice});
  const change=(i,patch)=>{
    const row=sheets.WorldBossV1.rows[i+1];
    row[0]=JSON.stringify({...JSON.parse(row[0]),...patch});
  };
  const journal=i=>ctx.worldBoss_(doc,users[i],{command:'status',journal:true}).journal;
  return {status,draw,answer,change,wallet,ctx,doc,users,wrong,journal,advance:ms=>now+=ms,coins:()=>wallet.rows.slice(1).map(r=>r[4])};
}

test('private wrong-book questions preserve image indexes and use random fallback only when needed',()=>{
  const b=fixture(), s=b.draw(0);
  assert.equal(s.question.id,'old');
  assert.equal(s.question.fromBook,true);
  assert.equal(s.question.options.find(o=>o.index===2).image,'https://img.test/fixed');
  assert.equal(s.question.correct,undefined);
  assert.equal(b.draw(1).question.fromBook,false);
  assert.equal(b.draw(2).question.fromBook,false);
  assert.equal(JSON.stringify(b.status(2)).includes('sub-'),false);
  assert.equal(b.answer(0,s,2).hp,999);
  assert.equal(b.status(1).hp,999);
  assert.equal(b.answer(0,s,2).damage,1);
  assert.equal(b.draw(0).question.id,'old');
});

test('one active question across devices, expired and replayed requests deduct at most one HP',()=>{
  const b=fixture(), s=b.draw(0);
  assert.equal(s.question.expires-s.now,60000);
  assert.equal(b.draw(0).question.token,s.question.token);
  b.advance(59999);
  assert.equal(b.status(0).lives,20);
  b.advance(1);
  const expired=b.answer(0,s,2);
  assert.equal(expired.lives,19);
  assert.equal(expired.feedback.timedOut,true);
  assert.equal(b.answer(0,s,2).lives,19);
  const fresh=b.draw(0);
  assert.equal(b.answer(0,s,2).question.token,fresh.question.token);
  for(let i=0;i<19;i++) b.answer(0,b.draw(0),0);
  assert.equal(b.draw(0).lives,0);
  assert.equal(b.draw(0).question,undefined);
  assert.equal(b.status(1).lives,20);
});

test('last HP resolves once, pays dead and offline contributors, omits 9 damage, and prevents duplicate payouts',()=>{
  const b=fixture();
  b.draw(0);const s=b.draw(1),late=b.draw(2);
  b.change(0,{damage:10,errors:20,current:null});
  b.change(1,{damage:980});
  b.change(2,{damage:9});
  const won=b.answer(1,s,s.question.id==='live'?1:2);
  assert.equal(won.hp,0);
  assert.equal(won.lastHit,'Bo');
  assert.equal(won.players,3);
  assert.equal(b.status(0).paid,true);
  assert.equal(b.status(0).rank,2);
  assert.equal(b.answer(2,late,1).damage,9);
  assert.equal(b.draw(2).question,undefined);
  assert.deepEqual(b.coins(),[530,530,30]);
  b.change(1,{settled:false});
  b.status(2);
  assert.deepEqual(b.coins(),[530,530,30]);
});

test('05:00 Hong Kong rollover discards stale answers and incomplete raids without reward',()=>{
  const b=fixture();
  b.advance(299999);
  const s=b.draw(0);
  b.change(0,{damage:999});
  b.advance(1);
  const next=b.answer(0,s,2);
  assert.equal(next.day,s.day+1);
  assert.equal(next.hp,1000);
  assert.equal(next.lives,20);
  assert.equal(next.players,0);
  assert.equal(next.form,(s.form+1)%7);
  assert.ok(b.draw(0).question);
  assert.deepEqual(b.coins(),[30,30,30]);
});

test('first draw after reset ignores an outstanding question, and top ten use shared ranks',()=>{
  const b=fixture();
  b.draw(0);b.advance(300000);
  assert.ok(b.draw(0).question);
  const now=Date.now(),day=b.ctx.bossDay_(now);
  const players=Array.from({length:15},(_,i)=>({sub:String(i),name:'User'+i,day,joined:i,damage:i>>1,errors:0}));
  const s=b.ctx.bossSnapshot_(players,players[0],now);
  assert.equal(s.leaders.length,10);
  assert.equal(s.rank,14);
  assert.equal(s.leaders[1].rank,s.leaders[2].rank);
});

test('1,000 accepted hits from independent players end a raid and pay both wallets just once',()=>{
  const b=fixture();
  for(let i=0;i<1000;i++){
    const player=i%2;
    const s=b.draw(player);
    const hit=b.answer(player,s,s.question.id==='live'?1:2);
    assert.equal(hit.hp,999-i);
    assert.equal(hit.lives,20);
    if (i===998) assert.deepEqual(b.coins(),[30,30,30]);
  }
  assert.equal(b.status(0).damage,500);
  assert.equal(b.status(1).damage,500);
  assert.equal(b.status(0).lastHit,'Bo');
  assert.deepEqual(b.coins(),[530,530,30]);
});

test('an interrupted award completes after the reset without paying the first wallet twice',()=>{
  const b=fixture();
  const s=b.draw(0);
  b.draw(1);
  b.change(0,{damage:989});
  b.change(1,{damage:10});
  const range=b.wallet.getRange.bind(b.wallet);
  b.wallet.getRange=(row,...args)=>{
    if (row===3) throw new Error('simulated interruption');
    return range(row,...args);
  };
  assert.throws(()=>b.answer(0,s,2),/simulated interruption/);
  assert.deepEqual(b.coins(),[530,30,30]);
  b.wallet.getRange=range;
  b.advance(300000);
  assert.equal(b.status(1).hp,1000);
  assert.deepEqual(b.coins(),[530,530,30]);
  assert.ok(b.draw(0).question);
  assert.deepEqual(b.coins(),[530,530,30]);
});

test('wrong or timed-out attempts reach only the owner’s review and wrong book once',()=>{
  const b=fixture(), s=b.draw(0);
  const missed=b.answer(0,s,0);
  assert.equal(missed.mistakes[0].answer,2);
  assert.equal(missed.mistakes[0].choice,0);
  b.answer(0,s,0);
  assert.equal(b.wrong.rows[1][4],1);
  assert.equal(b.status(1).mistakes.length,0);
  assert.equal(b.status(1).attempts.length,0);
  const t=b.draw(2);
  b.advance(60000);
  assert.equal(b.status(2).mistakes[0].choice,null);
  assert.equal(b.wrong.rows.at(-1)[1],t.question.id);
  assert.equal(b.status(2).attempts.length,1);
  assert.equal(b.wrong.rows.at(-1)[4],1);
  assert.equal(b.draw(2).question.fromBook,true);
});

test('journal archives a kill once, keeps personal best and limits each guide to contributors',()=>{
  const b=fixture(), s=b.draw(0);
  b.draw(1);
  b.change(0,{damage:2});
  b.change(1,{damage:1497});
  b.answer(0,s,2);
  assert.equal(b.journal(0).legacyForms[0],s.form);
  assert.equal(b.journal(0).forms.length,0);
  assert.equal(b.journal(2).legacyForms.length,0);
  assert.equal(b.journal(0).wins,1);
  assert.equal(b.journal(0).peak,3);
  assert.equal(b.journal(2).wins,0);
  assert.equal(b.journal(2).forms.length,0);
  assert.equal(b.coins()[0],30);
  b.advance(300000);
  assert.equal(b.journal(0).history.length,1);
  const today=b.draw(0);
  b.answer(0,today,2);
  assert.equal(b.journal(0).total,4);
  assert.equal(b.journal(0).peak,3);
  assert.equal(b.journal(1).history[0].damage,1497);
  assert.equal(b.journal(2).history[0].damage,0);
  assert.equal(JSON.stringify(b.journal(0)).includes('sub-'),false);
  b.advance(86400000);
  b.draw(0);
  assert.equal(b.journal(0).history[0].hp,999);
  assert.equal(b.journal(0).wins,1);
  assert.equal(b.journal(0).history.length,2);
  assert.equal(b.journal(0).total,4);
});

test('recent attacks show server names, cumulative damage and selected title codes only',()=>{
  const b=fixture(), day=b.status(0).day;
  const s=b.ctx.worldBoss_(b.doc,b.users[0],{command:'draw',badge:'lv-3',day,turns:0});
  b.answer(0,s,2);
  b.advance(1200);
  const second=b.draw(1);
  const latest=b.answer(1,second,second.question.id==='old'?2:1);
  assert.equal(latest.recent[0].name,'Bo');
  assert.equal(latest.recent[1].damage,1);
  assert.equal(latest.leaders.find(p=>p.name==='Ada').badge,'lv-3');
  assert.equal(latest.journal,undefined);
  assert.equal(JSON.stringify(latest.recent).includes('sub-'),false);
  assert.equal(b.status(2).mistakes.length,0);
});

test('rollover can retry after archive succeeded but clearing the daily sheet failed',()=>{
  const b=fixture();
  b.answer(0,b.draw(0),2);
  const sheet=b.doc.getSheetByName('WorldBossV1');
  const get=sheet.getRange.bind(sheet);
  sheet.getRange=(...args)=>({...get(...args),clearContent(){throw new Error('lost connection')}});
  b.advance(300000);
  assert.throws(()=>b.draw(0),/lost connection/);
  sheet.getRange=get;
  b.draw(0);
  assert.equal(b.doc.getSheetByName('WorldBossArchiveV1').getLastRow(),2);
  assert.equal(b.journal(0).total,1);
});

test('home preview is read-only even with an expired question and does not expose personal data',()=>{
  const b=fixture();
  const preview=()=>b.ctx.worldBoss_(b.doc,b.users[0],{command:'preview'});
  assert.equal(preview().hp,1000);
  assert.equal(b.doc.getSheetByName('WorldBossV1'),undefined);
  b.answer(0,b.draw(0),2);
  b.draw(0);
  b.advance(61000);
  assert.equal(preview().hp,999);
  assert.deepEqual(Object.keys(preview()).sort(),['day','form','hp','result']);
  assert.equal(b.wrong.rows[1][4],undefined);
  b.advance(300000);
  assert.equal(preview().hp,1000);
});

test('chain grades once, draws within the response, reuses the book and stops on mistakes or victory',()=>{
  const b=fixture();
  const chain=(s,choice)=>b.ctx.worldBoss_(b.doc,b.users[0],{command:'answer',chain:true,
    token:s.question.token,previousId:s.question.id,day:s.day,choice});
  const first=b.draw(0);
  b.advance(5000);
  const read=b.wrong.getRange.bind(b.wrong);
  b.wrong.getRange=()=>{throw new Error('unexpected read')};
  const hit=chain(first,2);
  assert.equal(hit.hp,999);
  assert.equal(hit.question.expires-hit.now,60000);
  assert.notEqual(hit.question.token,first.question.token);
  assert.equal(hit.question.correct,undefined);
  assert.equal(chain(first,2).question.token,hit.question.token);
  b.wrong.getRange=read;
  const miss=chain(hit,0);
  assert.equal(miss.question,undefined);
  assert.equal(miss.lives,19);
  b.wrong.getRange=()=>{throw new Error('draw after a miss must reuse the cached wrong book')};
  assert.ok(b.draw(0).question);
  b.wrong.getRange=read;
  b.change(0,{current:null});
  const last=b.draw(0);
  b.change(0,{damage:999});
  const kill=chain(last,2);
  assert.equal(kill.hp,0);
  assert.equal(kill.question,undefined);
});

test('prepare preloads queue and image URLs without lock or sheet writes, and draw pops from cache',()=>{
  const b=fixture();
  const prep=b.ctx.worldBoss_(b.doc,b.users[0],{command:'prepare'});
  assert.equal(prep.result,'success');
  assert.equal(prep.queueSize,5);
  assert.deepEqual(Array.from(prep.nextImages),['https://img.test/fixed']);
  assert.equal(prep.question,undefined);
  assert.equal(b.doc.getSheetByName('WorldBossV1'),undefined);
  const readWrong=b.wrong.getRange.bind(b.wrong);
  b.wrong.getRange=()=>{throw new Error('unexpected WrongBook read during cached draw')};
  const drawn=b.draw(0);
  assert.equal(drawn.question.id,'old');
  assert.equal(drawn.queueSize,4);
  b.wrong.getRange=readWrong;
});

test('learned chapters from wrong book widen the pool and avoid repeating one wrong question',()=>{
  const now=Date.parse('2026-12-15T05:10:00+08:00');
  const users=[{name:'Ada',sub:'sub-0'}];
  const wallet=new Sheet([['Name'],[users[0].name,0,'',0,30,0,0,0,0,JSON.stringify({subject:users[0].sub})]]);
  const wrong=new Sheet([['Name','ID'],['Ada','c2-0']]);
  const sheets={Users:wallet,WrongBook:wrong}, cache=new Map();
  const doc={getSheetByName:n=>sheets[n],insertSheet:n=>(sheets[n]=new Sheet())};
  const ch2=Array.from({length:6},(_,i)=>({id:'c2-'+i,category:'Ch.2 生命的基本單位',question:'Ch2 Q'+i,options:['a','b'],correctIndex:0}));
  const ch25=Array.from({length:6},(_,i)=>({id:'c25-'+i,category:'Ch.25 基礎遺傳學',question:'Ch25 Q'+i,options:['a','b'],correctIndex:0}));
  const feed=[ch2.concat(ch25),[],[]];
  const ctx=vm.createContext({
    Date:class extends Date {static now(){return now}},jsonOut:x=>x,Utilities:{getUuid:randomUUID},SpreadsheetApp:{flush(){}},
    CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v),putAll:obj=>Object.entries(obj).forEach(([k,v])=>cache.set(k,v)),
      getAll:keys=>Object.fromEntries(keys.filter(k=>cache.has(k)).map(k=>[k,cache.get(k)])),remove:k=>cache.delete(k)})},
    UrlFetchApp:{fetchAll:()=>feed.map(rows=>({getContentText:()=>JSON.stringify(rows)}))},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})}
  });
  const main=fs.readFileSync('backend/MainBackend_Unified.gs','utf8');
  vm.runInContext([main.slice(main.indexOf('function canonicalKey_'),main.indexOf('function sameStudent_')),
    main.slice(main.indexOf('function getWrongBookSheet('),main.indexOf('function addDailyWrongBookRemoval_')),
    fs.readFileSync('backend/PetRoom.gs','utf8'),fs.readFileSync('backend/WorldBoss.gs','utf8')].join('\n'),ctx);
  let state=ctx.worldBoss_(doc,users[0],{command:'draw',day:ctx.bossDay_(now),turns:0});
  const seen=[state.question.id];
  let scopeHits=Number(state.question.fromScope);
  for (let i=0;i<5;i++) {
    state=ctx.worldBoss_(doc,users[0],{command:'answer',chain:true,day:state.day,token:state.question.token,previousId:state.question.id,choice:0});
    // An empty prepared queue ends the chain; the client then draws.
    if (!state.question) state=ctx.worldBoss_(doc,users[0],{command:'draw',day:state.day,turns:state.turns});
    seen.push(state.question.id);
    if (state.question.fromScope) scopeHits++;
  }
  assert.ok(seen.every(id=>id.startsWith('c2-')),'all questions must come from learned Ch.2: '+seen.join(','));
  assert.equal(new Set(seen).size,6,'should not repeat within 6 draws when 6 Ch.2 questions exist');
  assert.ok(scopeHits>=4,'should draw learned-chapter questions in addition to the wrong question');
});

test('campaign grades actual choices, isolates accounts and awards one chest without paying a retry twice',()=>{
  const cache=new Map(),user={sub:'test'};
  const ctx=vm.createContext({jsonOut:x=>x,Utilities:{getUuid:randomUUID},CacheService:{getScriptCache:()=>({
    get:k=>cache.get(k),put:(k,v)=>cache.set(k,v),getAll:keys=>Object.fromEntries(keys.map(k=>[k,cache.get(k)]))
  })}});
  vm.runInContext(['src/campaign-rules.js','backend/WorldBoss.gs'].map(f=>fs.readFileSync(f,'utf8')).join('\n'),ctx);
  const ids=Array.from({length:8},(_,i)=>String(i));
  cache.set('boss-index-v3',JSON.stringify({prefix:'chunk',ids:ids.map(id=>[id,0])}));
  cache.set('chunk0',JSON.stringify(ids.map(id=>({id,correct:1}))));
  const {ticket}=ctx.campaignRequest_(user,{action:'campaign_start',level:1,ids});
  const req={ticket,choices:[1,1,1,1,1],remaining:240};
  assert.throws(()=>ctx.campaignRequest_({sub:'other'},req));
  assert.throws(()=>ctx.campaignRequest_(user,{...req,choices:[0,1]}));
  const claim=ctx.campaignRequest_(user,req);
  const state={campaignStars:{2:3,3:3,4:2}};
  assert.equal(claim.stars,3);
  const first=ctx.campaignPayout_(state,claim);
  assert.equal(first.coins,70);
  assert.equal(first.food,1);
  assert.equal(first.chest,true);
  assert.equal(ctx.campaignPayout_(state,claim).duplicate,true);
  assert.equal(ctx.campaignPayout_(state,{...claim,ticket:'replay'}).coins,5);
  assert.equal(ctx.campaignPayout_(state,{...claim,ticket:'again'}).coins,0);
  for (const [i,coins] of [3,3,3,1,0].entries()) {
    assert.equal(ctx.campaignPayout_(state,{...claim,stars:0,ticket:'fail'+i}).coins,coins);
  }
  state.campaignPaidDay--;
  assert.equal(ctx.campaignPayout_(state,{...claim,ticket:'tomorrow'}).coins,5);
  assert.equal(state.campaignConsolation,0);

  ctx.PET_ROOM_COLUMN_=10;
  const wallet={subject:user.sub,campaignStars:{1:3,3:3,4:2}};
  const sheet={getLastRow:()=>2,getRange:()=>({getValues:()=>[[JSON.stringify(wallet)]]})};
  const start={action:'campaign_start',level:5,ids,isTeacher:true};
  assert.throws(()=>ctx.campaignRequest_(user,start,sheet),/未解鎖.*第 1 關/);
  const jump={...claim,level:5,ticket:'jump'};
  assert.throws(()=>ctx.campaignPayout_(wallet,jump,user),/未解鎖.*第 1 關/);
  const teacher={...user,isTeacher:true};
  assert.ok(ctx.campaignRequest_(teacher,start,sheet).ticket);
  assert.equal(ctx.campaignPayout_({},jump,teacher).coins,40);
  const fullWallet={subject:user.sub,campaignStars:{1:3,2:3,3:3,4:3,5:3}};
  const noisySheet={getLastRow:()=>3,getRange:()=>({getValues:()=>[['not-json'],[JSON.stringify(fullWallet)]]})};
  assert.ok(ctx.campaignRequest_(user,{action:'campaign_start',level:6,ids},noisySheet).ticket);
  wallet.campaignStars[2]=1;
  const timed=ctx.campaignRequest_(user,start,sheet);
  const key='campaign-'+timed.ticket;
  const finish={...timed,choices:[1,1,1,1],remaining:240};
  for (const [seconds,stars] of [[5,3],[240,2],[286,0]]) {
    cache.set(key,JSON.stringify({...JSON.parse(cache.get(key)),start:Date.now()-seconds*1000}));
    assert.equal(ctx.campaignRequest_(user,finish).stars,stars);
  }
  assert.equal(ctx.campaignRequest_(user,{...finish,choices:[1,1,null],remaining:0}).stars,0);

});

test('room wallet validates price, balance, slot, season and ownership under retries',()=>{
  const now=Date.parse('2026-12-18T03:00Z');
  const ctx=vm.createContext({Date:class extends Date {static now(){return now}},
    Utilities:{formatDate:()=>'2026-12-18'},SpreadsheetApp:{flush(){}},jsonOut:x=>x});
  vm.runInContext(['src/room-catalog.js','backend/PetRoom.gs'].map(f=>fs.readFileSync(f,'utf8')).join('\n'),ctx);
  const user={name:'Ada',sub:'user'};
  const sheet=new Sheet([[...Array(9),'PetRoomV1'],['Ada',1,'',0,500,'F','G','H','I','']]);
  const run=payload=>ctx.handlePetRoom_(sheet,{authUser:user,command:'decorate',...payload},[]);
  const initial=run({command:'get'}).room;
  assert.equal(initial.roomOwned.length,4);
  const calendar=ctx.roomCalendar(now);
  const quote=ctx.roomPrice({id:'sofa',price:350},calendar);
  const buy={slot:'left',itemId:'sofa',buy:true,quote,version:initial.version,followSeason:true};
  for(const bad of [{quote:1},{itemId:'missing'},{slot:'rug'},{buy:false},{itemId:'piano',quote:800},
    {itemId:'pumpkin-lamp',slot:'small',quote:180},{itemId:'__proto__'},{slot:'toString'}]) {
    const response=run({...buy,...bad});
    assert.equal(response.applied,false,JSON.stringify(bad));
    assert.equal(response.room.coins,500);
  }
  const first=run({...buy,price:1,isTeacher:true});
  assert.equal(first.room.coins,500-quote);
  assert.equal(first.room.roomLayout.left,'sofa');
  assert.equal(first.room.roomLayout.hanging,null,'new wallets cannot claim a seasonal charm with followSeason');
  assert.deepEqual(sheet.rows[1].slice(5,9),['F','G','H','I']);
  const retry=run(buy);
  assert.match(retry.message,/已擁有/);
  assert.equal(retry.room.coins,first.room.coins);
  const other=run({...buy,slot:'right',version:first.room.version});
  assert.equal(other.room.roomLayout.right,'sofa');
  assert.equal(other.room.roomLayout.left,'sofa');
  assert.equal(other.room.coins,first.room.coins);
  assert.equal(other.room.roomOwned.filter(id=>id==='sofa').length,1);
  const clear=run({slot:'hanging',itemId:null,version:other.room.version});
  assert.equal(clear.room.roomLayout.hanging,null);
  user.isTeacher=true;
  const teacher=run({...buy,itemId:'piano',version:clear.room.version});
  assert.equal(teacher.room.coins,first.room.coins);
  assert.equal(teacher.room.roomLayout.left,'piano');
});

test('legacy wallet keeps unrestricted decorations, teacher and earned plants stay free',()=>{
  const ctx=vm.createContext({});
  vm.runInContext(['src/room-catalog.js','backend/PetRoom.gs'].map(f=>fs.readFileSync(f,'utf8')).join('\n'),ctx);
  const cal=ctx.roomCalendar(Date.parse('2026-12-18T03:00Z'));
  const state={version:4,roomOwned:[...ctx.roomEntitlements(null,false,false)]};
  for (const [itemId,slot] of [['window-star','window'],['wall-clock','wall'],['charm-winter','hanging'],['rug-stripe','rug'],['plant-flower','plant']]) {
    const result=ctx.roomTransaction_(state,{}, {itemId,slot,version:4,buy:true},90,cal,itemId==='plant-flower');
    assert.equal(result.coins,90);
    assert.equal(result.applied,true);
    assert.ok(state.roomOwned.includes(itemId));
  }
  const item=vm.runInContext('roomCatalog',ctx).find(x=>cal.deals.includes(x.id));
  const deal={itemId:item.id,slot:item.slot.split('/')[0],version:4,buy:true,quote:Math.round(item.price*.8)};
  const wallet={version:4,roomOwned:[]};
  assert.equal(ctx.roomTransaction_(wallet,{},deal,deal.quote-1,cal,false).applied,false);
  assert.equal(ctx.roomTransaction_(wallet,{},deal,deal.quote,cal,false).coins,0);
});

test('bossBank_ reads MCQ_Pool directly, skips the slow Web App feed, and applies options corrections',()=>{
  const fetched=[];
  class PoolSheet extends Sheet { getLastColumn(){ return this.rows[0]?.length || 0; } }
  const pool=new PoolSheet([
    ['id','category','question','correctIndex','opt_0','opt_1','opt_2','opt_3','opt_2_img','ignored_col'],
    ['','','',0,'','','','','',''],
    ['mcq_fix','Ch.4 酶','Fix Q',1,'A','B ','C','D','','x'],
    ['mcq_fix','Ch.4 酶','Dup Q',0,'dup','dup','dup','dup','','x'],
    ['mcq_img','Ch.2 細胞','Img Q','C','p','q','r','s','https://img.test/cell.png','x']
  ]);
  const past=[{id:'past_1',category:'Ch.2 細胞',question:'Past Q',options:['a','b','c','d'],correctIndex:0}];
  const fixes=[{id:'mcq_fix',before:{options:['A','B ','C','D']},after:{options:['A','B fixed','C','D']}}];
  const cache=new Map();
  const ctx=vm.createContext({
    Date,jsonOut:x=>x,Utilities:{getUuid:randomUUID},SpreadsheetApp:{flush(){}},
    CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v),putAll:o=>Object.entries(o).forEach(([k,v])=>cache.set(k,v))})},
    UrlFetchApp:{fetchAll:urls=>{
      fetched.push(...urls);
      assert.equal(urls.length,2,'must fetch only past-paper JSON and corrections, not the Web App feed');
      assert.ok(urls.every(u=>!u.includes('script.google.com')));
      return [past,fixes].map(rows=>({getContentText:()=>JSON.stringify(rows)}));
    }},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})}
  });
  vm.runInContext(fs.readFileSync('backend/WorldBoss.gs','utf8'),ctx);
  const bank=ctx.bossBank_(ctx.CacheService.getScriptCache(),{getSheetByName:n=>n==='MCQ_Pool'?pool:null});
  assert.equal(fetched.length,2);
  assert.equal(bank.size,3);
  assert.equal(bank.get('mcq_fix').options[1].text,'B fixed');
  assert.equal(bank.get('mcq_fix').text,'Fix Q');
  assert.equal(bank.get('mcq_img').options[2].image,'https://img.test/cell.png');
  assert.equal(bank.get('mcq_img').correct,2);
  assert.equal(bank.has('past_1'),true);
  // Missing required header falls back cleanly.
  const badPool=new PoolSheet([['id','question'],['x','y']]);
  assert.equal(ctx.bossReadPool_({getSheetByName:()=>badPool}),null);
});

test('bossPickBatch_ restricts students to learned form assignments and focused practice, blocking poisoned wrong-book topics and default all-chapter dumps',()=>{
  class TabularSheet extends Sheet { getLastColumn(){ return this.rows[0]?.length || 0; } }
  const now=Date.parse('2026-12-20T05:10:00+08:00');
  const f4={name:'4A01 Ada',sub:'sub-f4'};
  const f6={name:'6B02 Ben',sub:'sub-f6'};
  const target={name:'4C09 Cy',sub:'sub-f4c'};
  const assignments=new TabularSheet([
    ['Id','Title','Scope','Count','Due','By','At','Active','TargetForm','TargetStudents'],
    ['a1','F4 Core','Ch.2, Ch.3',20,'','','',true,'4',''],
    ['a2','F5 Core','Ch.15',20,'','','',true,'5',''],
    ['a3','F6 Core','Ch.22',20,'','','',true,'6',''],
    ['a4','Special','E1',20,'','','',true,'4',JSON.stringify(['4C09 Cy'])],
    ['a5','Unpopulated','E4',20,'','','',true,'4',JSON.stringify(['4D01 Dan'])]
  ]);
  const allCore=Array.from({length:29},(_,i)=>'Ch.'+(i+2)).join(', ');
  const dataSheet=new TabularSheet([
    ['Time','Name','Score','Total','TimeMs','Acc','Mode','Date','Scope'],
    [now,'4A01 Ada',10,20,1000,50,'20mc','2026-12-20',allCore],
    [now,'4A01 Ada',15,20,1000,75,'20mc','2026-12-20','Ch.4'],
    [now,'4A01 Ada',10,10,1000,100,'20mc','2026-12-20','每日溫習']
  ]);
  // Poisoned Ch.29 entry from an earlier random boss draw must not leak back in.
  const wrong=new TabularSheet([['Name','ID'],['4A01 Ada','c29-0']]);
  const bank=[
    {id:'c2-0',category:'Ch.2 生命的基本單位',question:'C2',options:['a','b'],correctIndex:0},
    {id:'c3-0',category:'Ch.3 物質穿越細胞膜',question:'C3',options:['a','b'],correctIndex:0},
    {id:'c4-0',category:'Ch.4 酶和新陳代謝',question:'C4',options:['a','b'],correctIndex:0},
    {id:'c15-0',category:'Ch.15 環境狀況的探測',question:'C15',options:['a','b'],correctIndex:0},
    {id:'c22-0',category:'第22章 非傳染病',question:'C22',options:['a','b'],correctIndex:0},
    {id:'c29-0',category:'Ch.29 進化 I',question:'C29',options:['a','b'],correctIndex:0},
    {id:'e1-0',category:'E1 人類生理學',question:'E1',options:['a','b'],correctIndex:0}
  ];
  const sheets={Assignments:assignments,Data:dataSheet,WrongBook:wrong}, cache=new Map();
  const doc={getSheetByName:n=>sheets[n],insertSheet:n=>(sheets[n]=new Sheet())};
  const ctx=vm.createContext({
    Date:class extends Date {static now(){return now}},jsonOut:x=>x,Utilities:{getUuid:randomUUID},SpreadsheetApp:{flush(){}},
    CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v),putAll:o=>Object.entries(o).forEach(([k,v])=>cache.set(k,v)),
      getAll:keys=>Object.fromEntries(keys.filter(k=>cache.has(k)).map(k=>[k,cache.get(k)])),remove:k=>cache.delete(k)})},
    UrlFetchApp:{fetchAll:()=>[bank,[],[]].map(rows=>({getContentText:()=>JSON.stringify(rows)}))},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})}
  });
  const main=fs.readFileSync('backend/MainBackend_Unified.gs','utf8');
  vm.runInContext([main.slice(main.indexOf('function canonicalKey_'),main.indexOf('function sameStudent_')),
    fs.readFileSync('backend/WorldBoss.gs','utf8')].join('\n'),ctx);

  const f4Ids=new Set();
  for (let i=0;i<30;i++) for (const q of ctx.bossPickBatch_(doc,f4,3,'',false,[])) f4Ids.add(q.id);
  for (const forbidden of ['c15-0','c22-0','c29-0','e1-0']) assert.ok(!f4Ids.has(forbidden),'F4 must not see '+forbidden);
  assert.ok(f4Ids.has('c2-0') && f4Ids.has('c3-0') && f4Ids.has('c4-0'),'F4 should see F4 assignments plus focused Ch.4 practice');

  const f6Ids=new Set();
  for (let i=0;i<30;i++) for (const q of ctx.bossPickBatch_(doc,f6,4,'',false,[])) f6Ids.add(q.id);
  assert.ok(f6Ids.has('c22-0'),'F6 must match 第22章 via canonical CH.22 token');
  assert.ok(f6Ids.has('c2-0') && f6Ids.has('c15-0'),'F6 inherits lower-form topics');
  assert.ok(!f6Ids.has('e1-0') && !f6Ids.has('c29-0'),'F6 must not see unassigned E1 or C29');

  const cyIds=new Set();
  for (let i=0;i<20;i++) for (const q of ctx.bossPickBatch_(doc,target,3,'',false,[])) cyIds.add(q.id);
  assert.ok(cyIds.has('e1-0'),'targeted student receives explicit assignment topic');
  assert.ok(!cyIds.has('c22-0') && !cyIds.has('c15-0'),'targeted student must not see higher-form assignments');

  // Assignment whose topic has no bank questions falls back instead of throwing.
  assert.ok(ctx.bossPickBatch_(doc,{name:'4D01 Dan',sub:'sub-dan'},1,'',false,[]).length===1);
});

test('daily submission credits food and bonus once and confirms a lost response on retry',()=>{
  let date='2026-12-18';
  let failRewardWrite=false;
  const user={name:'Ada',sub:'user'};
  const wallet=new Sheet([[...Array(9),'PetRoomV1'],['Ada',1,'',0,100,'','','','','']]);
  const scores=new Sheet([[...Array(9),'SubmissionId']]);
  scores.getLastColumn=()=>10;
  const walletRange=wallet.getRange.bind(wallet);
  wallet.getRange=(...args)=>{
    const range=walletRange(...args);
    const write=range.setValues;
    range.setValues=values=>{
      if (failRewardWrite && args[1] === 5 && args[3] === 6) throw Error('temporary sheet write failure');
      return write(values);
    };
    return range;
  };
  const ctx=vm.createContext({
    Utilities:{formatDate:()=>date}, SpreadsheetApp:{flush(){}}, console:{warn(){}},
    jsonOut:body=>({body,getContent:()=>JSON.stringify(body)}),
    findExactCell_:(sheet,col,value)=>{
      const at=sheet.rows.findIndex(row=>row[col-1]===value);
      return at<0 ? null : {getRow:()=>at+1};
    },
    studyOwnerKey_:u=>u.sub,
    updateUserStats:(_sheet,_name,_xp,_date,coins)=>{wallet.rows[1][4]+=coins;}
  });
  const backend=fs.readFileSync('backend/MainBackend_Unified.gs','utf8');
  vm.runInContext([
    ...['src/room-catalog.js','backend/PetRoom.gs'].map(f=>fs.readFileSync(f,'utf8')),
    backend.slice(backend.indexOf('function handleGameSubmit'),backend.indexOf('function updateUserStats')),
    backend.slice(backend.indexOf('function dailyRecordDay_'),backend.indexOf('function handleWrongBookReward'))
  ].join('\n'),ctx);
  ctx.canonicalKey_=name=>name;
  const submit=(id,score)=>ctx.handleGameSubmit(scores,wallet,{
    name:user.name,authUser:user,mode:'20mc',scope:'每日溫習',dailyPlan:true,total:10,time:100000,score,submissionId:id
  }).body;
  const food=()=>JSON.parse(wallet.rows[1][9]).food;
  assert.equal(submit('first-daily-123456',4).dailyReward,'paid');
  assert.equal(wallet.rows[1][4],164);
  assert.equal(food(),1);
  const retry=submit('first-daily-123456',4);
  assert.equal(retry.dailyReward,'paid');
  assert.equal(retry.duplicate,true);
  assert.equal(wallet.rows[1][4],164);
  assert.equal(food(),1);
  assert.equal(submit('replay-daily-123456',3).dailyReward,'already-paid');
  assert.equal(wallet.rows[1][4],167);
  assert.equal(food(),1);
  assert.equal(ctx.dailyQuestProgress_(scores.rows.slice(1),user.name,date).completedQuestions,20);

  date='2026-12-19';
  failRewardWrite=true;
  const pending=submit('new-day-daily-123456',4);
  assert.equal(pending.retryable,true);
  assert.equal(wallet.rows[1][4],171);
  assert.equal(food(),1);
  failRewardWrite=false;
  assert.equal(submit('new-day-daily-123456',4).dailyReward,'paid');
  assert.equal(wallet.rows[1][4],231);
  assert.equal(food(),2);
  assert.equal(ctx.dailyQuestProgress_(scores.rows.slice(1),user.name,date).completedQuestions,10);
});

test('teacher whitelist, server doubleXP charges and doPost gates enforce rules',()=>{
  const backend=fs.readFileSync('backend/MainBackend_Unified.gs','utf8');
  class FullSheet extends Sheet {
    getLastColumn(){ return this.rows[0]?.length || 0; }
    getDataRange(){ return {getValues:()=>this.rows}; }
  }
  const userSheet=new FullSheet([
    ['Name','XP','Date','Streak','Coins','Shields','DoubleXP','Skip','Cum'],
    ['4A01 Ada',100,'2026-12-19',2,300,1,0,0,50]
  ]);
  const assignSheet=new FullSheet([['Id','Title','Scope','Count','Due','By','At','Active','TargetForm','TargetStudents','Rec','RecEnd','TaskType','TimeLimitMin','TargetCorrect','Parent']]);
  const wrongSheet=new FullSheet([['Name','Id','Cat','Streak','Wrong','Added','LastWrong','LastReview','Note'],['4A01 Ada','q1','Ch.2',0,1,new Date(),new Date(),'','']]);
  const doc={
    getSheetByName:n=>n==='Users'?userSheet:n==='Assignments'?assignSheet:n==='WrongBook'?wrongSheet:new FullSheet([['T','N','S','Tot','Ms','Acc','M','D','Sc']]),
    insertSheet:()=>new FullSheet([['Header']])
  };
  const env=vm.createContext({
    SHEET_ID:'sheet-1',
    Utilities:{
      formatDate:()=>'2026-12-20',
      DigestAlgorithm:{SHA_256:'sha256'},
      computeDigest:(_a,s)=>Buffer.from(String(s)),
      base64EncodeWebSafe:b=>Buffer.from(b).toString('base64url')
    },
    PropertiesService:{getScriptProperties:()=>({getProperty:()=>null,setProperty(){}})},
    SpreadsheetApp:{openById:()=>doc,flush(){}},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    PET_ROOM_COLUMN_:10,PET_ROOM_HEADER_:'PetRoomV1',
    ContentService:{
      MimeType:{JSON:'application/json'},
      createTextOutput:text=>({body:JSON.parse(text),getContent:()=>text,setMimeType(){return this;}})
    },
    verifyGoogleCredential_:()=>null,
    weeklyImprovement_:()=>[],
    verifyAppSession_:token=>token==='teacher'?{name:' chi hin so ',sub:'sub-t',isTeacher:true}:{name:'4A01 Ada',sub:'sub-s',isTeacher:false}
  });
  vm.runInContext(backend.slice(0,backend.indexOf('function studyProgress_')),env);

  assert.equal(env.isTeacherName('Chi Hin So'),true);
  assert.equal(env.isTeacherName('  Siu Yi Koo '),true);
  assert.equal(env.isTeacherName('Cheung Sir'),false);

  const post=(action,appSession='student',extra={})=>env.doPost({
    postData:{contents:JSON.stringify({action,appSession,...extra})}
  }).body;
  assert.equal(post('wrongbook_reward').error,'Unsupported action');
  assert.equal(post('create_assignment','student',{title:'Test',scope:'Ch.2',questionCount:5}).success,false);
  const created=post('create_assignment','teacher',{title:'Quiz',scope:'Ch.2',questionCount:5});
  assert.equal(created.result,'success');

  const bought=env.handlePurchase(userSheet,{name:'4A01 Ada',item:'doubleXP'}).body;
  assert.deepEqual({...bought},{result:'success',newCoins:100});
  assert.equal(userSheet.rows[1][6],20);

  env.updateUserStats(userSheet,'4A01 Ada',15,'2026-12-20',15,true,15);
  assert.equal(userSheet.rows[1][1],130);
  assert.equal(userSheet.rows[1][6],5);
  env.updateUserStats(userSheet,'4A01 Ada',10,'2026-12-20',10,true,10);
  assert.equal(userSheet.rows[1][1],145);
  assert.equal(userSheet.rows[1][6],0);

  const home=env.getHomeData_('4A01 Ada',false,{authUser:{name:'4A01 Ada',sub:'sub-s'}},doc).body;
  assert.deepEqual({...home.wrongBookAll},{});
  assert.equal(Object.keys(home.wrongBook).length,1);
  assert.deepEqual({...home.dailyChallenge.quests},{quest_60q:false,quest_perfect:false,quest_10wrong:false});
});

test('PetRoom protects absent bonds with shield, caps loss at 20, reads cached pool and prunes expired receipts',()=>{
  const now=Date.now();
  const todayDay=Math.floor(Date.parse('2026-12-20T00:00:00Z')/86400000);
  const initialRoom={
    subject:'sub-a',version:1,day:5,loginDay:todayDay-3,
    owned:['mochi'],bonds:[50],peakBonds:[50],food:0,
    surprise:['0'],challenge:null,lastQuestionId:'',
    arenaRewards:[{id:'old',expires:now-1000},{id:'keep',expires:now+60000}],
    arenaSettlements:[{id:'old',expires:now-1}],
    campaignReceipts:[{id:'old',expires:now-1},{id:'keep',expires:now+60000}]
  };
  const makeUsers=shields=>new Sheet([[...Array(9),'PetRoomV1'],['Ada',10,'',1,100,shields,0,0,0,JSON.stringify(initialRoom)]]);
  const cacheStore=new Map([
    ['boss_idx',JSON.stringify({prefix:'c_',ids:[['q-cache',0]]})],
    ['c_0',JSON.stringify([{id:'q-cache',text:'Cell?',correct:1,options:[{index:0,text:'A'},{index:1,text:'B'},{index:2,text:'C'},{index:3,text:'D'}]}])]
  ]);
  const ctx=vm.createContext({
    BOSS_INDEX_KEY_:'boss_idx',
    SpreadsheetApp:{flush(){}},
    CacheService:{getScriptCache:()=>({get:k=>cacheStore.get(k)||null})},
    Utilities:{formatDate:()=>'2026-12-20'},
    canonicalKey_:s=>s, sameStudent_:(a,b)=>a===b, findExactCell_:()=>null,
    studyOwnerKey_:u=>u.sub, jsonOut:body=>({body})
  });
  vm.runInContext([fs.readFileSync('src/room-catalog.js','utf8'),fs.readFileSync('backend/PetRoom.gs','utf8')].join('\n'),ctx);

  const cachedQ=ctx.pickPetQuestion_(null,'');
  assert.equal(cachedQ.id,'q-cache');
  assert.equal(cachedQ.correctIndex,1);

  const shieldedSheet=makeUsers(3);
  ctx.handlePetRoom_(shieldedSheet,{authUser:{name:'Ada',sub:'sub-a'},command:'get'},new Sheet([['id']]));
  assert.equal(shieldedSheet.rows[1][5],3);
  const savedProtected=JSON.parse(shieldedSheet.rows[1][9]);
  assert.equal(savedProtected.bonds[0],50);
  assert.equal(savedProtected.arenaRewards.length,1);
  assert.equal(savedProtected.arenaSettlements.length,0);
  assert.equal(savedProtected.campaignReceipts.length,1);

  // Without shields over a 5-day gap (loginDay = todayDay - 6 -> missed = 5), decay is capped at 20 (50 -> 30).
  const unshieldedRoom={...initialRoom,loginDay:todayDay-6};
  const bareSheet=new Sheet([[...Array(9),'PetRoomV1'],['Ada',10,'',1,100,0,0,0,0,JSON.stringify(unshieldedRoom)]]);
  ctx.handlePetRoom_(bareSheet,{authUser:{name:'Ada',sub:'sub-a'},command:'get'},new Sheet([['id']]));
  assert.equal(JSON.parse(bareSheet.rows[1][9]).bonds[0],30);
});

test('AI long-answer rate-limits & caches, getHomeData caches cutoff row hint, and reflection hidden toggles persist on server',()=>{
  const backend=fs.readFileSync('backend/MainBackend_Unified.gs','utf8');
  class RichSheet extends Sheet {
    getLastColumn(){ return this.rows[0]?.length || 0; }
    getDataRange(){ return {getValues:()=>this.rows}; }
  }
  const today=new Date();
  const oldDate=new Date(today.getTime()-120*86400000);
  const dataSheet=new RichSheet([
    ['Time','Name','Score','Total','TimeMs','Acc','Mode','Date','Scope'],
    [oldDate,'Ada',5,10,5000,50,'20mc','2026-01-01','Ch.2'],
    [today,'Ada',10,10,15000,100,'20mc','2026-12-20','Ch.2']
  ]);
  const userSheet=new RichSheet([
    ['Name','XP','Date','Streak','Coins','Shields','DoubleXP','Skip','Cum'],
    ['Ada',10,'2026-12-20',1,100,0,0,0,0]
  ]);
  const reflSheet=new RichSheet([
    ['SubmittedAt','LessonDate','Subject','LessonTitle','StudentName','StudentEmail','Learned','Confidence','OpenQuestion','NextStep','ResolvedAt'],
    [today,'2026-12-20','Bio','Ch.3','4A01 Ada','a@tcss.edu.hk','Diffusion','','','','']
  ]);
  const doc={getSheetByName:n=>n==='Users'?userSheet:n==='Data'?dataSheet:n==='LessonReflections'?reflSheet:new RichSheet([['Id','Title','Scope','Count','Due','By','At','Active','TargetForm','TargetStudents','Rec','RecEnd','TaskType','TimeLimitMin','TargetCorrect','Parent']])};
  const cacheMap=new Map();
  let apiFetchCalls=0;
  const env=vm.createContext({
    SHEET_ID:'s1', PET_ROOM_COLUMN_:10, PET_ROOM_HEADER_:'PetRoomV1',
    Date, Logger:{log(){}},
    Utilities:{
      formatDate:(d,_tz,fmt)=>fmt==='HH:mm:ss'?'12:00:00':fmt==='HH:mm'?'12:00':fmt==='u'?'7':new Date(d).toISOString().slice(0,10),
      DigestAlgorithm:{SHA_256:'sha256'},
      computeDigest:(_a,s)=>Buffer.from(String(s)),
      base64EncodeWebSafe:b=>Buffer.from(b).toString('base64url')
    },
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>k==='DEEPSEEK_API_KEY'?'k':null,setProperty(){}})},
    CacheService:{getScriptCache:()=>({get:k=>cacheMap.get(k)||null,put:(k,v)=>cacheMap.set(k,String(v))})},
    SpreadsheetApp:{openById:()=>doc,flush(){}},
    UrlFetchApp:{fetch:()=>{ apiFetchCalls++; return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({choices:[{message:{content:JSON.stringify({correct:true,score:90,feedback:'Good'})}}]})}; }},
    ContentService:{MimeType:{JSON:'application/json'},createTextOutput:t=>({body:JSON.parse(t),getContent:()=>t,setMimeType(){return this;}})},
    weeklyImprovement_:()=>[]
  });
  vm.runInContext(backend.slice(0,backend.indexOf('function studyProgress_')),env);

  const authStudent={name:'Ada',sub:'sub-ada',email:'a@tcss.edu.hk',isTeacher:false};
  const eval1=env.handleEvaluateLongAnswer({authUser:authStudent,name:'Ada',question:'Q',modelAnswer:'Ans',studentAnswer:'Ans'}).body;
  const eval2=env.handleEvaluateLongAnswer({authUser:authStudent,name:'Ada',question:'Q',modelAnswer:'Ans',studentAnswer:'Ans'}).body;
  assert.equal(eval1.score,90);
  assert.equal(eval2.cached,true);
  assert.equal(apiFetchCalls,1);

  const bucket=Math.floor(Date.now()/3600000);
  const ownerKey=env.questOwnerKey_(authStudent);
  cacheMap.set('LONG_RATE_'+ownerKey+'_'+bucket,'30');
  const blocked=env.handleEvaluateLongAnswer({authUser:authStudent,name:'Ada',question:'Q',modelAnswer:'Ans',studentAnswer:'Different'}).body;
  assert.equal(blocked.result,'error');

  // Cutoff hint populated on first call, reused on second
  env.getHomeData_('Ada',false,{authUser:authStudent},doc);
  assert.ok(cacheMap.has('HOME_CUTOFF_ROW_V1'));
  assert.equal(JSON.parse(cacheMap.get('HOME_CUTOFF_ROW_V1')).row,3);

  // Teacher hides & restores reflection in col 12
  const teacherUser={name:'Chi Hin So',sub:'sub-t',isTeacher:true};
  assert.equal(env.handleToggleReflectionHidden_(doc,authStudent,{rowNumber:2,hidden:true}).body.success,false);
  assert.equal(env.handleToggleReflectionHidden_(doc,teacherUser,{rowNumber:2,hidden:true}).body.success,true);
  const hiddenList=env.handleGetLessonReflections_(doc,teacherUser,{}).body.reflections;
  assert.equal(hiddenList[0].hidden,true);
  assert.equal(hiddenList[0].rowNumber,2);
  env.handleToggleReflectionHidden_(doc,teacherUser,{restoreAll:true,rowNumbers:[2]});
  assert.equal(env.handleGetLessonReflections_(doc,teacherUser,{}).body.reflections[0].hidden,false);
});

test('doGet questions feed reads MCQ_Pool by header, preserves mergeQuestionBank compatibility, and keeps default doGet gated',()=>{
  const backend=fs.readFileSync('backend/MainBackend_Unified.gs','utf8');
  class PoolSheet extends Sheet { getLastColumn(){ return this.rows[0]?.length || 0; } }
  const pool=new PoolSheet([
    ['category','id','opt_3','opt_2','opt_1','opt_0','question','correctIndex','hint','explanation','question_img','opt_0_img','opt_1_img','opt_2_img','opt_3_img','explanation_img','type','model_answer','feedback_0','opt_4','opt_4_img'],
    ['','','','','','','','','','','','','','','','','','','','',''],
    ['Ch.4 酶和新陳代謝','mcq_ch4_10','被胃蛋白酶消化','沒有澱粉','pH 值太低 ','溫度太高','唾液澱粉酶在胃中會失去活性，因為：',1,'','胃酸很強。','','','','','','','','','secret_fb','',''],
    ['E3 微生物學','aristo_BCCMC0380000001','(1)、(2) 和 (3)','只有 (2) 和 (3)','只有 (1) 和 (3)','只有 (2)','請參考題圖作答。','0','','','https://sohinrick-spec.github.io/hinhinstudywithyou/assets/aristo-mcq/pdf/39-001-stem.webp','','','','','','','','','optE','https://example.test/e.webp']
  ]);
  let opens=0;
  const doc={getSheetByName:n=>n==='MCQ_Pool'?pool:null};
  const env=vm.createContext({
    SHEET_ID:'s1',
    SpreadsheetApp:{openById:()=>{ opens++; return doc; }},
    ContentService:{MimeType:{JSON:'application/json'},createTextOutput:t=>({body:JSON.parse(t),getContent:()=>t,setMimeType(){return this;}})}
  });
  vm.runInContext(backend,env);
  const gated=env.doGet({}).body;
  assert.equal(gated.authRequired,true);
  assert.equal(opens,0);

  const feed=env.doGet({parameter:{action:'questions'}}).body;
  assert.equal(opens,1);
  assert.equal(feed.length,2);
  assert.equal(feed[0].id,'mcq_ch4_10');
  assert.equal(feed[0].correctIndex,1);
  assert.equal(feed[0].options[1],'pH 值太低 ');
  assert.equal(Object.hasOwn(feed[0],'feedback_0'),false);
  assert.equal(feed[1].id,'aristo_BCCMC0380000001');
  assert.equal(feed[1].category,'E3 微生物學');
  assert.equal(feed[1].correctIndex,0);
  assert.deepEqual(feed[1].options,['只有 (2)','只有 (1) 和 (3)','只有 (2) 和 (3)','(1)、(2) 和 (3)','optE']);
  assert.equal(feed[1].opt_4_img,'https://example.test/e.webp');

  const cfgCtx=vm.createContext({});
  vm.runInContext(fs.readFileSync('src/config.js','utf8')+'\nthis.CONFIG=CONFIG;',cfgCtx);
  assert.equal(cfgCtx.CONFIG.QUESTION_API_URL,cfgCtx.CONFIG.GOOGLE_SCRIPT_URL+'?action=questions');

  const apiCtx=vm.createContext({React:{},window:{addEventListener(){},dispatchEvent(){}},CustomEvent:class{}});
  vm.runInContext(fs.readFileSync('src/config.js','utf8')+'\n'+fs.readFileSync('src/utils.js','utf8')+'\n'+fs.readFileSync('src/api.js','utf8')+'\nthis.mergeQuestionBank=mergeQuestionBank;',apiCtx);
  const fixes=JSON.parse(fs.readFileSync('assets/past-paper-mcq/image-corrections.json','utf8'));
  const merged=apiCtx.mergeQuestionBank(feed,[],fixes);
  assert.equal(merged.length,2);
  assert.equal(merged[0].options[3],'被膽汁乳化');
  assert.equal(merged[1].category,'E3 微生物學');
});

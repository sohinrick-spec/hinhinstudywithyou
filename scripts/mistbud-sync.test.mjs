import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {transformSync} from '@babel/core'
import {backend} from './mistbud-fixture.mjs'

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
const init=read('src/mistbud-sync.js')
const controller=vm.runInNewContext(init+'\nvillageProgress',{setTimeout,clearTimeout})
const start=()=>({edition:11,pet:0,bond:[2,1,1,1],found:[],step:0,adventure:{stage:'gate'},growth:{peak:{}},errands:{},finale:{},cellStudy:{},finalStudy:{}})
function client(service,device,cache=new Map()){
  const c={online:true,active:true,cache,device}
  const api=controller({device,current:()=>c.active,delay:60000,storage:{getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)},
    request:async p=>{
      if(!c.online)throw Error('offline')
      if(c.gate)await c.gate
      const result=service.send(device,p)
      if(c.drop){c.drop=false;throw Error('lost response')}
      return result
    },notify:s=>{c.last=s}})
  return Object.assign(c,api)
}
test('Actual doPost rejects unsigned requests, uses the verified subject even for identical names and isolates the academic record',()=>{
  const {send,tables,sessions}=backend(),a=send('device1'),b=send('other')
  for(const id of ['expired','outside']){
    sessions.set(id,'first')
    assert.equal(send(id).authRequired,true)
  }
  assert.equal(send('revoked').authRequired,true)
  assert.equal(send(null).authRequired,true)
  assert.notEqual(a.owner,b.owner)
  assert.equal(send('device2').owner,a.owner)
  assert.equal(send('other',{owner:a.owner,snapshot:start(),revision:0,name:'first'}).authRequired,true)
  for(const snapshot of [{}, {...start(),sample:3},{...start(),pet:5},{...start(),notes:'X'.repeat(221000)}]){
    assert.equal(send('device1',{owner:a.owner,snapshot,revision:0}).result,'error')
  }
  assert.equal(tables.size,0)
  assert.equal(send('device1',{action:'study_progress',revision:0,snapshot:{day:'Saturday'}}).revision,1)
  assert.equal(send('device1',{owner:a.owner,revision:0,snapshot:start()}).revision,1)
  assert.deepEqual(send('device2',{action:'study_progress'}).snapshot,{day:'Saturday'})
  assert.deepEqual(send('device2').snapshot,start())
  assert.deepEqual(send('other').snapshot,{})
  assert.deepEqual([...tables.keys()],['StudyProgress','MistbudProgress'])
})
test('Two sessions resume the same save, cache offline updates, and recover after a lost write receipt',async t=>{
  const s=backend(),a=client(s,'device1'),b=client(s,'device2')
  t.after(()=>{a.close();b.close()})
  await a.sync(true)
  assert.equal(a.last.value,null)
  const v={...start(),pet:2,found:[0,1],growth:{peak:{'2/fit':3}}}
  a.edit(v);await a.sync()
  assert.equal(a.last.phase,'saved')
  await b.sync(true)
  assert.deepEqual(b.last.value,v)
  b.online=false
  const v2={...v,pet:3}
  b.edit(v2);await b.sync()
  assert.equal(b.last.phase,'offline')
  b.close()
  const restart=client(s,'device2',b.cache);t.after(()=>restart.close())
  restart.online=false;await restart.sync(true)
  assert.deepEqual(structuredClone(restart.last.value),v2)
  restart.online=true;restart.drop=true;await restart.sync()
  assert.equal(restart.last.dirty,true)
  await restart.sync()
  assert.equal(restart.last.dirty,false)
  assert.equal(s.send('device1').revision,2)
  assert.deepEqual(s.send('device1').snapshot,v2)
})
test('Revision conflict keeps both branches, lets students choose either, and never blindly replaces a newer device',async t=>{
  for(const local of [false,true]){
    const s=backend(),a=client(s,'device1'),b=client(s,'device2')
    t.after(()=>{a.close();b.close()})
    await a.sync(true);await b.sync(true)
    a.edit({...start(),pet:1});b.edit({...start(),pet:2})
    await a.sync();await b.sync()
    assert.equal(b.last.phase,'conflict')
    assert.equal(s.send('device1').snapshot.pet,1)
    assert.equal(b.last.remote.pet,1)
    b.choose(local);await b.sync()
    assert.equal(s.send('device1').snapshot.pet,local?2:1)
    const backup=[...b.cache].find(([key])=>key.endsWith('.backup'))
    assert.equal(JSON.parse(backup[1]).pet,local?1:2)
    assert.equal(b.last.backup.pet,local?1:2)
    b.restore();await b.sync()
    assert.equal(s.send('device1').snapshot.pet,local?1:2)
    assert.equal(b.last.backup.pet,local?2:1)
    const other=client(s,'other',b.cache);t.after(()=>other.close())
    await other.sync(true)
    assert.equal(other.last.backup,null)
    other.restore()
    assert.equal(s.send('other').revision,0)
  }
})
test('A late write receipt cannot drop an edit made during the upload or appear under another signed-in user',async t=>{
  const s=backend(),a=client(s,'device1')
  t.after(()=>a.close())
  await a.sync(true)
  a.edit(start())
  let resume
  a.gate=new Promise(r=>{resume=r})
  const p=a.sync()
  a.edit({...start(),pet:2})
  resume();await p
  assert.ok(a.last.dirty)
  await a.sync()
  assert.equal(s.send('device2').snapshot.pet,2)
  const b=client(s,'other',a.cache);t.after(()=>b.close())
  b.online=false;await b.sync(true)
  assert.ok(!b.last.ready)
  b.online=true;await b.sync(true)
  assert.equal(b.last.value,null)
  b.gate=new Promise(r=>{resume=r})
  const next=b.sync()
  b.active=false
  const before=b.last
  resume();await next
  assert.equal(b.last,before)
  s.sessions.delete('device1')
  await a.sync()
  assert.equal(a.last.phase,'auth')
  assert.equal(a.last.ready,false)
})

test('A rejected session cannot reopen the previous save on the next offline load',async t=>{
  const s=backend(),a=client(s,'device1')
  t.after(()=>a.close())
  await a.sync(true)
  a.edit(start());await a.sync()
  s.sessions.delete('device1')
  await a.sync()
  assert.equal(a.last.phase,'auth')
  a.online=false
  await a.sync()
  assert.equal(a.last.ready,false)
  const b=client(s,'device1',a.cache)
  t.after(()=>b.close())
  b.online=false;await b.sync(true)
  assert.equal(b.last.ready,false)
  assert.equal(b.last.value,undefined)
})

test('Private preview rejects ordinary students, including a forged teacher flag, before opening a sheet',()=>{
  const {send,tables}=backend()
  for(const action of ['mistbud_access','mistbud_progress','mistbud_status']){
    const denied=send('student',{action,isTeacher:true,authUser:{isTeacher:true},name:'同名學生'})
    assert.equal(denied.restricted,true)
    assert.equal(denied.snapshot,undefined)
    assert.equal(denied.wallet,undefined)
  }
  assert.deepEqual(send('device1',{action:'mistbud_access'}),{result:'success',preview:true})
  assert.equal(tables.size,0)
})
test('Live account uses the bound wallet, hides other players, observes payouts and never writes or starts a turn',()=>{
  const {send,doc,day,settle}=backend()
  const users=doc.insertSheet('Users').rows
  const wallet=(id,xp,coins)=>['同名學生',xp,'','',coins,0,0,0,0,JSON.stringify({subject:id,reportRewardIds:['private']})]
  users.push([...Array(9),'PetRoomV1'],wallet('second',222,777),wallet('first',8450,3280))
  const rows=doc.insertSheet('WorldBossV1').rows
  rows.push(['WorldBossPlayerJSON'],[JSON.stringify({day,sub:'first',damage:12,errors:1,current:{token:'secret'}})],
    [JSON.stringify({day,sub:'second',name:'private-name',damage:568,errors:2})])
  const view=(id='device2')=>send(id,{action:'mistbud_status',coins:9000,damage:999})
  const original=JSON.stringify([users,rows])
  const result=view()
  assert.deepEqual(result.wallet,{xp:8450,coins:3280})
  assert.deepEqual(view('other').wallet,{xp:222,coins:777})
  assert.deepEqual(result.boss,{day,hp:420,max:1000,players:2,damage:12,lives:19,threshold:10,reward:500,paid:false})
  assert.doesNotMatch(JSON.stringify(result),/secret|private|second|同名學生|reportRewardIds/)
  assert.equal(JSON.stringify([users,rows]),original)
  rows[2]=[JSON.stringify({day,sub:'second',damage:988,kill:true,settled:false})]
  assert.equal(view().boss.paid,false)
  assert.equal(view().wallet.coins,3280)
  settle()
  assert.equal(view().wallet.coins,3780)
  // Retry after a lost board receipt. The wallet's existing paid-day guard
  // must still prevent a second payout when the player returns to the village.
  rows[2]=[JSON.stringify({day,sub:'second',damage:988,kill:true,settled:false})]
  settle()
  assert.deepEqual(JSON.parse(users[2][9]).reportRewardIds,['private'])
  for(let i=0;i<3;i++){
    assert.equal(view().boss.hp,0)
    assert.equal(view().boss.paid,true)
    assert.equal(view().wallet.coins,3780)
  }
  rows.splice(1,2,[JSON.stringify({day:day-1,sub:'first',damage:1000,kill:true,settled:true})])
  assert.equal(view().boss.hp,1000)
  assert.equal(view().boss.damage,0)
  users.push(wallet('first',1,2))
  assert.equal(view().wallet,null)
  users.splice(2)
  assert.equal(view().wallet,null)
})

test('Teacher preview fails closed on missing, malformed or disabled settings without blocking ordinary revision',()=>{
  const {send,settings}=backend()
  const flag='MISTBUD_PREVIEW_ENABLED',list='MISTBUD_PREVIEW_TEACHERS'
  const owner=send('device1').owner
  const snapshot=start()
  const write={action:'mistbud_progress',owner,revision:0,snapshot}
  const deny=id=>{
    for(const body of [{action:'mistbud_access'},{action:'mistbud_status'},write]){
      const out=send(id,body)
      assert.equal(out.restricted,true)
      assert.equal(out.owner,undefined)
      assert.equal(out.snapshot,undefined)
    }
  }
  for(const bad of [null,'[]','*','null','{','"device1@school.example"']){
    settings.set(list,bad)
    deny('device1')
  }
  settings.set(list,JSON.stringify(['device1@school.example','student@school.example']))
  deny('device2')
  deny('student')
  assert.equal(send('device1',write).revision,1)
  for(const off of ['false',null,'1','TRUE']){
    settings.set(flag,off)
    deny('device1')
  }
  assert.equal(send('device1',{action:'study_progress',revision:0,snapshot:{history:[]}}).revision,1)
  settings.set(flag,'true')
  assert.deepEqual(send('device1').snapshot,snapshot)
  assert.deepEqual(send('device1',{action:'study_progress'}).snapshot,{history:[]})
})

test('Ordinary saves and stale clients preserve the verified teacher ledger without returning it to ordinary practice',()=>{
  const {send}=backend()
  const action='study_progress', request={action,previewStudy:true}
  const {owner}=send('device1',request)
  const siteWork={owner,proof:{topics:{scale:{x:[1,1,0]}}}}
  assert.equal(send('device1',{...request,revision:0,snapshot:{siteWork,history:[]}}).revision,1)
  const before=send('device2',{action})
  assert.equal(before.owner,undefined)
  assert.deepEqual(before.snapshot,{history:[]})
  const latest={history:[{event:'ordinary:1'}],updated:2}
  assert.equal(send('device2',{action,revision:1,snapshot:latest}).revision,2)
  const conflict=send('device2',{action,revision:1,snapshot:{history:[]}})
  assert.deepEqual(conflict,{result:'success',revision:2,snapshot:latest})
  assert.deepEqual(send('device1',request).snapshot,{...latest,siteWork})
  const stale={owner,proof:{}}
  assert.equal(send('device2',{action,revision:2,snapshot:{...latest,siteWork:stale}}).revision,3)
  assert.equal(send('device1',{...request,revision:3,snapshot:latest}).revision,4)
  assert.deepEqual(send('device1',request).snapshot,{...latest,siteWork})
  assert.deepEqual(send('other',request).snapshot,{})
  assert.equal(send('other',{...request,revision:0,snapshot:{siteWork}}).authRequired,true)
})

test('Suspending the preview freezes its ledger, keeps ordinary answers and restores the original progress on return',()=>{
  const {send,settings}=backend()
  const query={action:'study_progress',previewStudy:true}
  const {owner}=send('device1',query)
  const siteWork={owner,days:['2027-01-01']}
  send('device1',{...query,revision:0,snapshot:{siteWork,history:[]}})
  const flag='MISTBUD_PREVIEW_ENABLED',list='MISTBUD_PREVIEW_TEACHERS'
  const teachers=settings.get(list)
  settings.set(flag,'false')
  assert.deepEqual(send('device1',query),{result:'success',revision:1,snapshot:{history:[]}})
  const history=[{event:'daily:1'}]
  assert.deepEqual(send('device1',{...query,revision:1,snapshot:{history,siteWork:{owner,days:[]}}}),{result:'success',revision:2})
  settings.set(flag,'true')
  settings.set(list,'[]')
  assert.deepEqual(send('device1',query),{result:'success',revision:2,snapshot:{history}})
  settings.set(list,teachers)
  assert.deepEqual(send('device2',query).snapshot,{history,siteWork})
  assert.deepEqual(send('student',query),{result:'success',revision:0,snapshot:{}})
})

test('Combined size limit also protects an existing ledger when an ordinary device saves a large history',()=>{
  const {send}=backend()
  const query={action:'study_progress',previewStudy:true}
  const {owner}=send('device1',query)
  const siteWork={owner,proof:'x'.repeat(30000)}
  send('device1',{...query,revision:0,snapshot:{siteWork}})
  const response=send('device2',{action:query.action,revision:1,snapshot:{draft:'d'.repeat(200000)}})
  assert.equal(response.result,'error')
  assert.equal(send('device1',query).revision,1)
  assert.deepEqual(send('device1',query).snapshot,{siteWork})
})

function publicVillage(){
  const app=backend()
  const call=(action,fields={},id='student')=>app.send(id,{action,villageRelease:true,...fields})
  return {...app,call}
}

test('Every signed-in account can enter and save before earning XP or creating a wallet',()=>{
  const {call,settings,tables,sessions}=publicVillage()
  settings.delete('MISTBUD_PREVIEW_ENABLED')
  const owners=new Set()
  for(const id of ['student','device1','other']){
    assert.deepEqual(call('mistbud_access',{},id),{result:'success',gate:{state:'open'}})
    const {owner,snapshot}=call('mistbud_progress',{},id)
    assert.ok(owner)
    assert.deepEqual(snapshot,{})
    owners.add(owner)
    assert.equal(call('study_progress',{},id).owner,owner)
    assert.equal(call('mistbud_status',{},id).wallet,null)
    assert.equal(call('mistbud_progress',{owner,revision:0,snapshot:start()},id).revision,1)
    assert.deepEqual(call('mistbud_progress',{},id).snapshot,start())
  }
  assert.equal(owners.size,3)
  assert.equal(tables.has('Users'),false)
  sessions.set('expired','third')
  for(const id of [null,'expired','revoked']){
    for(const action of ['mistbud_access','mistbud_progress','mistbud_status','study_progress']){
      assert.equal(call(action,{},id).authRequired,true)
    }
  }
})

test('Levels and ambiguous wallet bindings never block entry or expose someone else’s balance',()=>{
  const {call,doc}=publicVillage()
  const rows=doc.insertSheet('Users').rows
  const wallet=(sub,xp)=>['同名學生',xp,'','',123,0,0,0,0,sub?JSON.stringify({subject:sub}):'']
  rows.push(['Name','XP','','','Coins','','','','','PetRoomV1'],wallet('first',4000))
  for(const xp of [0,2699,2700,100000]){
    rows[2]=wallet('third',xp)
    assert.equal(call('mistbud_access').gate.state,'open')
    assert.deepEqual(call('mistbud_status').wallet,{xp,coins:123})
    assert.equal(call('study_progress').owner,call('mistbud_progress').owner)
  }
  for(const sub of [null,'first','third']){
    rows[2]=wallet(sub,100)
    if(sub==='third')rows.push(wallet(sub,200))
    assert.equal(call('mistbud_access').gate.state,'open')
    assert.equal(call('mistbud_status').wallet,null)
  }
})

test('Emergency pause stops village reads and writes while preserving ordinary practice and saves',()=>{
  const {call,settings}=publicVillage()
  const {owner}=call('mistbud_progress')
  assert.equal(call('mistbud_progress',{owner,revision:0,snapshot:start()}).revision,1)
  settings.set('MISTBUD_STUDENT_PAUSED','true')
  for(const action of ['mistbud_access','mistbud_progress','mistbud_status']){
    const result=call(action)
    assert.equal(result.gate.state,'paused')
    assert.equal(result.restricted,true)
    assert.equal(result.owner,undefined)
  }
  assert.equal(call('mistbud_progress',{owner,revision:1,snapshot:start()}).restricted,true)
  assert.equal(call('study_progress').owner,undefined)
  assert.equal(call('study_progress',{revision:0,snapshot:{history:[]}}).revision,1)
  settings.delete('MISTBUD_STUDENT_PAUSED')
  assert.equal(call('mistbud_access').gate.state,'open')
  assert.deepEqual(call('mistbud_progress').snapshot,start())
  assert.equal(call('mistbud_progress').revision,1)
})

test('Public entry has one consistent action before and after study sync, with no account subtitle',()=>{
  const {code}=transformSync(read('src/mistbud.js'),{babelrc:false,configFile:false,presets:['@babel/preset-react']})
  const session={name:'測試學生',token:'student'}
  const Entry=vm.runInNewContext(code+'\nVillageEntry',{React,__MISTBUD_RELEASE__:true,getAppSession_:()=>session})
  const render=(learning,isGuest=false)=>renderToStaticMarkup(React.createElement(Entry,{userName:session.name,isGuest,learning}))
  const html=render({})
  assert.equal(html,render({villageGate:'open',practiceReady:true}))
  assert.match(html,/<b>進入霧芽村<\/b>/)
  assert.match(html,/>進入<\/button>/)
  assert.doesNotMatch(html,/<small|disabled|未開放/)
  assert.match(render({},true),/請登入學校帳戶.*disabled/)
  assert.match(render({villageGate:'paused'}),/暫停開放.*disabled/)
  assert.match(render({villageGate:'offline'}),/請連線後重試.*>重試<\/button>/)
})

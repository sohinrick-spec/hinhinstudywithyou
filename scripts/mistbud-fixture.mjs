import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import vm from 'node:vm'

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
const code=read('backend/MainBackend_Unified.gs')
const auth=read('backend/AppSessions.gs')
const raid=read('backend/WorldBoss.gs')
const domain='@school.example'
export function backend(now=()=>Date.now()){
  const tables=new Map(),sessions=new Map([['device1','first'],['device2','first'],['other','second'],['student','third']])
  // Exercise AppSessions.gs with synthetic persisted sessions and no live services.
  const token=id=>createHash('sha256').update(id).digest('hex')
  const settings=new Map([
    ['MISTBUD_PREVIEW_ENABLED','true'],
    ['MISTBUD_PREVIEW_TEACHERS',JSON.stringify(['device1','device2','other'].map(id=>id+domain))]
  ])
  const lookup=key=>{
    if(settings.has(key))return settings.get(key)
    for(const [device,sub] of sessions){
      const digest=createHash('sha256').update(token(device)).digest('base64url')
      if(key==='app-session:'+digest)return JSON.stringify({sub,name:'同名學生',
        email:device+(device==='outside'?'@outside.example':domain),expiresAt:device==='expired'?0:now()+60000})
    }
    return null
  }
  const doc={getSheetByName:name=>tables.get(name),insertSheet(name){
    const rows=[]
    const sheet={rows,getLastRow:()=>rows.length,getMaxRows:()=>Math.max(1000,rows.length),appendRow:row=>rows.push(row),
      getRange:(r,c,n=1,w=1)=>({createTextFinder:key=>({useRegularExpression(){return this},matchCase(){return this},matchEntireCell(){return this},
        findNext(){const n=rows.findIndex(a=>a[0]===key);return n>0?{getRow:()=>n+1}:null}}),
        setValue:v=>{rows[r-1][c-1]=v},
        setValues:values=>values.forEach((row,i)=>{
          if(!rows[r-1+i])rows[r-1+i]=[]
          row.forEach((v,j)=>{rows[r-1+i][c-1+j]=v})
        }),
        getFormulas:()=>Array.from({length:n},()=>Array(w).fill('')),
        getValues:()=>rows.slice(r-1,r+n-1).map(row=>row.slice(c-1,c-1+w))})}
    tables.set(name,sheet);return sheet
  }}
  let locked=false
  const blob=value=>({getBytes:()=>Buffer.from(value),getDataAsString:()=>Buffer.from(value).toString('utf8')})
  const context=vm.createContext({
    Date:class extends Date{static now(){return now()}},
    SHEET_ID:'test',jsonOut:result=>JSON.parse(JSON.stringify(result)),verifyGoogleCredential_:()=>null,
    SCHOOL_EMAIL_DOMAIN_:domain.slice(1),TEACHER_EMAILS_:['device1','device2','other'].map(id=>id+domain),
    PET_ROOM_COLUMN_:10,PET_ROOM_HEADER_:'PetRoomV1',
    CacheService:{getScriptCache:()=>({get:()=>null,put(){}})},
    PropertiesService:{getScriptProperties:()=>({getProperty:lookup})},
    SpreadsheetApp:{openById:()=>doc,flush(){}},LockService:{getScriptLock:()=>({
      tryLock(){assert.equal(locked,false);locked=true;return true},releaseLock(){locked=false}})},
    Utilities:{computeDigest:(_,id)=>createHash('sha256').update(id).digest(),DigestAlgorithm:{},
      base64EncodeWebSafe:x=>x.toString('base64url'),base64Encode:x=>x.toString('base64'),base64Decode:x=>Buffer.from(x,'base64'),
      newBlob:blob,gzip:x=>blob(gzipSync(x.getBytes())),ungzip:x=>blob(gunzipSync(x.getBytes()))}
  })
  vm.runInContext(auth,context)
  const pets=read('backend/PetRoom.gs')
  vm.runInContext(pets.slice(pets.indexOf('const PET_CATALOG_IDS_'),pets.indexOf('const PET_CARE_ACTIONS_'))+
    pets.slice(pets.indexOf('function petRoomLimit_'),pets.indexOf('function verifyArenaReward_'))+
    code.slice(code.indexOf('function canonicalKey_'),code.indexOf('function sameStudent_')),context)
  vm.runInContext(raid,context)
  vm.runInContext(code.slice(code.indexOf('function doPost('),code.indexOf('function jsonOut('))+
    code.slice(code.indexOf('function studyOwnerKey_'),code.indexOf('function weeklyImprovement_')),context)
  const send=(device,body={})=>{
    const r=context.doPost({postData:{contents:JSON.stringify({action:'mistbud_progress',appSession:device&&token(device),...body})}})
    assert.equal(locked,false)
    return r
  }
  const settle=()=>context.bossSettle_(doc,context.bossRead_(doc))
  return {send,tables,sessions,settings,doc,day:context.bossDay_(Date.now()),settle}
}

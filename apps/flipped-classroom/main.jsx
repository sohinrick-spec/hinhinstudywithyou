import React from "react";
import ReactDOM from "react-dom/client";
import { motion as _motion, AnimatePresence as _AnimatePresence } from "framer-motion";
import "./styles.css";
import "../../src/ui-theme.css";
window.Motion = { motion: _motion, AnimatePresence: _AnimatePresence };
/* ========================================================================
 * 軒軒翻轉課室 — 學習追蹤強化版
 * ====================================================================== */
const APP_VERSION = "2026.06.01.track.v6";

const CONFIG = {
  APP_NAME: '軒軒翻轉課室',
  APP_SUBTITLE: '觀看影片，掌握知識',
  GOOGLE_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbxpig3FZWvjw1vtv-bZFYrHHcspYBNr85v8H5KuK3DPctNzN5vjRDg7CcpHlefnRQ3u6Q/exec',
  GOOGLE_CLIENT_ID: '1009693128680-5g65g888ss72cqr8dkdl84ci77rc7qv1.apps.googleusercontent.com',
  ALLOWED_EMAIL_DOMAIN: '@tcss.edu.hk',
  TEACHER_NAMES: ['Chi Hin So', 'Siu Yi Koo'],
  VIDEO_UNLOCK_THRESHOLD: 80,
  VIDEO_COMPLETE_THRESHOLD: 90,
  TICK_MS: 1000,
  GAP_FILL_MAX: 12,             // 補齊倍速播放/微幅跳動空隙（秒）
  SAVE_THROTTLE_MS: 15000,      // 網絡批次寫入節流
  LOCAL_SAVE_MS: 5000,
  TEACHER_REFRESH_MS: 60000,
  SUSPECT_SEEK: 8,
  SUSPECT_RATE: 1.75,
  STORAGE: {
    username: 'bio_revise_username', legacyUsername: 'fc_username', darkMode: 'bio_revise_dark_mode',
    progress: 'fc_progress_v2', legacyProgress: 'fc_progress_',
    registered: 'fc_registered_', lessons: 'fc_lessons_v2'
  }
};
const HEAT_BUCKETS = 40;

const {useState,useEffect,useMemo,useRef,useCallback,useContext,createContext,memo} = React;
const MotionLib = window.Motion || {motion:{div:'div',span:'span',button:'button'},AnimatePresence:({children})=>children};
const {motion, AnimatePresence} = MotionLib;

/* ===================== 基礎工具 ===================== */
function getHKDateString(d){const b=d||new Date();const u=b.getTime()+b.getTimezoneOffset()*6e4;const h=new Date(u+288e5);
  return `${h.getFullYear()}-${String(h.getMonth()+1).padStart(2,'0')}-${String(h.getDate()).padStart(2,'0')}`;}
function getHKHour(){const u=Date.now()+new Date().getTimezoneOffset()*6e4;return new Date(u+288e5).getHours();}
function getGreeting(){const h=getHKHour();
  if(h<6)return{text:'夜深了',emoji:'🌙'};if(h<12)return{text:'早晨',emoji:'☀️'};if(h<14)return{text:'午安',emoji:'🌤️'};
  if(h<18)return{text:'下午好',emoji:'🌞'};if(h<22)return{text:'晚上好',emoji:'🌆'};return{text:'夜安',emoji:'🌙'};}
function isOverdue(s){return s? getHKDateString()>s : false;}
function daysUntilDue(s){if(!s)return null;return Math.round((new Date(s)-new Date(getHKDateString()))/864e5);}
function fmtPct(p){return `${Math.round(p||0)}%`;}
function fmtDur(sec){sec=Math.max(0,Math.round(sec||0));const h=Math.floor(sec/3600),m=Math.floor((sec%3600)/60),s=sec%60;
  return h>0?`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`:`${m}:${String(s).padStart(2,'0')}`;}
function fmtMin(sec){const m=(sec||0)/60;return m>=10?`${Math.round(m)} 分`:`${m.toFixed(1)} 分`;}
function fmtDT(iso){if(!iso)return '—';try{return new Date(iso).toLocaleString('zh-HK',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});}catch{return '—';}}
function fmtRel(iso){if(!iso)return '從未';const t=Date.parse(iso);if(!t)return '從未';
  const d=Date.now()-t;if(d<6e4)return '剛剛';if(d<36e5)return `${Math.floor(d/6e4)} 分鐘前`;
  if(d<864e5)return `${Math.floor(d/36e5)} 小時前`;if(d<2592e6)return `${Math.floor(d/864e5)} 天前`;return fmtDT(iso);}
function avgOf(a){return a.length?a.reduce((x,y)=>x+y,0)/a.length:0;}
function sumOf(a){return a.reduce((x,y)=>x+(y||0),0);}
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}

function parseUsername(full){
  if(!full)return{displayName:'',form:null,grade:null,number:null};
  const s=String(full).trim();
  let m=s.match(/^(.+?)\s*\(\d{2}-\d{2}\)\s*([4-6][A-Z])(\d+)\s*$/i);
  if(m)return{displayName:m[1].trim(),form:m[2].toUpperCase(),grade:m[2][0],number:m[3]};
  m=s.match(/^([4-6][A-Z])(\d+)\s+(.+?)\s*(?:\(\d{2}-\d{2}\))?\s*$/i);
  if(m)return{displayName:m[3].trim(),form:m[1].toUpperCase(),grade:m[1][0],number:m[2]};
  m=s.match(/^(.+?)\s*\(([4-6][A-Z]\d+)\)\s*$/i);
  if(m){const c=m[2].toUpperCase();return{displayName:m[1].trim(),form:c.slice(0,2),grade:c[0],number:c.slice(2)};}
  return{displayName:s,form:null,grade:null,number:null};
}
function shortenName(n){if(!n)return '';return parseUsername(String(n)).displayName||String(n).trim();}
function getInitials(n){const name=shortenName(n);if(!name)return '?';const p=name.split(/\s+/).filter(Boolean);
  if(!p.length)return '?';if(p.length===1)return p[0].slice(0,2).toUpperCase();return (p[0][0]+p[p.length-1][0]).toUpperCase();}
function parseUserForm(n){return parseUsername(n).form;}
function matchesTargetForm(tf,uf){
  if(!tf||!String(tf).trim()||String(tf).trim().toUpperCase()==='ALL')return true;
  if(!uf)return false;
  const T=String(tf).trim().toUpperCase(),U=String(uf).trim().toUpperCase();
  if(T===U)return true;
  const g=T.match(/^(?:[F中]?)([4-6])$/i);
  if(g&&U[0]===g[1])return true;
  if(T.includes(','))return T.split(',').map(x=>x.trim()).some(t=>t===U||(/^[4-6]$/.test(t)&&U[0]===t));
  return false;
}
function normName(n){return n?shortenName(n).toLowerCase().trim().split(/\s+/).filter(Boolean).sort().join(' '):'';}
const TEACHER_SET=new Set(CONFIG.TEACHER_NAMES.map(normName));
function isTeacher(n){if(!n||n==='訪客 (未登入)')return false;const x=normName(n);return !!x&&TEACHER_SET.has(x);}
function sortStudentCmp(a,b){
  const ga=Number(a.grade||9),gb=Number(b.grade||9);
  if(ga!==gb)return ga-gb;
  const fa=a.form||'ZZ',fb=b.form||'ZZ';
  if(fa!==fb)return fa.localeCompare(fb);
  const na=Number(a.number||999),nb=Number(b.number||999);
  if(na!==nb)return na-nb;
  return String(a.name).localeCompare(String(b.name));
}
function isAssignedLesson(l){
  if(!l)return false;
  if(l.dueDate&&String(l.dueDate).trim()!=='')return true;
  if(l.id&&String(l.id).startsWith('lesson_'))return true;
  return false;
}
function decodeJwt(t){const b=t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
  return JSON.parse(decodeURIComponent(atob(b).split('').map(c=>'%'+('00'+c.charCodeAt(0).toString(16)).slice(-2)).join('')));}
function loadYouTubeAPI(){return new Promise(res=>{
  if(window.YT&&window.YT.Player){res(window.YT);return;}
  const prev=window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady=()=>{if(prev)prev();res(window.YT);};
  if(!document.querySelector('script[src*="youtube.com/iframe_api"]')){
    const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';document.head.appendChild(s);}
});}
function isScriptConfigured(){const u=CONFIG.GOOGLE_SCRIPT_URL||'';
  return u.length>0&&!u.includes('YOUR_SCRIPT')&&u.startsWith('https://script.google.com/');}
function watchPctColor(p){return (!p||p<30)?'text-red-500 dark:text-red-400':p<CONFIG.VIDEO_COMPLETE_THRESHOLD?'text-amber-500 dark:text-amber-400':'text-green-500 dark:text-green-400';}
function watchPctBg(p){return (!p||p<30)?'bg-red-500':p<CONFIG.VIDEO_COMPLETE_THRESHOLD?'bg-amber-500':'bg-green-500';}
function watchPctGradient(p){return (!p||p<30)?'from-red-400 to-rose-500':p<CONFIG.VIDEO_COMPLETE_THRESHOLD?'from-amber-400 to-orange-500':'from-green-400 to-emerald-500';}
function copyText(t){
  if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(t);
  const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();
  try{document.execCommand('copy');}catch{}ta.remove();return Promise.resolve();
}
function downloadCSV(filename,rows){
  const csv=rows.map(r=>r.map(v=>`"${String(v==null?'':v).replace(/"/g,'""')}"`).join(',')).join('\r\n');
  const blob=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');
  a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}

/* ===================== 觀看片段編碼 ===================== */
function secsToRanges(set){
  const arr=[...set].sort((a,b)=>a-b);const out=[];let s=null,p=null;
  arr.forEach(v=>{if(s===null){s=v;p=v;}else if(v===p+1){p=v;}else{out.push([s,p]);s=v;p=v;}});
  if(s!==null)out.push([s,p]);return out;
}
function rangesToStr(r){return r.map(([a,b])=>a===b?`${a}`:`${a}-${b}`).join(',');}
function parseRanges(str){
  if(!str)return[];
  return String(str).split(',').map(t=>{const [a,b]=t.split('-');const s=Number(a);const e=b===undefined?s:Number(b);
    return (isFinite(s)&&isFinite(e)&&e>=s)?[s,e]:null;}).filter(Boolean);
}
function rangesCoverage(r){return r.reduce((a,[s,e])=>a+(e-s+1),0);}

/* ===================== 進度紀錄邏輯 ===================== */
function isAnswerCorrect(q,a){
  if(a===undefined||a===null||a==='')return false;
  if(q.type==='mcq')return String(a)===String(q.answer);
  if(!q.answer)return true;
  const n=v=>String(v||'').toLowerCase().replace(/\s+/g,'');
  return n(a)===n(q.answer);
}
function countCorrect(lesson,answers){
  const qs=lesson.questions||[];
  return qs.filter(q=>isAnswerCorrect(q,answers?.[q.id])).length;
}
function computeStatus(lesson,p){
  if(!p)return 'not_started';
  if(p.completedAt)return 'completed';
  const answered=p.answers?Object.keys(p.answers).length:0;
  if(answered>0)return 'answering';
  if((p.watchPct||0)>=CONFIG.VIDEO_COMPLETE_THRESHOLD)return 'watched';
  if((p.watchPct||0)>0)return 'watching';
  return 'not_started';
}
function computeFlags(lesson,p){
  const f=[];if(!p)return f;
  if(p.completedAt&&lesson.dueDate&&String(p.completedAt).slice(0,10)>lesson.dueDate)
    f.push({k:'late',label:'逾期完成',cls:'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-300'});
  if((p.maxRate||1)>=CONFIG.SUSPECT_RATE)
    f.push({k:'rate',label:`${p.maxRate}× 加速`,cls:'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'});
  if((p.seekCount||0)>=CONFIG.SUSPECT_SEEK)
    f.push({k:'seek',label:`拖動 ${p.seekCount} 次`,cls:'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300'});
  if((p.focusLoss||0)>=4)
    f.push({k:'focus',label:`離開 ${p.focusLoss} 次`,cls:'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-300'});
  if((p.durationSec||0)>60&&(p.watchPct||0)>=85&&(p.totalWatchSec||0)<p.durationSec*0.45)
    f.push({k:'skip',label:'疑似跳看',cls:'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-300'});
  return f;
}
function normalizeRecord(r){
  if(!r||typeof r!=='object')return null;
  const o={...r};
  ['watchPct','watchedSec','durationSec','totalWatchSec','sessions','seekCount','focusLoss','lastPosition','correct','totalQ']
    .forEach(k=>o[k]=Number(o[k]||0));
  o.maxRate=Number(o.maxRate||1)||1;
  o.score=(o.score===''||o.score==null)?null:Number(o.score);
  if(typeof o.answers==='string'){try{o.answers=JSON.parse(o.answers)||{};}catch{o.answers={};}}
  if(!o.answers||typeof o.answers!=='object')o.answers={};
  if(typeof o.heat==='string'){try{o.heat=JSON.parse(o.heat)||[];}catch{o.heat=[];}}
  if(!Array.isArray(o.heat))o.heat=[];
  o.segments=o.segments?String(o.segments):'';
  o.completedAt=o.completedAt||'';
  return o;
}
function mergeRecords(a,b){
  if(!a)return b;if(!b)return a;
  const ta=Date.parse(a.lastViewAt||a.savedAt||0)||0, tb=Date.parse(b.lastViewAt||b.savedAt||0)||0;
  const base=tb>ta?{...a,...b}:{...b,...a};
  base.watchPct=Math.max(a.watchPct||0,b.watchPct||0);
  base.watchedSec=Math.max(a.watchedSec||0,b.watchedSec||0);
  base.totalWatchSec=Math.max(a.totalWatchSec||0,b.totalWatchSec||0);
  base.sessions=Math.max(a.sessions||0,b.sessions||0);
  base.seekCount=Math.max(a.seekCount||0,b.seekCount||0);
  base.focusLoss=Math.max(a.focusLoss||0,b.focusLoss||0);
  base.maxRate=Math.max(a.maxRate||1,b.maxRate||1);
  base.durationSec=Math.max(a.durationSec||0,b.durationSec||0);
  base.completedAt=a.completedAt||b.completedAt||'';
  base.answers={...(a.answers||{}),...(b.answers||{})};
  base.segments=((a.segments||'').length>=(b.segments||'').length)?a.segments:b.segments;
  const ha=a.heat||[],hb=b.heat||[];
  base.heat=Array.from({length:Math.max(ha.length,hb.length)},(_,i)=>Math.max(ha[i]||0,hb[i]||0));
  return base;
}

/* ===================== 本機儲存（v2 單一 JSON） ===================== */
const LocalProgress={
  cache:null,
  read(){
    if(this.cache)return this.cache;
    let obj={};
    try{obj=JSON.parse(localStorage.getItem(CONFIG.STORAGE.progress)||'{}')||{};}catch{obj={};}
    // 舊格式遷移
    try{
      const del=[];
      for(let i=0;i<localStorage.length;i++){
        const k=localStorage.key(i);
        if(!k||!k.startsWith(CONFIG.STORAGE.legacyProgress))continue;
        const rest=k.slice(CONFIG.STORAGE.legacyProgress.length);
        const idx=rest.lastIndexOf('_');if(idx<0)continue;
        const lid=rest.slice(0,idx),nm=rest.slice(idx+1);
        try{const v=JSON.parse(localStorage.getItem(k));if(v)obj[`${lid}::${nm}`]=normalizeRecord(v);}catch{}
        del.push(k);
      }
      if(del.length){del.forEach(k=>localStorage.removeItem(k));
        localStorage.setItem(CONFIG.STORAGE.progress,JSON.stringify(obj));}
    }catch{}
    this.cache=obj;return obj;
  },
  write(){try{localStorage.setItem(CONFIG.STORAGE.progress,JSON.stringify(this.cache||{}));}catch{}},
  get(lid,name){if(!lid||!name)return null;return this.read()[`${lid}::${name}`]||null;},
  set(lid,name,rec){
    if(!lid||!name||name==='訪客 (未登入)')return;
    const o=this.read();o[`${lid}::${name}`]={...rec,savedAt:new Date().toISOString()};this.cache=o;this.write();
  },
  nested(){
    const o=this.read(),out={};
    Object.entries(o).forEach(([k,v])=>{
      const i=k.indexOf('::');if(i<0)return;
      const lid=k.slice(0,i),nm=k.slice(i+2);
      if(!out[lid])out[lid]={};out[lid][nm]=normalizeRecord(v);
    });
    return out;
  }
};

/* ===================== 網絡寫入佇列 ===================== */
function readFcCredential_(){
  try{
    return sessionStorage.getItem('fc_google_credential')||localStorage.getItem('hinhin_google_credential')||sessionStorage.getItem('hinhin_google_credential')||'';
  }catch{return '';}
}
const progressQueueKey=CONFIG.STORAGE.progress+':pending';
const SaveQueue={
  pending:new Map(), timer:null, inFlight:null,
  restore(){
    try{
      const entries=JSON.parse(localStorage.getItem(progressQueueKey));
      if(Array.isArray(entries))this.pending=new Map(entries);
    }catch(error){console.warn('無法載入待同步進度',error);}
  },
  save(){
    try{
      localStorage.setItem(progressQueueKey,JSON.stringify([...this.pending]));
    }catch(error){console.warn('無法儲存待同步進度',error);}
  },
  push(key,payload,immediate){
    this.pending.set(key,payload);
    this.save();
    if(immediate)return this.flush().then(()=>!this.pending.has(key));
    if(!this.timer)this.timer=setTimeout(()=>this.flush(),CONFIG.SAVE_THROTTLE_MS);
    return null;
  },
  flush(){
    if(this.timer){clearTimeout(this.timer);this.timer=null;}
    if(this.inFlight)return this.inFlight;
    if(!this.pending.size||!isScriptConfigured()||navigator.onLine===false)return Promise.resolve();
    this.inFlight=this.send().finally(()=>{this.inFlight=null;});
    return this.inFlight;
  },
  async send(){
    try{
      const credential=readFcCredential_();
      while(this.pending.size){
        const entries=[...this.pending].slice(0,10);
        const records=entries.map(([,record])=>record);
        const body=JSON.stringify({action:'saveProgressBatch',appVersion:APP_VERSION,credential,records});
        const response=await fetch(CONFIG.GOOGLE_SCRIPT_URL,{method:'POST',redirect:'follow',
          headers:{'Content-Type':'text/plain;charset=utf-8'},body});
        const result=await response.json();
        if(!response.ok||result?.error||!(result?.ok===true||result?.success===true||result?.result==='success')){
          throw new Error(result?.error||result?.message||'後端未確認儲存');
        }
        for(const [key,record] of entries){
          if(this.pending.get(key)===record)this.pending.delete(key);
        }
        this.save();
      }
    }catch(error){
      console.warn('課堂進度仍待同步',error);
    }
  }
};
SaveQueue.restore();
window.addEventListener('online',()=>SaveQueue.flush());
setInterval(()=>SaveQueue.flush(),15000);
SaveQueue.flush();

function registerUserOnLogin(userName, credential){
    if(!userName||userName==='訪客 (未登入)'||!isScriptConfigured())return;
  const ck=CONFIG.STORAGE.registered+userName;
  try{const last=localStorage.getItem(ck);if(last&&Date.now()-Number(last)<6*3600*1000)return;}catch{}
  fetch(CONFIG.GOOGLE_SCRIPT_URL,{method:'POST',redirect:'follow',
    headers:{'Content-Type':'text/plain;charset=utf-8'},
body:JSON.stringify({action:'registerUser',userName,credential:credential||readFcCredential_(),
      form:parseUserForm(userName)||'',role:isTeacher(userName)?'teacher':'student',
      loginAt:new Date().toISOString(),device:navigator.userAgent.slice(0,120)})
  }).then(()=>{try{localStorage.setItem(ck,String(Date.now()));}catch{}}).catch(()=>{});
}

/* ===================== 示範數據 ===================== */
function demoHeat(peaks){const a=new Array(HEAT_BUCKETS).fill(0);peaks.forEach(([i,v])=>{a[i]=v;});return a;}
const DUMMY_LESSONS=[
  {id:'lesson_demo_1',topic:'Ch.1 細胞',title:'細胞的結構與功能',
   description:'學習細胞的基本結構，包括細胞膜、細胞核及各種胞器的功能。',
   videoId:'NVr2vCdWlzw',dueDate:'2026-05-30',estimatedMin:15,targetForm:'All',
   questions:[
     {id:'q1',type:'mcq',text:'細胞膜的主要成分是？',options:['磷脂雙層','蛋白質','碳水化合物','DNA'],answer:'0'},
     {id:'q2',type:'fill',text:'細胞的「能量工廠」是指哪種胞器？',options:[],answer:'粒線體'}]},
  {id:'lesson_demo_2',topic:'Ch.4 光合作用',title:'光合作用與呼吸作用',
   description:'深入了解植物如何利用光能合成有機物。',
   videoId:'gg9sNE_EEH4',dueDate:'2026-06-06',estimatedMin:20,targetForm:'5',
   questions:[{id:'q1',type:'mcq',text:'光合作用的主要場所是？',options:['細胞核','葉綠體','粒線體','核糖體'],answer:'1'}]},
  {id:'demo_3',topic:'E1 人體生理學',title:'消化系統概論（自由觀看）',
   description:'認識人體消化系統的組成與功能。',videoId:'Og5xAdC8EUI',dueDate:'',estimatedMin:18,targetForm:'6',questions:[]},
  {id:'demo_4',topic:'Ch.12 遺傳',title:'DNA 結構與複製（自由觀看）',
   description:'探討 DNA 雙螺旋結構及複製機制。',videoId:'TNKWgcFPHqw',dueDate:'',estimatedMin:12,targetForm:'All',questions:[]},
  {id:'lesson_demo_5',topic:'E2 生態學',title:'生態系統與能量流動',
   description:'了解生態系統的結構、能量流動和物質循環。',videoId:'eGSxjAl-0qM',dueDate:'2026-05-28',estimatedMin:16,targetForm:'5',questions:[]},
];
const DUMMY_PROGRESS={
  'lesson_demo_1':{
    'WAN YU FUNG (25-26) 5A28':{watchPct:100,watchedSec:900,durationSec:900,totalWatchSec:1080,sessions:2,seekCount:3,maxRate:1,
      focusLoss:1,lastPosition:898,segments:'0-899',heat:demoHeat([[12,6],[13,9],[24,4]]),answers:{q1:'0',q2:'粒線體'},
      correct:2,totalQ:2,score:100,startedAt:'2026-05-14T10:00:00Z',lastViewAt:'2026-05-14T10:32:00Z',completedAt:'2026-05-14T10:30:00Z'},
    'CHAN SIU MING (25-26) 5A03':{watchPct:65,watchedSec:585,durationSec:900,totalWatchSec:600,sessions:1,seekCount:2,maxRate:1.5,
      focusLoss:3,lastPosition:584,segments:'0-584',heat:demoHeat([[12,3]]),answers:{},correct:0,totalQ:2,score:null,
      startedAt:'2026-05-15T09:00:00Z',lastViewAt:'2026-05-15T09:11:00Z',completedAt:''},
    'LEE KA YEE (25-26) 5B12':{watchPct:92,watchedSec:828,durationSec:900,totalWatchSec:950,sessions:3,seekCount:11,maxRate:2,
      focusLoss:2,lastPosition:820,segments:'0-300,340-867',heat:demoHeat([[12,7],[25,5]]),answers:{q1:'0'},
      correct:1,totalQ:2,score:50,startedAt:'2026-05-13T14:00:00Z',lastViewAt:'2026-05-16T21:04:00Z',completedAt:''},
    'NG HOI LAM (25-26) 5A15':{watchPct:100,watchedSec:900,durationSec:900,totalWatchSec:300,sessions:1,seekCount:14,maxRate:2,
      focusLoss:0,lastPosition:899,segments:'0-899',heat:demoHeat([[5,2]]),answers:{q1:'1',q2:'粒線體'},
      correct:1,totalQ:2,score:50,startedAt:'2026-05-15T15:00:00Z',lastViewAt:'2026-05-15T16:02:00Z',completedAt:'2026-05-15T16:00:00Z'},
    'WONG TSUN HEI (25-26) 6A07':{watchPct:45,watchedSec:405,durationSec:900,totalWatchSec:420,sessions:1,seekCount:1,maxRate:1,
      focusLoss:5,lastPosition:404,segments:'0-404',heat:[],answers:{},correct:0,totalQ:2,score:null,
      startedAt:'2026-05-16T08:30:00Z',lastViewAt:'2026-05-16T08:38:00Z',completedAt:''}},
  'lesson_demo_2':{
    'LEE KA YEE (25-26) 5B12':{watchPct:78,watchedSec:936,durationSec:1200,totalWatchSec:990,sessions:2,seekCount:4,maxRate:1,
      focusLoss:1,lastPosition:930,segments:'0-935',heat:demoHeat([[20,4]]),answers:{},correct:0,totalQ:1,score:null,
      startedAt:'2026-05-15T11:00:00Z',lastViewAt:'2026-05-15T11:20:00Z',completedAt:''},
    'CHAN SIU MING (25-26) 5A03':{watchPct:100,watchedSec:1200,durationSec:1200,totalWatchSec:1320,sessions:2,seekCount:2,maxRate:1,
      focusLoss:0,lastPosition:1198,segments:'0-1199',heat:demoHeat([[18,3],[19,5]]),answers:{q1:'1'},correct:1,totalQ:1,score:100,
      startedAt:'2026-05-16T08:00:00Z',lastViewAt:'2026-05-16T09:01:00Z',completedAt:'2026-05-16T09:00:00Z'}},
};
const DUMMY_USERS=[
  'WAN YU FUNG (25-26) 5A28','CHAN SIU MING (25-26) 5A03','LEE KA YEE (25-26) 5B12',
  'NG HOI LAM (25-26) 5A15','WONG TSUN HEI (25-26) 6A07','CHEUNG MAN HO (25-26) 5A22','LIU KA WAI (25-26) 6B05',
];

/* ===================== Toast ===================== */
const TOAST_STYLE={
  info:{bg:'bg-indigo-500',border:'border-indigo-600',icon:'fa-circle-info'},
  success:{bg:'bg-green-500',border:'border-green-600',icon:'fa-circle-check'},
  warning:{bg:'bg-amber-500',border:'border-amber-600',icon:'fa-triangle-exclamation'},
  error:{bg:'bg-red-500',border:'border-red-600',icon:'fa-circle-xmark'}};
const ToastContext=createContext(null);
function ToastProvider({children}){
  const [toasts,setToasts]=useState([]);
  const add=useCallback((message,type='info',duration=3000)=>{
    const id=Date.now()+Math.random();
    setToasts(p=>[...p.slice(-4),{id,message,type}]);
    if(duration>0)setTimeout(()=>setToasts(p=>p.filter(t=>t.id!==id)),duration);
  },[]);
  return (<ToastContext.Provider value={add}>
    {children}
    <div className="fixed top-16 right-4 z-[9999] flex flex-col gap-2 pointer-events-none" style={{maxWidth:'330px'}}>
      <AnimatePresence>{toasts.map(t=>{const s=TOAST_STYLE[t.type]||TOAST_STYLE.info;return (
        <motion.div key={t.id} initial={{opacity:0,x:60,scale:.9}} animate={{opacity:1,x:0,scale:1}} exit={{opacity:0,x:60,scale:.9}}
          className={`${s.bg} ${s.border} border-l-4 text-white px-4 py-3 rounded-xl shadow-2xl pointer-events-auto flex items-center gap-2 text-sm`}>
          <i className={`fas ${s.icon} flex-shrink-0`}></i><span>{t.message}</span></motion.div>);})}
      </AnimatePresence>
    </div></ToastContext.Provider>);
}
function useToast(){return useContext(ToastContext);}

/* ===================== Google 登入 ===================== */
function useGoogleSignIn(userName,setUserName,enabled=true){
  const att=useRef(0);
  useEffect(()=>{
    if(!enabled)return;
    if(userName){document.body.classList.add('logged-in');return;}
    document.body.classList.remove('logged-in');
    let timer=null;
    function tryRender(){
      att.current++;
      if(!window.google?.accounts?.id){if(att.current<60)timer=setTimeout(tryRender,300);return;}
      const el=document.getElementById('googleSignInDiv');
      if(!el){if(att.current<60)timer=setTimeout(tryRender,300);return;}
      try{
        window.google.accounts.id.initialize({client_id:CONFIG.GOOGLE_CLIENT_ID,callback:r=>{
          try{
            const p=decodeJwt(r.credential);const email=p.email||'';const name=p.name||email;
            if(!CONFIG.ALLOWED_EMAIL_DOMAIN||email.endsWith(CONFIG.ALLOWED_EMAIL_DOMAIN)){
              try{sessionStorage.setItem('fc_google_credential',r.credential);}catch{}
              setUserName(name);localStorage.setItem(CONFIG.STORAGE.username,name);registerUserOnLogin(name,r.credential);
            }else alert(`請使用學校電郵 (${CONFIG.ALLOWED_EMAIL_DOMAIN}) 登入`);
          }catch{alert('登入失敗，請重試');}
        }});
        window.google.accounts.id.renderButton(el,{theme:'outline',size:'large',width:300});
      }catch{}
    }
    timer=setTimeout(tryRender,300);
    return ()=>{if(timer)clearTimeout(timer);};
  },[userName,setUserName,enabled]);
}

/* ===================== Hooks：課題 ===================== */
function normalizeLesson(l){
  const o={...l};
  o.estimatedMin=Number(o.estimatedMin||0);
  if(typeof o.questions==='string'){try{o.questions=JSON.parse(o.questions)||[];}catch{o.questions=[];}}
  if(!Array.isArray(o.questions))o.questions=[];
  o.questions=o.questions.map((q,i)=>({
    id:q.id||`q${i+1}`,type:q.type==='fill'?'fill':'mcq',text:q.text||'',
    options:Array.isArray(q.options)?q.options:(typeof q.options==='string'?String(q.options).split('|'):[]),
    answer:q.answer==null?'':String(q.answer)}));
  o.topic=o.topic||'未分類';o.dueDate=o.dueDate?String(o.dueDate).slice(0,10):'';
  o.targetForm=o.targetForm||'All';
  return o;
}
function useLessons(){
  const KEY=CONFIG.STORAGE.lessons, STALE=3*60*1000;
  const readCache=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'null');}catch{return null;}};
  const boot=readCache();
  const [lessons,setLessons]=useState((boot?.data||[]).map(normalizeLesson));
  const [loading,setLoading]=useState(!boot?.data?.length);
  const [syncing,setSyncing]=useState(false);
  const [error,setError]=useState(null);
  const fetchLessons=useCallback(async(silent=false)=>{
    if(!silent)setLoading(true);else setSyncing(true);
    setError(null);
    if(!isScriptConfigured()){setLessons(DUMMY_LESSONS.map(normalizeLesson));setLoading(false);setSyncing(false);return;}
    try{
      const res=await fetch(`${CONFIG.GOOGLE_SCRIPT_URL}?action=getLessons&t=${Date.now()}`);
      if(!res.ok)throw new Error('HTTP '+res.status);
      const data=await res.json();
      if(data.error)throw new Error(data.error);
      const arr=Array.isArray(data.lessons)?data.lessons.map(normalizeLesson):[];
const result=arr;      setLessons(result);
      try{localStorage.setItem(KEY,JSON.stringify({data:result,ts:Date.now()}));}catch{}
    }catch(e){
      if(!readCache()?.data?.length)setLessons(DUMMY_LESSONS.map(normalizeLesson));
      setError(`⚠️ 無法連接 Google Sheet，顯示示範／快取數據。(${e.message})`);
    }finally{setLoading(false);setSyncing(false);}
  },[]);
  useEffect(()=>{
    const c=readCache();
    if(!c?.data?.length){fetchLessons(false);return;}
    if(Date.now()-(c.ts||0)>STALE)fetchLessons(true);
  },[fetchLessons]);
  return {lessons,loading,syncing,error,refetchLessons:()=>fetchLessons(false)};
}

/* ===================== Hooks：登入名冊 ===================== */
function useRegisteredUsers(userName){
  const [users,setUsers]=useState([]);
  const [userMap,setUserMap]=useState({});
  const [loading,setLoading]=useState(false);
  const fetchUsers=useCallback(async()=>{
    if(!userName||!isTeacher(userName)){setUsers([]);setUserMap({});return;}
    setLoading(true);
    const applyDummy=()=>{setUsers(DUMMY_USERS);
      setUserMap(Object.fromEntries(DUMMY_USERS.map(n=>[n,{lastLoginAt:'',loginCount:1}])));};
    if(!isScriptConfigured()){applyDummy();setLoading(false);return;}
    try{
      const res=await fetch(`${CONFIG.GOOGLE_SCRIPT_URL}?action=getUsers&t=${Date.now()}`);
      const data=await res.json();
      const arr=Array.isArray(data.users)?data.users:[];
      if(arr.length){
        const names=[],map={};
        arr.forEach(u=>{
          const n=typeof u==='string'?u:(u.userName||u.name||'');
          if(!n)return;names.push(n);
          map[n]=typeof u==='string'?{}:{lastLoginAt:u.lastLoginAt||'',loginCount:Number(u.loginCount||0),form:u.form||''};
        });
        setUsers(names);setUserMap(map);
}else{setUsers([]);setUserMap({});}
    }catch{applyDummy();}
    finally{setLoading(false);}
  },[userName]);
  useEffect(()=>{fetchUsers();},[fetchUsers]);
  return {users,userMap,loading,refetchUsers:fetchUsers};
}

/* ===================== Hooks：進度 ===================== */
function useProgressData(userName){
  const [allProgress,setAllProgress]=useState(null);
  const [loading,setLoading]=useState(false);
  const [syncing,setSyncing]=useState(false);
  const [error,setError]=useState(null);
  const [lastSync,setLastSync]=useState(null);

  const fetchProgress=useCallback(async(silent=false)=>{
    if(!userName||userName==='訪客 (未登入)')return;
    setError(null);
    const local=LocalProgress.nested();
    const hasLocal=Object.keys(local).length>0;
    if(hasLocal&&!silent){setAllProgress(prev=>prev||local);setLoading(false);}
    else if(!silent&&!hasLocal)setLoading(true);
    if(!isScriptConfigured()){
      setAllProgress(hasLocal?local:DUMMY_PROGRESS);setLoading(false);setLastSync(new Date().toISOString());return;}
    setSyncing(true);
    try{
const scope=isTeacher(userName)?'all':'me';
      const res=await fetch(`${CONFIG.GOOGLE_SCRIPT_URL}?action=getProgress&scope=${scope}`
        +`&student=${encodeURIComponent(userName)}&t=${Date.now()}`);      const data=await res.json();
if(data.error||data.ok===false)throw new Error(data.error||'後端回應失敗');
      const remote={};
      Object.entries(data.progress||{}).forEach(([lid,m])=>{
        remote[lid]={};Object.entries(m||{}).forEach(([n,r])=>{remote[lid][n]=normalizeRecord(r);});
      });
      const merged={};
      const lids=new Set([...Object.keys(remote),...Object.keys(local)]);
      lids.forEach(lid=>{
        merged[lid]={};
        const names=new Set([...Object.keys(remote[lid]||{}),...Object.keys(local[lid]||{})]);
        names.forEach(n=>{merged[lid][n]=mergeRecords(remote[lid]?.[n],local[lid]?.[n]);});
      });
setAllProgress(Object.keys(merged).length?merged:(hasLocal?local:{}));
      setLastSync(new Date().toISOString());
    }catch(e){
      setError(e.message);
      if(!hasLocal)setAllProgress(DUMMY_PROGRESS);else setAllProgress(local);
    }finally{setSyncing(false);setLoading(false);}
  },[userName]);

  const submitProgress=useCallback((lessonId,rec,opts={})=>{
    const {isAssignment=true,immediate=false}=opts;
    if(!userName||userName==='訪客 (未登入)'||!isAssignment)return;
    const full={...rec,lessonId,student:userName,form:parseUserForm(userName)||'',
      appVersion:APP_VERSION,device:(navigator.userAgent||'').slice(0,120),updatedAt:new Date().toISOString()};
    LocalProgress.set(lessonId,userName,full);
    setAllProgress(prev=>{
      const next={...(prev||{})};
      next[lessonId]={...(next[lessonId]||{}),[userName]:normalizeRecord(full)};
      return next;
    });
    return SaveQueue.push(`${lessonId}::${userName}`,full,immediate);
  },[userName]);

  const getProgress=useCallback((lessonId,name=userName)=>{
    const r=allProgress?.[lessonId]?.[name];
    if(r)return r;
    return normalizeRecord(LocalProgress.get(lessonId,name||userName));
  },[allProgress,userName]);

  useEffect(()=>{fetchProgress(false);},[fetchProgress]);
  return {allProgress,loading,syncing,error,lastSync,submitProgress,getProgress,refetch:()=>fetchProgress(true)};
}

/* ===================== 教師分析核心 ===================== */
function useAnalytics(lessons,allProgress,registeredUsers,userMap){
  return useMemo(()=>{
    const assigned=lessons.filter(isAssignedLesson);
    const nameSet=new Set();
    Object.values(allProgress||{}).forEach(m=>Object.keys(m||{}).forEach(n=>nameSet.add(n)));
    (registeredUsers||[]).forEach(n=>nameSet.add(n));
    const roster=[...nameSet]
      .filter(n=>n&&n!=='訪客 (未登入)'&&!isTeacher(n))
      .map(n=>({name:n,...parseUsername(n),lastLoginAt:userMap?.[n]?.lastLoginAt||''}))
      .sort(sortStudentCmp);
    const forms=[...new Set(roster.map(s=>s.form).filter(Boolean))].sort();

    const lessonStats=assigned.map(lesson=>{
      const map=allProgress?.[lesson.id]||{};
      const expected=roster.filter(s=>matchesTargetForm(lesson.targetForm,s.form));
      const rows=expected.map(s=>({student:s,p:map[s.name]||null}));
      Object.keys(map).forEach(n=>{
        if(!expected.some(e=>e.name===n))rows.push({student:{name:n,...parseUsername(n)},p:map[n]});
      });
      const started=rows.filter(r=>(r.p?.watchPct||0)>0).length;
      const completed=rows.filter(r=>r.p?.completedAt).length;
      const notStarted=rows.filter(r=>!((r.p?.watchPct||0)>0)).map(r=>r.student.name);
      const withData=rows.filter(r=>r.p);
      const avgWatch=avgOf(rows.map(r=>r.p?.watchPct||0));
      const totalMin=sumOf(rows.map(r=>r.p?.totalWatchSec||0))/60;
      const scores=withData.map(r=>r.p.score).filter(v=>v!=null&&isFinite(v));
      const flagged=rows.filter(r=>r.p&&computeFlags(lesson,r.p).length>0).length;
      const completionRate=rows.length?Math.round(completed/rows.length*100):0;
      const lastActive=rows.map(r=>r.p?.lastViewAt||r.p?.completedAt||'').filter(Boolean).sort().pop()||'';
      return {lesson,rows,expectedCount:rows.length,started,completed,notStarted,avgWatch,
        totalMin,avgScore:scores.length?Math.round(avgOf(scores)):null,flagged,completionRate,
        progressMap:map,classmates:expected.map(e=>e.name),lastActive};
    }).sort((a,b)=>String(b.lesson.dueDate||'').localeCompare(String(a.lesson.dueDate||'')));

    const studentStats=roster.map(s=>{
      const mine=assigned.filter(l=>matchesTargetForm(l.targetForm,s.form));
      const items=mine.map(l=>({lesson:l,p:allProgress?.[l.id]?.[s.name]||null}));
      const completed=items.filter(i=>i.p?.completedAt).length;
      const started=items.filter(i=>(i.p?.watchPct||0)>0).length;
      const overdue=items.filter(i=>!i.p?.completedAt&&i.lesson.dueDate&&isOverdue(i.lesson.dueDate)).length;
      const avgWatch=items.length?avgOf(items.map(i=>i.p?.watchPct||0)):0;
      const totalMin=sumOf(items.map(i=>i.p?.totalWatchSec||0))/60;
      const scores=items.map(i=>i.p?.score).filter(v=>v!=null&&isFinite(v));
      const lastActive=items.map(i=>i.p?.lastViewAt||i.p?.completedAt||'').filter(Boolean).sort().pop()||s.lastLoginAt||'';
      const flags=items.reduce((a,i)=>a+computeFlags(i.lesson,i.p).length,0);
      return {...s,items,total:items.length,completed,started,overdue,avgWatch,totalMin,
        avgScore:scores.length?Math.round(avgOf(scores)):null,lastActive,flags,
        completionRate:items.length?Math.round(completed/items.length*100):0};
    });

    const formStats=forms.map(f=>{
      const ss=studentStats.filter(s=>s.form===f);
      return {form:f,count:ss.length,completionRate:ss.length?Math.round(avgOf(ss.map(s=>s.completionRate))):0,
        avgWatch:ss.length?Math.round(avgOf(ss.map(s=>s.avgWatch))):0,
        overdue:sumOf(ss.map(s=>s.overdue))};
    });

    const totalExpected=sumOf(lessonStats.map(s=>s.expectedCount));
    const totalCompleted=sumOf(lessonStats.map(s=>s.completed));
    const totalStarted=sumOf(lessonStats.map(s=>s.started));
    const totalMinutes=sumOf(lessonStats.map(s=>s.totalMin));
    const todayStr=getHKDateString();
    const activeToday=new Set();
    Object.values(allProgress||{}).forEach(m=>Object.entries(m||{}).forEach(([n,p])=>{
      const t=p?.lastViewAt||p?.completedAt||'';
      if(t&&getHKDateString(new Date(t))===todayStr)activeToday.add(n);
    }));
    const recent=[];
    Object.entries(allProgress||{}).forEach(([lid,m])=>{
      const lesson=lessons.find(l=>l.id===lid);if(!lesson)return;
      Object.entries(m||{}).forEach(([n,p])=>{
        const t=p?.lastViewAt||p?.completedAt||p?.startedAt||'';
        if(t)recent.push({name:n,lesson,p,time:t});
      });
    });
    recent.sort((a,b)=>String(b.time).localeCompare(String(a.time)));

    const followUp=[];
    lessonStats.forEach(s=>{
      if(!s.lesson.dueDate)return;
      const d=daysUntilDue(s.lesson.dueDate);
      if(d===null||d>2)return;
      s.rows.filter(r=>!r.p?.completedAt).forEach(r=>{
        followUp.push({lesson:s.lesson,student:r.student,p:r.p,overdue:isOverdue(s.lesson.dueDate),days:d});
      });
    });
    followUp.sort((a,b)=>(a.days-b.days)||((a.p?.watchPct||0)-(b.p?.watchPct||0)));

    return {assigned,roster,forms,lessonStats,studentStats,formStats,recent:recent.slice(0,25),followUp,
      totals:{expected:totalExpected,completed:totalCompleted,started:totalStarted,
        completionRate:totalExpected?Math.round(totalCompleted/totalExpected*100):0,
        avgWatch:lessonStats.length?Math.round(avgOf(lessonStats.map(s=>s.avgWatch))):0,
        minutes:Math.round(totalMinutes),students:roster.length,activeToday:activeToday.size,
        flagged:sumOf(lessonStats.map(s=>s.flagged))}};
  },[lessons,allProgress,registeredUsers,userMap]);
}

function buildQuestionAnalytics(lesson,rows){
  const qs=lesson.questions||[];
  return qs.map((q,i)=>{
    let answered=0,correct=0;const dist={};
    rows.forEach(({p})=>{
      const a=p?.answers?.[q.id];
      if(a===undefined||a===null||a==='')return;
      answered++;
      const key=q.type==='mcq'?String(a):String(a).trim();
      dist[key]=(dist[key]||0)+1;
      if(isAnswerCorrect(q,a))correct++;
    });
    return {q,index:i,answered,correct,rate:answered?Math.round(correct/answered*100):null,dist};
  });
}

/* ===================== 共用元件 ===================== */
const ProgressRing=memo(function ProgressRing({pct=0,size=48,strokeWidth=4,label='',className=''}){
  const r=(size-strokeWidth*2)/2,C=2*Math.PI*r,off=C-(clamp(pct,0,100)/100)*C;
  const color=pct>=CONFIG.VIDEO_COMPLETE_THRESHOLD?'#22c55e':pct>=30?'#f59e0b':'#ef4444';
  return (<div className={`relative inline-flex items-center justify-center ${className}`} style={{width:size,height:size}}>
    <svg width={size} height={size}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="currentColor" className="text-gray-200 dark:text-gray-700" strokeWidth={strokeWidth}/>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round"
        strokeDasharray={C} strokeDashoffset={off} className="progress-ring-circle"/>
    </svg>
    <span className="absolute text-[10px] font-bold" style={{color}}>{label||`${Math.round(pct)}%`}</span>
  </div>);
});

function StatusBadge({status,compact=false}){
  const map={
    not_started:{label:'未開始',cls:'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400',icon:'fa-circle'},
    watching:{label:'觀看中',cls:'bg-blue-100 text-blue-600 dark:bg-blue-900/50 dark:text-blue-300',icon:'fa-play-circle'},
    watched:{label:'看完待答',cls:'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/50 dark:text-cyan-300',icon:'fa-eye'},
    answering:{label:'作答中',cls:'bg-purple-100 text-purple-600 dark:bg-purple-900/50 dark:text-purple-300',icon:'fa-pen-to-square'},
    completed:{label:'已完成',cls:'bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-300',icon:'fa-circle-check'},
    overdue:{label:'已逾期',cls:'bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-300',icon:'fa-clock'},
    free:{label:'自由觀看',cls:'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400',icon:'fa-eye'}};
  const s=map[status]||map.not_started;
  return (<span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full ${s.cls}`}>
    <i className={`fas ${s.icon} text-[10px]`}></i>{!compact&&s.label}</span>);
}

function FlagChips({flags,size='xs'}){
  if(!flags||!flags.length)return null;
  return (<div className="flex flex-wrap gap-1">
    {flags.map(f=><span key={f.k} className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${f.cls}`}>{f.label}</span>)}
  </div>);
}

function CoverageBar({segments,duration,height=8,title}){
  const ranges=useMemo(()=>parseRanges(segments),[segments]);
  if(!duration||duration<=0||!ranges.length)
    return <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full" style={{height}} title={title||'無覆蓋資料'} />;
  return (<div className="relative w-full bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden" style={{height}} title={title}>
    {ranges.map(([s,e],i)=>(
      <div key={i} className="absolute top-0 bottom-0 bg-gradient-to-r from-indigo-400 to-purple-500"
        style={{left:`${clamp((s/duration)*100,0,100)}%`,width:`${clamp(((e-s+1)/duration)*100,0.6,100)}%`}}/>))}
  </div>);
}

function EmptyState({icon,title,subtitle,action}){
  return (<div className="flex flex-col items-center justify-center py-12 text-center gap-3">
    <div className="text-5xl opacity-40">{icon}</div>
    <div className="font-bold text-gray-600 dark:text-gray-300 text-base">{title}</div>
    {subtitle&&<p className="text-sm text-gray-400 dark:text-gray-500 max-w-xs">{subtitle}</p>}
    {action}</div>);
}
function LessonSkeletonList(){
  return <div className="space-y-3">{[1,2,3].map(i=><div key={i} className="lesson-skeleton" style={{opacity:1-i*.2}}></div>)}</div>;
}
function MiniStatCard({icon,label,value,color='indigo',sub,onClick}){
  const cm={indigo:'from-indigo-500 to-purple-500',green:'from-green-500 to-emerald-500',blue:'from-blue-500 to-cyan-500',
    amber:'from-amber-500 to-orange-500',red:'from-red-500 to-rose-500',gray:'from-gray-400 to-gray-500'};
  const W=onClick?'button':'div';
  return (<W onClick={onClick} className={`bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl p-3 text-left ${onClick?'hover:shadow-md hover:border-indigo-200 transition-all':''}`}>
    <div className="flex items-center gap-2 mb-1">
      <div className={`w-7 h-7 rounded-lg bg-gradient-to-br ${cm[color]} flex items-center justify-center text-white text-xs flex-shrink-0`}>
        <i className={`fas ${icon}`}></i></div>
      <span className="text-[10px] text-gray-500 dark:text-gray-400 font-medium truncate">{label}</span></div>
    <div className={`text-xl font-extrabold bg-gradient-to-r ${cm[color]} bg-clip-text text-transparent`}>{value}</div>
    {sub&&<div className="text-[10px] text-gray-400 mt-0.5">{sub}</div>}
  </W>);
}

function LessonCard({lesson,progress,onClick}){
  const pct=progress?.watchPct||0;
  const done=!!progress?.completedAt;
  const answered=progress?.answers?Object.keys(progress.answers).length:0;
  const totalQ=lesson.questions?.length||0;
  const assigned=isAssignedLesson(lesson);
  let status=computeStatus(lesson,progress);
  if(!assigned&&status==='not_started')status='free';
  if(assigned&&!done&&lesson.dueDate&&isOverdue(lesson.dueDate)&&pct===0)status='overdue';
  const days=daysUntilDue(lesson.dueDate);
  return (<motion.button whileTap={{scale:.99}} onClick={onClick}
    className={`w-full text-left bg-white dark:bg-gray-800 border rounded-2xl overflow-hidden card-elevation transition-all ${done?'border-green-200 dark:border-green-800/50':'border-gray-100 dark:border-gray-700'}`}>
    <div className="flex">
      <div className="relative flex-shrink-0 w-24 sm:w-28 video-thumb flex items-center justify-center">
        {done&&<div className="absolute inset-0 bg-green-500/80 flex items-center justify-center"><i className="fas fa-check text-white text-3xl"></i></div>}
        {!done&&pct>0&&<div className="absolute bottom-1 left-1 right-1 h-1 bg-black/30 rounded-full overflow-hidden">
          <div className={`h-full ${watchPctBg(pct)}`} style={{width:fmtPct(pct)}}/></div>}
        {lesson.estimatedMin>0&&<span className="absolute top-1.5 right-1.5 text-[10px] bg-black/60 text-white px-1.5 py-0.5 rounded font-bold">{lesson.estimatedMin}分</span>}
        {!assigned&&<span className="absolute top-1.5 left-1.5 text-[9px] bg-white/85 text-gray-700 px-1.5 py-0.5 rounded font-bold"><i className="fas fa-eye mr-0.5"></i>自由</span>}
      </div>
      <div className="flex-1 min-w-0 p-3 sm:p-3.5">
        <div className="flex items-start justify-between gap-2 mb-1">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            <span className="text-[10px] bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 px-2 py-0.5 rounded-md font-bold border border-indigo-100 dark:border-indigo-800/50">{lesson.topic}</span>
            <StatusBadge status={status}/>
          </div>
          {assigned&&<div className="flex-shrink-0"><ProgressRing pct={pct} size={36} strokeWidth={3.5}/></div>}
        </div>
        <h3 className="font-bold text-gray-800 dark:text-gray-100 text-sm sm:text-[15px] leading-tight line-clamp-2 mb-1">{lesson.title}</h3>
        {lesson.description&&<p className="text-[11px] text-gray-400 dark:text-gray-500 line-clamp-1 mb-1.5">{lesson.description}</p>}
        <div className="flex items-center gap-2 text-[10px] text-gray-400 dark:text-gray-500 flex-wrap">
          {totalQ>0&&assigned&&<span className={answered>=totalQ?'text-green-500 font-bold':''}><i className="fas fa-question-circle mr-0.5"></i>{answered}/{totalQ}</span>}
          {assigned&&(progress?.totalWatchSec>0)&&<span><i className="fas fa-stopwatch mr-0.5"></i>{fmtMin(progress.totalWatchSec)}</span>}
          {lesson.dueDate&&!done&&<span className={`font-bold ${isOverdue(lesson.dueDate)?'text-red-500':days<=3?'text-amber-600 dark:text-amber-400':'text-gray-400'}`}>
            <i className="fas fa-calendar-alt mr-0.5"></i>
            {isOverdue(lesson.dueDate)?`逾期 ${Math.abs(days)} 天`:days===0?'今日截止':days===1?'明日截止':`${days} 天後截止`}</span>}
          {done&&<span className="text-green-500 dark:text-green-400 font-bold"><i className="fas fa-check mr-0.5"></i>已完成</span>}
          {!assigned&&<span className="text-gray-400 italic"><i className="fas fa-info-circle mr-0.5"></i>不記錄進度</span>}
        </div>
      </div>
    </div>
  </motion.button>);
}

function FocusTaskCard({lesson,progress,onClick}){
  const pct=progress?.watchPct||0;
  const overdue=lesson.dueDate&&isOverdue(lesson.dueDate);
  const days=daysUntilDue(lesson.dueDate);
  const soon=days!==null&&days>=0&&days<=1;
  const g=overdue?'from-red-500 via-rose-500 to-red-600':soon?'from-amber-500 via-orange-500 to-amber-600':'from-indigo-500 via-purple-500 to-indigo-600';
  return (<motion.button whileTap={{scale:.99}} onClick={onClick}
    className={`w-full text-left rounded-2xl bg-gradient-to-br ${g} text-white p-4 shadow-lg relative overflow-hidden${(soon||overdue)?' breathe-glow':''}`}>
    <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-12 translate-x-12 blur-2xl"></div>
    <div className="relative">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] bg-white/25 backdrop-blur px-2 py-0.5 rounded-md font-bold">{lesson.topic}</span>
          {overdue&&<span className="text-[10px] bg-red-700/80 px-2 py-0.5 rounded-md font-bold">⚠️ 已逾期 {Math.abs(days)} 天</span>}
          {soon&&!overdue&&<span className="text-[10px] bg-white/25 px-2 py-0.5 rounded-md font-bold">🔥 {days===0?'今日截止':'明日截止'}</span>}
        </div><i className="fas fa-arrow-right text-white/80"></i></div>
      <h3 className="font-bold text-base sm:text-lg leading-tight mb-1.5 line-clamp-2">{lesson.title}</h3>
      <div className="flex items-center gap-3 text-[11px] text-white/85 mb-2.5">
        {lesson.estimatedMin>0&&<span><i className="fas fa-clock mr-1"></i>{lesson.estimatedMin} 分鐘</span>}
        {lesson.dueDate&&<span><i className="fas fa-calendar mr-1"></i>{lesson.dueDate}</span>}
        {progress?.lastPosition>10&&<span><i className="fas fa-bookmark mr-1"></i>續看 {fmtDur(progress.lastPosition)}</span>}
      </div>
      {pct>0?(<div className="flex items-center gap-2">
        <div className="flex-1 h-2 bg-black/20 rounded-full overflow-hidden">
          <div className="h-full bg-white rounded-full" style={{width:fmtPct(pct)}}/></div>
        <span className="text-xs font-bold flex-shrink-0">{fmtPct(pct)}</span></div>
      ):(<div className="flex items-center gap-2 text-xs"><i className="fas fa-play-circle"></i><span className="font-bold">立即開始學習</span></div>)}
    </div></motion.button>);
}

function PendingTasksSection({lessons,userForm,getProgress,onOpenLesson}){
  const pending=useMemo(()=>lessons
    .filter(isAssignedLesson)
    .filter(l=>matchesTargetForm(l.targetForm,userForm))
    .filter(l=>!getProgress(l.id)?.completedAt)
    .sort((a,b)=>{
      const ao=a.dueDate&&isOverdue(a.dueDate),bo=b.dueDate&&isOverdue(b.dueDate);
      if(ao&&!bo)return -1;if(!ao&&bo)return 1;
      if(a.dueDate&&b.dueDate)return a.dueDate.localeCompare(b.dueDate);
      return a.dueDate?-1:b.dueDate?1:0;
    }),[lessons,userForm,getProgress]);
  if(!pending.length)return (
    <div className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 border border-green-200 dark:border-green-800/50 rounded-2xl p-6 text-center">
      <div className="text-4xl mb-2">🎉</div>
      <p className="font-bold text-green-700 dark:text-green-300">太棒了！沒有待辦任務</p>
      <p className="text-xs text-green-600/70 dark:text-green-400/70 mt-1">繼續探索影片庫學習更多內容吧</p></div>);
  const [focus,...rest]=pending;
  return (<div className="space-y-3">
    <FocusTaskCard lesson={focus} progress={getProgress(focus.id)} onClick={()=>onOpenLesson(focus)}/>
    {rest.length>0&&<div className="space-y-2">
      <p className="text-xs font-bold text-gray-500 dark:text-gray-400 px-1">其他待辦 ({rest.length})</p>
      {rest.slice(0,4).map(l=>{
        const p=getProgress(l.id),pct=p?.watchPct||0;
        const ov=l.dueDate&&isOverdue(l.dueDate),d=daysUntilDue(l.dueDate);
        return (<button key={l.id} onClick={()=>onOpenLesson(l)}
          className={`w-full text-left rounded-xl border p-2.5 transition-all ${ov?'border-red-200 dark:border-red-800/50 bg-red-50/50 dark:bg-red-900/10':'border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800'}`}>
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${ov?'bg-red-100 dark:bg-red-900/40 text-red-600':pct>0?'bg-blue-100 dark:bg-blue-900/40 text-blue-600':'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600'}`}>
              <i className={`fas ${ov?'fa-exclamation':pct>0?'fa-play':'fa-bolt'} text-xs`}></i></div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-800 dark:text-gray-100 text-sm truncate">{l.title}</p>
              <div className="flex items-center gap-2 text-[10px] text-gray-400 mt-0.5">
                {l.dueDate&&<span className={ov?'text-red-500 font-bold':d<=3?'text-amber-600 font-bold':''}>
                  {ov?`逾期 ${Math.abs(d)} 天`:d===0?'今日截止':`${d} 天後`}</span>}
                {pct>0&&<span className={watchPctColor(pct)+' font-bold'}>▶ {fmtPct(pct)}</span>}
              </div></div>
            <i className="fas fa-chevron-right text-gray-300 dark:text-gray-600 text-xs"></i>
          </div></button>);})}
    </div>}
  </div>);
}

function VideoLibraryEntryCard({totalCount,watchedCount,completedCount,freeCount,onClick}){
  const unwatched=totalCount-watchedCount;
  const pct=totalCount?Math.round(watchedCount/totalCount*100):0;
  return (<motion.button whileTap={{scale:.99}} onClick={onClick} className="w-full text-left rounded-2xl overflow-hidden shadow-md relative">
    <div className="bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-700 p-4 text-white relative">
      <div className="relative">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center"><i className="fas fa-film"></i></div>
            <div><p className="font-extrabold text-base leading-tight">影片庫</p>
              <p className="text-[10px] text-white/75">共 {totalCount} 部影片</p></div></div>
          <div className="flex items-center gap-1.5 text-xs bg-white/15 px-3 py-1.5 rounded-full font-bold">瀏覽全部 <i className="fas fa-arrow-right text-[10px]"></i></div>
        </div>
        <div className="mb-3">
          <div className="flex justify-between text-[10px] text-white/80 mb-1"><span><i className="fas fa-eye mr-1"></i>已觀看影片</span>
            <span className="font-bold">{watchedCount} / {totalCount}</span></div>
          <div className="h-2 bg-black/20 rounded-full overflow-hidden">
            <div className="h-full bg-white rounded-full relative" style={{width:`${pct}%`}}><div className="absolute inset-0 progress-shine rounded-full"/></div></div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[['已觀看',watchedCount,'fa-eye'],['已完成',completedCount,'fa-check-circle'],['未觀看',unwatched,'fa-play-circle']].map(([l,v,ic])=>(
            <div key={l} className="bg-white/15 rounded-xl p-2.5 text-center">
              <div className="text-lg font-extrabold">{v}</div>
              <div className="text-[9px] text-white/80 mt-0.5"><i className={`fas ${ic} mr-0.5`}></i>{l}</div></div>))}
        </div>
      </div></div>
    <div className="bg-white dark:bg-gray-800 border border-t-0 border-gray-100 dark:border-gray-700 rounded-b-2xl px-4 py-2.5 flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
      <span><i className="fas fa-folder text-indigo-400 text-[10px] mr-1"></i>所有課題</span>
      <span className="text-gray-200 dark:text-gray-600">·</span>
      <span><i className="fas fa-check text-green-400 text-[10px] mr-1"></i>已完成 {completedCount}</span>
      {freeCount>0&&<><span className="text-gray-200 dark:text-gray-600">·</span>
        <span><i className="fas fa-eye text-amber-400 text-[10px] mr-1"></i>自由 {freeCount}</span></>}
      <span className="ml-auto font-bold text-indigo-500 dark:text-indigo-400">查看 <i className="fas fa-chevron-right text-[10px]"></i></span>
    </div></motion.button>);
}

/* ===================== 首頁 ===================== */
function HomeScreen(props){
  const {userName,setUserName,setIsGuest,lessons,lessonsLoading,lessonsError,refetchLessons,
    getProgress,allProgress,onOpenLesson,onOpenTeacher,onOpenAdmin,onOpenStudents,
    previewStudent,setPreviewStudent,registeredUsers,lessonsSyncing,progressSyncing,analytics}=props;
  const teacher=previewStudent?false:isTeacher(userName);
  useGoogleSignIn(userName,setUserName,!previewStudent);

  const [activeTab,setActiveTab]=useState('home');
  const [filter,setFilter]=useState('all');
  const [search,setSearch]=useState('');
  const [openTopics,setOpenTopics]=useState({});
  const userForm=!teacher?parseUserForm(userName):null;
  const greeting=useMemo(getGreeting,[]);

  const visible=useMemo(()=>teacher?lessons:lessons.filter(l=>matchesTargetForm(l.targetForm,userForm)),[lessons,teacher,userForm]);
  const filtered=useMemo(()=>{
    let list=visible;
    if(search.trim()){const q=search.toLowerCase();
      list=list.filter(l=>l.title.toLowerCase().includes(q)||String(l.topic).toLowerCase().includes(q));}
    if(filter==='pending')list=list.filter(l=>isAssignedLesson(l)&&!getProgress(l.id)?.completedAt);
    else if(filter==='completed')list=list.filter(l=>!!getProgress(l.id)?.completedAt);
    else if(filter==='free')list=list.filter(l=>!isAssignedLesson(l));
    return list;
  },[visible,search,filter,getProgress]);

  const assignedVisible=useMemo(()=>visible.filter(isAssignedLesson),[visible]);
  const completedCount=assignedVisible.filter(l=>!!getProgress(l.id)?.completedAt).length;
  const inProgressCount=assignedVisible.filter(l=>{const p=getProgress(l.id);return p&&!p.completedAt&&(p.watchPct||0)>0;}).length;
  const pendingCount=assignedVisible.filter(l=>!getProgress(l.id)?.completedAt).length;
  const totalAssigned=assignedVisible.length;
  const freeCount=visible.length-totalAssigned;
  const watchedCount=visible.filter(l=>(getProgress(l.id)?.watchPct||0)>0).length;
  const myMinutes=Math.round(sumOf(visible.map(l=>getProgress(l.id)?.totalWatchSec||0))/60);

  const grouped=useMemo(()=>filtered.reduce((a,l)=>{
    const t=(l.topic&&String(l.topic).trim())||'未分類';(a[t]=a[t]||[]).push(l);return a;},{}),[filtered]);
  const sortedTopics=useMemo(()=>{
    const order=t=>{
      if(!t)return{g:999,n:999};
      const s=String(t).trim();
      let m=s.match(/^Ch\.?\s*(\d+)/i);if(m)return{g:1,n:+m[1]};
      m=s.match(/^E\s*(\d+)/i);if(m)return{g:2,n:+m[1]};
      if(s==='未分類')return{g:999,n:999};
      return{g:500,n:500};};
    return Object.entries(grouped).sort(([a],[b])=>{
      const A=order(a),B=order(b);
      return A.g!==B.g?A.g-B.g:A.n!==B.n?A.n-B.n:a.localeCompare(b,'zh-Hant');});
  },[grouped]);

  /* ---- 未登入 ---- */
  if(!userName)return (
    <div className="w-full max-w-md"><div className="glass-panel p-6 rounded-3xl shadow-2xl">
      <div className="text-center mb-6">
        <div className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-xl mb-4">
          <i className="fas fa-graduation-cap text-white text-3xl"></i></div>
        <h1 className="text-3xl font-extrabold text-gray-800 dark:text-gray-100">{CONFIG.APP_NAME}</h1>
        <p className="text-sm text-gray-400 mt-1">{CONFIG.APP_SUBTITLE}</p></div>
      <div className="p-5 rounded-2xl bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-indigo-900/20 dark:to-purple-900/20 border border-indigo-100 dark:border-indigo-800/50">
        <p className="text-sm text-gray-600 dark:text-gray-300 font-bold mb-4 text-center"><i className="fas fa-user-shield text-indigo-500 mr-2"></i>使用學校帳戶登入</p>
        <div id="googleSignInDiv" className="flex justify-center min-h-[40px] mb-3"></div>
        <div className="flex items-center gap-2 my-3"><div className="h-px bg-gray-200 dark:bg-gray-700 flex-1"/>
          <span className="text-xs text-gray-400">或</span><div className="h-px bg-gray-200 dark:bg-gray-700 flex-1"/></div>
        <button onClick={()=>{setIsGuest(true);setUserName('訪客 (未登入)');}}
          className="w-full py-2.5 px-4 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 rounded-xl border border-gray-200 dark:border-gray-600 text-sm font-medium">
          <i className="fas fa-user-secret mr-2"></i>訪客瀏覽（不記錄進度）</button></div>
      <p className="text-center text-[10px] text-gray-300 dark:text-gray-600 mt-4">v{APP_VERSION}</p>
    </div></div>);

  /* ---- 教師首頁 ---- */
  if(teacher){
    const T=analytics.totals;
    return (<div className="w-full max-w-2xl"><div className="glass-panel rounded-3xl shadow-xl overflow-hidden flex flex-col" style={{maxHeight:'94vh'}}>
      <div className="hero-gradient px-5 py-4 text-white relative flex-shrink-0">
        <div className="flex items-center justify-between relative">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center font-bold">{getInitials(userName)}</div>
            <div className="min-w-0"><p className="text-[11px] text-white/80">{greeting.text}{greeting.emoji}</p>
              <h2 className="font-bold text-base truncate flex items-center gap-1.5">{shortenName(userName)}
                <span className="text-[10px] bg-amber-500 px-1.5 py-0.5 rounded-full font-bold">老師</span></h2></div></div>
          <button onClick={()=>{setUserName('');localStorage.removeItem(CONFIG.STORAGE.username);}}
            className="text-xs text-white/80 hover:text-white flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10">
            <i className="fas fa-sign-out-alt"></i>登出</button></div>
      </div>
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-5">
        <div className="grid grid-cols-4 gap-2 mb-4">
          {[['派發任務',analytics.assigned.length,'from-indigo-500 to-purple-500'],
            ['學生人數',T.students,'from-blue-500 to-cyan-500'],
            ['整體完成率',`${T.completionRate}%`,'from-green-500 to-emerald-500'],
            ['今日活躍',T.activeToday,'from-amber-500 to-orange-500']].map(([l,v,g])=>(
            <div key={l} className={`bg-gradient-to-br ${g} text-white rounded-xl p-3 text-center`}>
              <div className="text-[10px] text-white/85">{l}</div><div className="text-2xl font-extrabold mt-0.5">{v}</div></div>))}
        </div>
        {analytics.followUp.length>0&&(
          <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-bold text-red-600 dark:text-red-300"><i className="fas fa-bell mr-1"></i>需要跟進（{analytics.followUp.length} 項）</p>
              <button onClick={onOpenTeacher} className="text-[11px] font-bold text-red-500">查看全部 <i className="fas fa-chevron-right"></i></button></div>
            <p className="text-[11px] text-red-500 dark:text-red-400">
              {analytics.followUp.slice(0,3).map(f=>`${f.student.form||''} ${shortenName(f.student.name)}（${f.lesson.title}）`).join('、')}
              {analytics.followUp.length>3?' 等…':''}</p></div>)}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-4">
          <button onClick={onOpenTeacher} className="bg-gradient-to-br from-amber-500 to-orange-500 text-white p-3.5 rounded-xl shadow text-left">
            <div className="flex items-center justify-between"><i className="fas fa-chart-line text-xl"></i><i className="fas fa-arrow-right opacity-60 text-xs"></i></div>
            <h4 className="font-bold text-sm mt-1.5">學習追蹤儀表板</h4>
            <p className="text-[11px] text-white/85 mt-0.5">總覽・任務・學生・矩陣表</p></button>
          <button onClick={onOpenStudents} className="bg-gradient-to-br from-emerald-500 to-teal-500 text-white p-3.5 rounded-xl shadow text-left">
            <div className="flex items-center justify-between"><i className="fas fa-users text-xl"></i><i className="fas fa-arrow-right opacity-60 text-xs"></i></div>
            <h4 className="font-bold text-sm mt-1.5">逐個學生追蹤</h4>
            <p className="text-[11px] text-white/85 mt-0.5">每人完成度・觀看時間・異常</p></button>
          <button onClick={onOpenAdmin} className="bg-gradient-to-br from-indigo-500 to-blue-500 text-white p-3.5 rounded-xl shadow text-left">
            <div className="flex items-center justify-between"><i className="fas fa-bullhorn text-xl"></i><i className="fas fa-arrow-right opacity-60 text-xs"></i></div>
            <h4 className="font-bold text-sm mt-1.5">發佈／編輯任務</h4>
            <p className="text-[11px] text-white/85 mt-0.5">建立課題、題目與班級</p></button>
        </div>
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3.5">
          <div className="flex items-center justify-between mb-2">
            <div><h4 className="font-bold text-sm text-gray-800 dark:text-gray-100">預覽學生介面（唯讀）</h4>
              <p className="text-[11px] text-gray-400 mt-0.5">以學生身份查看，不會寫入其進度</p></div>
            <i className="fas fa-user-graduate text-indigo-500 text-xl"></i></div>
          <select value={previewStudent||''} onChange={e=>setPreviewStudent(e.target.value||null)}
            className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm">
            <option value="">選擇學生...</option>
            {analytics.roster.map(s=><option key={s.name} value={s.name}>{s.form||'??'} - {shortenName(s.name)}</option>)}
          </select>
          {previewStudent&&<button onClick={()=>setPreviewStudent(null)}
            className="mt-2 w-full py-2 rounded-lg bg-red-50 text-red-500 text-xs font-bold">結束預覽模式</button>}
        </div>
      </div>
      <div className="text-center text-[10px] text-gray-300 dark:text-gray-600 py-2 border-t border-gray-100 dark:border-gray-700">v{APP_VERSION}</div>
    </div></div>);
  }

  /* ---- 學生首頁 ---- */
  const overallPct=totalAssigned?Math.round(completedCount/totalAssigned*100):0;
  return (<div className="w-full max-w-lg landscape:max-w-3xl">
    {previewStudent&&(
      <div className="mb-3 flex items-center justify-between bg-amber-500 text-white px-4 py-2.5 rounded-2xl shadow-lg">
        <div className="flex items-center gap-2 text-sm font-bold"><i className="fas fa-user-graduate"></i>
          <span>預覽中（唯讀）：{shortenName(previewStudent)}</span></div>
        <button onClick={()=>setPreviewStudent(null)} className="flex items-center gap-1.5 bg-white/20 text-xs font-bold px-3 py-1.5 rounded-lg">
          <i className="fas fa-arrow-left text-[10px]"></i>返回教師視角</button></div>)}
    <div className="glass-panel rounded-3xl shadow-xl overflow-hidden flex flex-col" style={{maxHeight:'94vh'}}>
      <div className="hero-gradient p-5 sm:p-6 text-white relative flex-shrink-0">
        <div className="flex items-start justify-between mb-3 relative">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center font-bold text-lg">{getInitials(userName)}</div>
            <div className="min-w-0"><p className="text-xs text-white/80">{greeting.text}{greeting.emoji}</p>
              <h2 className="font-bold text-base sm:text-lg truncate">{shortenName(userName)}</h2>
              {userForm&&<p className="text-[10px] text-white/70 mt-0.5"><i className="fas fa-school mr-1"></i>{userForm}班</p>}</div></div>
          <button onClick={()=>{setUserName('');localStorage.removeItem(CONFIG.STORAGE.username);}}
            className="text-xs text-white/80 flex items-center gap-1"><i className="fas fa-sign-out-alt"></i>登出</button></div>
        {totalAssigned>0&&(
          <div className="bg-white/15 backdrop-blur rounded-2xl p-3 relative">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs text-white/85 font-medium">派發任務完成度</span>
              <span className="text-sm font-bold">{completedCount} / {totalAssigned}</span></div>
            <div className="h-2 bg-black/20 rounded-full overflow-hidden">
              <div className="h-full bg-white rounded-full relative" style={{width:`${overallPct}%`}}>
                <div className="absolute inset-0 progress-shine rounded-full"/></div></div>
            <div className="flex items-center justify-between mt-1.5 text-[10px] text-white/80">
              <span><i className="fas fa-fire mr-0.5"></i>{inProgressCount} 進行中</span>
              <span><i className="fas fa-hourglass mr-0.5"></i>{pendingCount} 待辦</span>
              <span><i className="fas fa-stopwatch mr-0.5"></i>累計 {myMinutes} 分鐘</span></div></div>)}
      </div>
      <div className="flex border-b border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 flex-shrink-0">
        {[{id:'home',label:'首頁',icon:'fa-house',badge:null},
          {id:'library',label:'影片庫',icon:'fa-film',badge:visible.length},
          {id:'stats',label:'我的進度',icon:'fa-chart-line',badge:null}].map(t=>(
          <button key={t.id} onClick={()=>setActiveTab(t.id)}
            className={`flex-1 py-3 text-sm font-bold relative flex items-center justify-center gap-1.5 ${activeTab===t.id?'text-indigo-600 dark:text-indigo-400':'text-gray-400 dark:text-gray-500'}`}>
            <i className={`fas ${t.icon} text-xs`}></i><span>{t.label}</span>
            {t.badge?<span className="text-[9px] bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 px-1.5 rounded-full font-bold">{t.badge}</span>:null}
            {activeTab===t.id&&<div className="absolute bottom-0 left-1/4 right-1/4 h-0.5 bg-indigo-500 rounded-t"></div>}</button>))}
      </div>
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-5">
        {lessonsError&&<div className="mb-3 p-2.5 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-xl flex items-center gap-2">
          <i className="fas fa-wifi text-amber-500"></i><p className="text-xs text-amber-700 dark:text-amber-300 flex-1">{lessonsError}</p>
          <button onClick={refetchLessons} className="text-xs text-amber-600 font-bold"><i className="fas fa-rotate-right"></i></button></div>}
        {(lessonsSyncing||progressSyncing)&&<div className="mb-3 p-2 bg-indigo-50 dark:bg-indigo-900/20 rounded-xl flex items-center gap-2 text-xs text-indigo-400">
          <i className="fas fa-spinner fa-spin text-[10px]"></i><span>後台同步中…</span></div>}

        {activeTab==='home'&&(<div className="space-y-5">
          {lessonsLoading?<LessonSkeletonList/>:(<div>
            <h3 className="font-bold text-gray-700 dark:text-gray-200 mb-3">🚨 即將到期</h3>
            <PendingTasksSection lessons={lessons} userForm={userForm} getProgress={getProgress} onOpenLesson={onOpenLesson}/>
          </div>)}
          {!lessonsLoading&&totalAssigned>0&&(<div>
            <h3 className="font-bold text-gray-700 dark:text-gray-200 mb-3 flex items-center gap-2">
              <span className="w-1 h-5 bg-gradient-to-b from-indigo-500 to-purple-500 rounded-full"></span>學習概況</h3>
            <div className="grid grid-cols-4 gap-2">
              <MiniStatCard icon="fa-check-circle" label="已完成" value={completedCount} color="green"/>
              <MiniStatCard icon="fa-play-circle" label="進行中" value={inProgressCount} color="blue"/>
              <MiniStatCard icon="fa-percentage" label="完成率" value={`${overallPct}%`} color="indigo"/>
              <MiniStatCard icon="fa-stopwatch" label="總時數" value={`${myMinutes}m`} color="amber"/></div></div>)}
          {!lessonsLoading&&completedCount>0&&(<div>
            <h3 className="font-bold text-gray-700 dark:text-gray-200 mb-3">✅ 已完成任務 ({completedCount})</h3>
            <div className="space-y-2">
              {assignedVisible.filter(l=>!!getProgress(l.id)?.completedAt).map(l=>{
                const p=getProgress(l.id);
                return (<button key={l.id} onClick={()=>onOpenLesson(l)}
                  className="w-full text-left rounded-xl border border-green-100 dark:border-green-800/50 bg-green-50/50 dark:bg-green-900/10 px-3 py-2.5 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-green-100 dark:bg-green-900/40 flex items-center justify-center">
                    <i className="fas fa-check text-green-600 dark:text-green-400 text-xs"></i></div>
                  <div className="flex-1 min-w-0"><p className="font-bold text-gray-700 dark:text-gray-200 text-sm truncate">{l.title}</p>
                    <p className="text-[10px] text-green-600 dark:text-green-400 mt-0.5">
                      完成於 {fmtDT(p.completedAt)}{p.score!=null?` · 得分 ${p.score}%`:''}</p></div>
                  <i className="fas fa-chevron-right text-gray-300 text-xs"></i></button>);})}
            </div></div>)}
          {!lessonsLoading&&(<div>
            <h3 className="font-bold text-gray-700 dark:text-gray-200 mb-3 flex items-center gap-2">
              <span className="w-1 h-5 bg-gradient-to-b from-purple-400 to-indigo-500 rounded-full"></span>影片庫</h3>
            <VideoLibraryEntryCard totalCount={visible.length} watchedCount={watchedCount}
              completedCount={completedCount} freeCount={freeCount}
              onClick={()=>{setActiveTab('library');setFilter('all');}}/></div>)}
        </div>)}

        {activeTab==='library'&&(<div>
          <div className="mb-3 space-y-2 sticky bg-white/95 dark:bg-gray-800/95 backdrop-blur z-[5] -mx-4 sm:-mx-5 px-4 sm:px-5 py-2" style={{top:'-16px'}}>
            <div className="relative"><i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-300 text-xs"></i>
              <input type="text" placeholder="搜尋課題或主題..." value={search} onChange={e=>setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm"/></div>
            <div className="flex gap-1.5 overflow-x-auto scrollbar-hide -mx-1 px-1">
              {[{id:'all',label:'全部',icon:'fa-list',count:visible.length},
                {id:'pending',label:'待辦',icon:'fa-hourglass-half',count:pendingCount},
                {id:'completed',label:'已完成',icon:'fa-check-circle',count:completedCount},
                {id:'free',label:'自由觀看',icon:'fa-eye',count:freeCount}].map(f=>(
                <button key={f.id} onClick={()=>setFilter(f.id)}
                  className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full font-bold flex-shrink-0 ${filter===f.id?'bg-indigo-600 text-white shadow':'bg-gray-100 dark:bg-gray-700 text-gray-500'}`}>
                  <i className={`fas ${f.icon} text-[10px]`}></i>{f.label}
                  <span className={`text-[9px] px-1 rounded ${filter===f.id?'bg-white/20':'bg-white dark:bg-gray-600'}`}>{f.count}</span></button>))}
            </div></div>
          {lessonsLoading?<LessonSkeletonList/>:filtered.length===0?
            <EmptyState icon="🔍" title="沒有符合的課題" subtitle="試試其他關鍵字或篩選條件"/>:(
            <div className="space-y-3">{sortedTopics.map(([topic,tl])=>{
              const done=tl.filter(l=>!!getProgress(l.id)?.completedAt).length;
              const open=openTopics[topic];
              return (<div key={topic} className="border border-gray-100 dark:border-gray-700 rounded-2xl bg-white dark:bg-gray-800 overflow-hidden card-elevation">
                <button onClick={()=>setOpenTopics(p=>({...p,[topic]:!p[topic]}))} className="w-full flex justify-between items-center p-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-100 to-purple-100 dark:from-indigo-900/40 dark:to-purple-900/40 flex items-center justify-center">
                      <i className="fas fa-folder text-indigo-600 dark:text-indigo-400 text-sm"></i></div>
                    <div className="min-w-0 text-left"><p className="font-bold text-gray-800 dark:text-gray-100 text-sm truncate">{topic}</p>
                      <p className="text-[10px] text-gray-400">{tl.length} 部影片 · {done>0?`${done} 已完成`:'尚未開始'}</p></div></div>
                  <div className="flex items-center gap-2">
                    <div className="w-12 h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-green-400 to-emerald-500" style={{width:`${(done/tl.length)*100}%`}}/></div>
                    <i className={`fas fa-chevron-down text-gray-400 transition-transform ${open?'rotate-180':''}`}></i></div></button>
                {open&&<div className="p-3 border-t border-gray-50 dark:border-gray-700/50 space-y-2.5 bg-gray-50/50 dark:bg-gray-900/20">
                  {tl.map(l=><LessonCard key={l.id} lesson={l} progress={getProgress(l.id)} onClick={()=>onOpenLesson(l)}/>)}</div>}
              </div>);})}
            </div>)}
        </div>)}

        {activeTab==='stats'&&<StudentStatsView lessons={assignedVisible} getProgress={getProgress}/>}
      </div>
      <div className="text-center text-[10px] text-gray-300 dark:text-gray-600 py-2 border-t border-gray-100 dark:border-gray-700">v{APP_VERSION}</div>
    </div></div>);
}

function StudentStatsView({lessons,getProgress}){
  const stats=useMemo(()=>lessons.map(l=>{
    const p=getProgress(l.id);
    return {lesson:l,p,watchPct:p?.watchPct||0,answered:p?.answers?Object.keys(p.answers).length:0,
      totalQ:l.questions?.length||0,completedAt:p?.completedAt||null};
  }),[lessons,getProgress]);
  if(!stats.length)return <EmptyState icon="📚" title="尚無派發任務" subtitle="老師派發任務後，這裡會顯示你的追蹤數據"/>;
  const completed=stats.filter(s=>s.completedAt).length;
  const inProg=stats.filter(s=>!s.completedAt&&s.watchPct>0).length;
  const avgWatch=Math.round(avgOf(stats.map(s=>s.watchPct)));
  const minutes=Math.round(sumOf(stats.map(s=>s.p?.totalWatchSec||0))/60);
  const scores=stats.map(s=>s.p?.score).filter(v=>v!=null);
  return (<div className="space-y-4">
    <div className="grid grid-cols-2 gap-2">
      <div className="bg-gradient-to-br from-green-500 to-emerald-500 text-white p-4 rounded-2xl">
        <div className="text-3xl mb-1">✅</div><div className="text-2xl font-extrabold">{completed}/{stats.length}</div>
        <div className="text-xs text-white/85">已完成任務</div></div>
      <div className="bg-gradient-to-br from-indigo-500 to-purple-500 text-white p-4 rounded-2xl">
        <div className="text-3xl mb-1">📊</div><div className="text-2xl font-extrabold">{avgWatch}%</div>
        <div className="text-xs text-white/85">平均觀看率</div></div></div>
    <div className="grid grid-cols-3 gap-2">
      <MiniStatCard icon="fa-play-circle" label="進行中" value={inProg} color="blue"/>
      <MiniStatCard icon="fa-stopwatch" label="累計時間" value={`${minutes}m`} color="amber"/>
      <MiniStatCard icon="fa-star" label="平均得分" value={scores.length?`${Math.round(avgOf(scores))}%`:'—'} color="green"/></div>
    <div><h3 className="font-bold text-gray-700 dark:text-gray-200 mb-2 text-sm"><i className="fas fa-list-check text-indigo-500 mr-2"></i>逐項進度</h3>
      <div className="space-y-2">{stats.map(s=>(
        <div key={s.lesson.id} className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl p-3">
          <div className="flex items-center gap-3">
            <ProgressRing pct={s.watchPct} size={40} strokeWidth={4}/>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-gray-700 dark:text-gray-200 truncate">{s.lesson.title}</p>
              <div className="flex items-center gap-2 text-[10px] text-gray-400 mt-0.5 flex-wrap">
                <span>觀看 {fmtPct(s.watchPct)}</span>
                {s.totalQ>0&&<span>· 題目 {s.answered}/{s.totalQ}</span>}
                {s.p?.totalWatchSec>0&&<span>· 播放 {fmtMin(s.p.totalWatchSec)}</span>}
                {s.p?.lastViewAt&&<span>· {fmtRel(s.p.lastViewAt)}</span>}</div></div>
            <StatusBadge status={computeStatus(s.lesson,s.p)} compact/></div>
          {s.p?.segments&&s.p?.durationSec>0&&<div className="mt-2"><CoverageBar segments={s.p.segments} duration={s.p.durationSec} height={6}/></div>}
        </div>))}
      </div></div>
  </div>);
}

/* ===================== 播放器（追蹤核心） ===================== */
function LessonPlayerScreen({lesson,userName,initialProgress,onSaveProgress,onBack,isAssignment,previewMode}){
  const toast=useToast();
  const P=initialProgress||{};
  const [watchPct,setWatchPct]=useState(P.watchPct||0);
  const [duration,setDuration]=useState(P.durationSec||0);
  const [answers,setAnswers]=useState(P.answers||{});
  const [completedAt,setCompletedAt]=useState(P.completedAt||'');
  const [videoReady,setVideoReady]=useState(false);
  const [isPlaying,setIsPlaying]=useState(false);
  const [submitLoading,setSubmitLoading]=useState(false);
  const [resumeAt,setResumeAt]=useState(0);
  const [saveState,setSaveState]=useState('idle');
  const saveAttemptRef=useRef(0);

  const playerRef=useRef(null),containerRef=useRef(null),tickRef=useRef(null),autoSaveRef=useRef(null);
  const answersRef=useRef(answers),completedRef=useRef(completedAt),pctRef=useRef(P.watchPct||0),ignoreSeek=useRef(false);
  useEffect(()=>{answersRef.current=answers;},[answers]);
  useEffect(()=>{completedRef.current=completedAt;},[completedAt]);

  const statsRef=useRef(null);
  if(!statsRef.current){
    const watched=new Set();
    parseRanges(P.segments).forEach(([a,b])=>{for(let s=a;s<=b;s++)watched.add(s);});
    statsRef.current={
      watched,heat:Array.isArray(P.heat)&&P.heat.length?P.heat.slice(0,HEAT_BUCKETS):new Array(HEAT_BUCKETS).fill(0),
      totalWatchSec:P.totalWatchSec||0,sessions:P.sessions||0,seekCount:P.seekCount||0,
      maxRate:P.maxRate||1,focusLoss:P.focusLoss||0,lastPosition:P.lastPosition||0,
      duration:P.durationSec||0,basePct:P.watchPct||0,startedAt:P.startedAt||'',tickPos:null,dirty:false};
  }
  const hasVideo=lesson.videoId&&!['PLACEHOLDER_VIDEO_ID','YOUTUBE_VIDEO_ID_HERE'].includes(lesson.videoId)&&String(lesson.videoId).trim()!=='';
  const totalQ=lesson.questions?.length||0;
  const answered=Object.keys(answers).filter(k=>answers[k]!==''&&answers[k]!=null).length;
  const questionsUnlocked=!isAssignment||watchPct>=CONFIG.VIDEO_UNLOCK_THRESHOLD;
  const allAnswered=totalQ===0?watchPct>=CONFIG.VIDEO_COMPLETE_THRESHOLD:answered>=totalQ;

  const currentPct=useCallback(()=>{
    const st=statsRef.current;
    const p=st.duration>0?Math.min(100,(st.watched.size/st.duration)*100):0;
    return Math.max(p,st.basePct||0);
  },[]);

  const persist=useCallback((opts={})=>{
    if(!isAssignment)return;
    const st=statsRef.current;
    const correct=countCorrect(lesson,answersRef.current);
    const rec={
      watchPct:Math.round(currentPct()*10)/10,
      watchedSec:st.watched.size,durationSec:st.duration,totalWatchSec:Math.round(st.totalWatchSec),
      sessions:st.sessions,seekCount:st.seekCount,maxRate:Math.round(st.maxRate*100)/100,
      focusLoss:st.focusLoss,lastPosition:st.lastPosition,
      segments:rangesToStr(secsToRanges(st.watched)),heat:st.heat,
      answers:answersRef.current,correct,totalQ,
      score:totalQ>0?Math.round(correct/totalQ*100):null,
      startedAt:st.startedAt||new Date().toISOString(),
      lastViewAt:new Date().toISOString(),completedAt:completedRef.current||''};
    if(!st.startedAt)st.startedAt=rec.startedAt;
    rec.status=computeStatus(lesson,rec);
    st.dirty=false;
    const attempt=++saveAttemptRef.current;
    const upload=onSaveProgress(lesson.id,rec,{isAssignment:true,immediate:!!opts.immediate});
    if(!upload){setSaveState('idle');return;}
    setSaveState('saving');
    return upload.then(saved=>{
      if(saveAttemptRef.current===attempt)setSaveState(saved?'saved':'pending');
      return saved;
    });
  },[isAssignment,lesson,totalQ,onSaveProgress,currentPct]);

  const mark=useCallback(s=>{
    const st=statsRef.current;if(s<0)return;
    if(st.watched.has(s)){
      if(st.duration>0){const b=Math.min(HEAT_BUCKETS-1,Math.floor((s/st.duration)*HEAT_BUCKETS));st.heat[b]=(st.heat[b]||0)+1;}
    }else st.watched.add(s);
  },[]);

  const tick=useCallback(()=>{
    const pl=playerRef.current;if(!pl||!pl.getCurrentTime)return;
    const st=statsRef.current;
    const cur=Math.floor(pl.getCurrentTime()||0);
    const dur=Math.floor(pl.getDuration()||0);
    if(dur>0&&dur!==st.duration){st.duration=dur;setDuration(dur);}
    const rate=pl.getPlaybackRate?pl.getPlaybackRate():1;
    if(rate>st.maxRate)st.maxRate=rate;
    const prev=st.tickPos;
    if(prev===null||prev===undefined){mark(cur);st.totalWatchSec+=1;}
    else{
      const gap=cur-prev;
      if(gap>0&&gap<=CONFIG.GAP_FILL_MAX){for(let s=prev;s<=cur;s++)mark(s);st.totalWatchSec+=1;}
      else if(gap===0){mark(cur);st.totalWatchSec+=1;}
      else{
        if(ignoreSeek.current)ignoreSeek.current=false;else st.seekCount+=1;
        mark(cur);st.totalWatchSec+=1;}
    }
    st.tickPos=cur;st.lastPosition=cur;st.dirty=true;
    const eff=currentPct();
    if(eff>pctRef.current+0.05){pctRef.current=eff;setWatchPct(eff);}
  },[mark,currentPct]);

  const startTick=useCallback(()=>{
    if(tickRef.current)clearInterval(tickRef.current);
    tickRef.current=setInterval(tick,CONFIG.TICK_MS);
  },[tick]);
  const stopTick=useCallback(()=>{
    if(tickRef.current){clearInterval(tickRef.current);tickRef.current=null;}
    statsRef.current.tickPos=null;
  },[]);

  /* 播放器初始化 */
  useEffect(()=>{
    if(!hasVideo)return;
    let mounted=true;
    loadYouTubeAPI().then(YT=>{
      if(!mounted)return;
      playerRef.current=new YT.Player(containerRef.current,{
        videoId:lesson.videoId,
        playerVars:{rel:0,modestbranding:1,cc_load_policy:0,hl:'zh-TW',playsinline:1},
        events:{
          onReady:()=>{
            if(!mounted)return;
            setVideoReady(true);
            const dur=Math.floor(playerRef.current?.getDuration?.()||0);
            if(dur>0){statsRef.current.duration=dur;setDuration(dur);
              pctRef.current=currentPct();setWatchPct(pctRef.current);}
            const lp=statsRef.current.lastPosition||0;
            if(lp>15&&(!dur||lp<dur-10)){
              ignoreSeek.current=true;
              try{playerRef.current.seekTo(lp,true);}catch{}
              setResumeAt(lp);
            }
          },
          onStateChange:e=>{
            if(!mounted)return;
            if(e.data===1){setIsPlaying(true);statsRef.current.sessions+=1;startTick();}
            else{
              setIsPlaying(false);stopTick();
              if(e.data===2||e.data===0)persist({immediate:e.data===0});
            }
          }
        }
      });
    });
    return ()=>{
      mounted=false;stopTick();
      if(isAssignment){persist({immediate:true});SaveQueue.flush();}
      if(playerRef.current?.destroy){try{playerRef.current.destroy();}catch{}}
    };
  },[lesson.videoId]);

  /* 定期自動儲存 */
  useEffect(()=>{
    if(!isAssignment)return;
    autoSaveRef.current=setInterval(()=>{if(statsRef.current.dirty)persist();},CONFIG.SAVE_THROTTLE_MS);
    return ()=>{if(autoSaveRef.current)clearInterval(autoSaveRef.current);};
  },[isAssignment,persist]);

  /* 答題變化 → 立即儲存 */
  useEffect(()=>{if(isAssignment&&Object.keys(answers).length)persist();},[answers]);

  /* 離開畫面 → 暫停 + 記錄 */
  useEffect(()=>{
    const onVis=()=>{
      if(document.hidden&&playerRef.current?.getPlayerState){
        if(playerRef.current.getPlayerState()===1){
          playerRef.current.pauseVideo();
          statsRef.current.focusLoss+=1;
          if(isAssignment){persist({immediate:true});toast('影片已暫停！請保持在此畫面上課 👀','warning',4000);}
        }
      }
    };
    document.addEventListener('visibilitychange',onVis);
    return ()=>document.removeEventListener('visibilitychange',onVis);
  },[isAssignment,persist,toast]);

  /* 無題目影片：達門檻自動完成 */
  useEffect(()=>{
    if(!isAssignment||completedAt||totalQ>0)return;
    if(watchPct>=CONFIG.VIDEO_COMPLETE_THRESHOLD){
      const now=new Date().toISOString();
      completedRef.current=now;setCompletedAt(now);
      persist({immediate:true});
      toast('🎉 已看完影片，任務自動標記完成！','success',4000);
    }
  },[watchPct,isAssignment,completedAt,totalQ]);

  async function handleSubmit(){
    if(!isAssignment)return;
    if(!questionsUnlocked)return toast(`請先觀看影片至 ${CONFIG.VIDEO_UNLOCK_THRESHOLD}%`,'warning');
    if(!allAnswered)return toast('請先回答所有題目','warning');
    setSubmitLoading(true);
    const now=new Date().toISOString();
    completedRef.current=now;setCompletedAt(now);
    try{
      const saved=await persist({immediate:true});
      toast(saved?'課題完成，進度已同步':'課題已完成，進度等待同步',saved?'success':'warning',4000);
    }finally{
      setSubmitLoading(false);
    }
  }

  const remain=Math.max(0,CONFIG.VIDEO_UNLOCK_THRESHOLD-Math.round(watchPct));
  const st=statsRef.current;

  return (<div className="w-full max-w-2xl landscape:max-w-5xl"><div className="glass-panel rounded-3xl shadow-xl overflow-hidden">
    <div className="flex items-center gap-3 p-4 border-b border-gray-100 dark:border-gray-700 bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-900/30 dark:to-purple-900/30">
      <button onClick={()=>{if(isAssignment){persist({immediate:true});SaveQueue.flush();}onBack();}}
        className="w-9 h-9 rounded-full bg-white dark:bg-gray-700 shadow flex items-center justify-center text-gray-600 dark:text-gray-300 flex-shrink-0">
        <i className="fas fa-arrow-left"></i></button>
      <div className="flex-1 min-w-0">
        <span className="text-xs text-indigo-500 dark:text-indigo-400 font-bold">{lesson.topic}</span>
        <h2 className="font-bold text-gray-800 dark:text-gray-100 truncate text-sm md:text-base">{lesson.title}</h2></div>
      {completedAt&&isAssignment&&<span className="flex-shrink-0 text-xs bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300 px-2 py-1 rounded-full font-bold">
        <i className="fas fa-check-circle mr-1"></i>已完成</span>}
      {!isAssignment&&<span className="flex-shrink-0 text-xs bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 px-2 py-1 rounded-full font-bold">
        <i className="fas fa-eye mr-1"></i>{previewMode?'預覽':'自由觀看'}</span>}
    </div>

    <div className="overflow-y-auto custom-scrollbar max-h-[calc(92vh-64px)] p-4 md:p-6">
      {!isAssignment&&(
        <div className="mb-3 p-3 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/20 border border-amber-200 dark:border-amber-800 rounded-xl flex items-start gap-2.5">
          <i className="fas fa-info-circle text-amber-500 mt-0.5"></i>
          <div className="flex-1 text-xs">
            <p className="font-bold text-amber-700 dark:text-amber-300">{previewMode?'教師預覽模式':'自由觀看模式'}</p>
            <p className="text-amber-600 dark:text-amber-400 mt-0.5">
              {previewMode?'不會寫入該學生的任何進度資料。':'此影片並非派發任務，觀看進度與答題不會被記錄。'}</p></div></div>)}

      {resumeAt>0&&(
        <div className="mb-3 p-2.5 bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 rounded-xl flex items-center gap-2 text-xs">
          <i className="fas fa-bookmark text-indigo-500"></i>
          <span className="flex-1 text-indigo-700 dark:text-indigo-300">已跳至上次觀看位置 <b>{fmtDur(resumeAt)}</b></span>
          <button onClick={()=>{ignoreSeek.current=true;try{playerRef.current.seekTo(0,true);}catch{}setResumeAt(0);}}
            className="font-bold text-indigo-500">從頭開始</button></div>)}

      <div className="mb-4">
        <div className="relative rounded-2xl overflow-hidden shadow-lg bg-black aspect-video">
          {hasVideo?<div ref={containerRef} className="w-full h-full"/>:(
            <div className="video-placeholder absolute inset-0 flex items-center justify-center">
              <div className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-lg text-center border-2 border-dashed border-gray-300 dark:border-gray-600">
                <i className="fab fa-youtube text-5xl text-red-500 mb-3"></i>
                <p className="font-bold text-gray-700 dark:text-gray-200 text-sm">影片尚未設定</p></div></div>)}
        </div>

        {isAssignment&&(
          <div className="mt-3 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl p-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-gray-600 dark:text-gray-300"><i className="fas fa-eye text-indigo-500 mr-1.5"></i>影片觀看進度</span>
              <span className={`text-sm font-extrabold ${watchPctColor(watchPct)}`}>{fmtPct(watchPct)}</span></div>
            <div className="h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
              <div className={`h-full rounded-full bg-gradient-to-r ${watchPctGradient(watchPct)}`} style={{width:fmtPct(watchPct)}}/></div>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] text-gray-400">
              <span><i className="fas fa-stopwatch mr-1"></i>播放 {fmtMin(st.totalWatchSec)}</span>
              <span><i className="fas fa-film mr-1"></i>片長 {duration?fmtDur(duration):'—'}</span>
              <span><i className="fas fa-repeat mr-1"></i>{st.sessions} 次播放</span>
              <span className={saveState==='saved'?'text-green-500':''}>
                <i className={`fas ${saveState==='saving'?'fa-spinner fa-spin':'fa-cloud'} mr-1`}></i>
                {saveState==='saving'?'儲存中':saveState==='saved'?'已同步':saveState==='pending'?'等待同步':'自動儲存'}</span></div>
            {!questionsUnlocked&&<div className="mt-2 text-xs text-amber-600 dark:text-amber-400">
              <i className="fas fa-lock mr-1.5"></i>觀看至 <strong>{CONFIG.VIDEO_UNLOCK_THRESHOLD}%</strong> 解鎖題目（差 {remain}%）</div>}
            {questionsUnlocked&&!completedAt&&totalQ>0&&<div className="mt-2 text-xs text-green-600 dark:text-green-400">
              <i className="fas fa-unlock mr-1.5"></i>已解鎖題目！請完成下方問題</div>}
          </div>)}
      </div>

      {isAssignment&&(<div className="relative">
        {!questionsUnlocked&&(
          <div className="question-lock-overlay absolute inset-0 z-10 rounded-2xl bg-white/70 dark:bg-gray-900/70 flex flex-col items-center justify-center gap-3">
            <i className="fas fa-lock text-4xl text-gray-400"></i>
            <p className="text-sm font-bold text-gray-500 dark:text-gray-400">觀看影片達 {CONFIG.VIDEO_UNLOCK_THRESHOLD}% 後解鎖題目</p></div>)}
        {totalQ===0?(
          <div className="py-8 text-center text-gray-400 border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-2xl">
            <i className="fas fa-video text-3xl mb-2 opacity-40"></i>
            <p className="text-sm font-bold">本課題無問答題目</p>
            <p className="text-xs mt-1">觀看達 {CONFIG.VIDEO_COMPLETE_THRESHOLD}% 會自動標記完成</p>
            {!completedAt&&allAnswered&&<button onClick={handleSubmit} disabled={submitLoading}
              className="mt-3 px-6 py-2 bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-xl font-bold text-sm">
              <i className="fas fa-paper-plane mr-1"></i>標記為已完成</button>}
          </div>
        ):(<div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-gray-700 dark:text-gray-200 text-sm"><i className="fas fa-clipboard-question text-indigo-500 mr-2"></i>課題問題</h3>
            <span className="text-xs bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 px-2 py-0.5 rounded-full font-bold">{answered} / {totalQ}</span></div>
          {lesson.questions.map((q,i)=>(
            <QuestionItem key={q.id} question={q} index={i} answer={answers[q.id]}
              onAnswer={v=>setAnswers(p=>({...p,[q.id]:v}))} disabled={!!completedAt}/>))}
          {!completedAt&&<button onClick={handleSubmit} disabled={!allAnswered||submitLoading}
            className={`w-full py-3 px-6 rounded-2xl font-bold shadow-lg flex items-center justify-center gap-2 mt-2 ${allAnswered?'bg-gradient-to-r from-green-500 to-emerald-500 text-white':'bg-gray-200 dark:bg-gray-700 text-gray-400 cursor-not-allowed'}`}>
            {submitLoading?<><i className="fas fa-spinner fa-spin"></i>儲存中...</>:allAnswered?<><i className="fas fa-paper-plane"></i>提交答案</>:<><i className="fas fa-pen"></i>請完成所有題目（{answered}/{totalQ}）</>}</button>}
          {completedAt&&<div className="p-4 bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-900/30 dark:to-emerald-900/30 border border-green-200 dark:border-green-700 rounded-2xl text-center">
            <i className="fas fa-trophy text-3xl text-yellow-500 mb-2"></i>
            <p className="font-bold text-green-700 dark:text-green-300">課題已完成！</p>
            <p className="text-xs text-green-600 dark:text-green-400 mt-1">完成時間：{fmtDT(completedAt)}
              {totalQ>0&&` · 得分 ${Math.round(countCorrect(lesson,answers)/totalQ*100)}%`}</p></div>}
        </div>)}
      </div>)}
    </div></div></div>);
}

function QuestionItem({question,index,answer,onAnswer,disabled}){
  return (<div className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl p-4 shadow-sm">
    <p className="text-sm font-bold text-gray-700 dark:text-gray-200 mb-3 flex items-start gap-2">
      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 text-white text-xs flex-shrink-0">{index+1}</span>
      <span>{question.text}</span></p>
    {question.type==='mcq'&&Array.isArray(question.options)&&(
      <div className="grid grid-cols-1 gap-2">{question.options.map((opt,oi)=>{
        const sel=answer===String(oi);
        const ok=disabled&&String(oi)===String(question.answer);
        const bad=disabled&&sel&&String(oi)!==String(question.answer);
        return (<button key={oi} onClick={()=>!disabled&&onAnswer(String(oi))}
          className={`text-left px-4 py-2.5 rounded-xl border-2 text-sm font-medium transition-all ${
            disabled?(ok?'border-green-400 bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300':
              bad?'border-red-400 bg-red-50 dark:bg-red-900/30 text-red-600':'border-gray-200 dark:border-gray-600 text-gray-500 opacity-60'):
            sel?'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 shadow':
              'border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200'}`}>
          <span className="font-bold mr-2">{['A','B','C','D','E'][oi]}.</span>{opt}
          {disabled&&ok&&<i className="fas fa-check ml-2 text-green-500"></i>}
          {disabled&&bad&&<i className="fas fa-times ml-2 text-red-500"></i>}</button>);})}
      </div>)}
    {question.type==='fill'&&(<div>
      <input type="text" value={answer||''} onChange={e=>!disabled&&onAnswer(e.target.value)} disabled={disabled}
        placeholder="請在此輸入答案..."
        className={`w-full px-4 py-2.5 border-2 rounded-xl text-sm ${disabled?'border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-600':'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200'}`}/>
      {disabled&&question.answer&&<div className="mt-1.5 text-xs text-green-600 dark:text-green-400">
        <i className="fas fa-check-circle mr-1"></i>參考答案：{question.answer}</div>}</div>)}
  </div>);
}

/* ===================== 教師：儀表板 ===================== */
function TeacherDashboardScreen({analytics,lessons,allProgress,onBack,onViewLessonReport,onViewStudent,onRefresh,loading,lastSync,initialTab}){
  const [tab,setTab]=useState(initialTab||'overview');
  const toast=useToast();
  const TABS=[
    {id:'overview',label:'總覽',icon:'fa-gauge-high'},
    {id:'lessons',label:'任務',icon:'fa-list-check'},
    {id:'students',label:'學生',icon:'fa-users'},
    {id:'matrix',label:'進度表',icon:'fa-table-cells'},
  ];
  function exportAll(){
    const headers=['班別','姓名','課題','標題','截止日','狀態','觀看%','已看秒','片長秒','總播放分鐘','播放次數','拖動次數','最高倍速','離開次數','答對','題數','得分%','開始時間','最後觀看','完成時間','逾期完成','異常'];
    const rows=[headers];
    analytics.lessonStats.forEach(s=>{
      s.rows.forEach(({student,p})=>{
        const flags=computeFlags(s.lesson,p).map(f=>f.label).join('/');
        rows.push([student.form||'',shortenName(student.name),s.lesson.topic,s.lesson.title,s.lesson.dueDate||'',
          {not_started:'未開始',watching:'觀看中',watched:'看完待答',answering:'作答中',completed:'已完成'}[computeStatus(s.lesson,p)],
          Math.round(p?.watchPct||0),p?.watchedSec||0,p?.durationSec||0,Math.round((p?.totalWatchSec||0)/60*10)/10,
          p?.sessions||0,p?.seekCount||0,p?.maxRate||1,p?.focusLoss||0,p?.correct||0,s.lesson.questions?.length||0,
          p?.score==null?'':p.score,p?.startedAt?fmtDT(p.startedAt):'',p?.lastViewAt?fmtDT(p.lastViewAt):'',
          p?.completedAt?fmtDT(p.completedAt):'',
          (p?.completedAt&&s.lesson.dueDate&&String(p.completedAt).slice(0,10)>s.lesson.dueDate)?'是':'',flags]);
      });
    });
    downloadCSV(`全班學習追蹤_${getHKDateString()}.csv`,rows);
    toast('已匯出全班追蹤 CSV','success');
  }
  return (<div className="w-full max-w-5xl"><div className="glass-panel rounded-3xl shadow-xl overflow-hidden flex flex-col" style={{maxHeight:'95vh'}}>
    <div className="hero-gradient p-5 text-white relative flex-shrink-0">
      <div className="flex items-center gap-3 mb-3 relative">
        <button onClick={onBack} className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center"><i className="fas fa-arrow-left"></i></button>
        <div className="flex-1 min-w-0">
          <h2 className="font-bold text-lg"><i className="fas fa-chart-line mr-2"></i>學習追蹤儀表板</h2>
          <p className="text-xs text-white/80">{analytics.roster.length} 位學生 · {analytics.assigned.length} 個派發任務 · 同步 {fmtRel(lastSync)}</p></div>
        <button onClick={exportAll} className="h-9 px-3 rounded-full bg-white/20 text-xs font-bold flex items-center gap-1.5"><i className="fas fa-file-csv"></i>總表</button>
        <button onClick={onRefresh} className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center"><i className={`fas fa-rotate-right ${loading?'fa-spin':''}`}></i></button>
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 relative">
        {[['整體完成率',`${analytics.totals.completionRate}%`],['平均觀看',`${analytics.totals.avgWatch}%`],
          ['完成人次',analytics.totals.completed],['已開始人次',analytics.totals.started],
          ['總觀看',`${analytics.totals.minutes}m`],['異常標記',analytics.totals.flagged]].map(([l,v])=>(
          <div key={l} className="bg-white/15 backdrop-blur rounded-xl p-2 text-center">
            <div className="text-[10px] text-white/80">{l}</div><div className="text-lg font-extrabold">{v}</div></div>))}
      </div>
    </div>
    <div className="flex bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700 flex-shrink-0">
      {TABS.map(t=>(
        <button key={t.id} onClick={()=>setTab(t.id)}
          className={`flex-1 py-2.5 text-sm font-bold flex items-center justify-center gap-1.5 relative ${tab===t.id?'text-indigo-600 dark:text-indigo-400':'text-gray-400'}`}>
          <i className={`fas ${t.icon} text-xs`}></i>{t.label}
          {tab===t.id&&<div className="absolute bottom-0 left-1/4 right-1/4 h-0.5 bg-indigo-500 rounded-t"></div>}</button>))}
    </div>
    <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-5">
      {analytics.assigned.length===0?
        <EmptyState icon="📭" title="尚未派發任何任務" subtitle="返回主頁點擊「發佈／編輯任務」開始建立。"/>:
        tab==='overview'?<OverviewTab analytics={analytics} onViewLessonReport={onViewLessonReport} onViewStudent={onViewStudent}/>:
        tab==='lessons'?<LessonsTab analytics={analytics} onViewLessonReport={onViewLessonReport}/>:
        tab==='students'?<StudentsTab analytics={analytics} onViewStudent={onViewStudent}/>:
        <MatrixTab analytics={analytics} onViewLessonReport={onViewLessonReport} onViewStudent={onViewStudent}/>}
    </div>
  </div></div>);
}

function OverviewTab({analytics,onViewLessonReport,onViewStudent}){
  const toast=useToast();
  const {formStats,followUp,recent,lessonStats,totals}=analytics;
  function copyFollowUp(){
    const byForm={};
    followUp.forEach(f=>{const k=f.student.form||'其他';(byForm[k]=byForm[k]||[]).push(shortenName(f.student.name)+`(${f.lesson.title})`);});
    const text=Object.entries(byForm).map(([k,v])=>`${k}：${v.join('、')}`).join('\n');
    copyText(text).then(()=>toast('已複製催交名單','success'));
  }
  return (<div className="space-y-5">
    <div>
      <h3 className="text-sm font-bold text-gray-600 dark:text-gray-300 mb-2"><i className="fas fa-school text-indigo-500 mr-2"></i>各班完成率</h3>
      <div className="space-y-2">{formStats.length===0?<p className="text-xs text-gray-400">尚無班別資料</p>:formStats.map(f=>(
        <div key={f.form} className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl p-3">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-bold text-gray-700 dark:text-gray-200">{f.form} 班 <span className="text-gray-400 font-normal">({f.count} 人)</span></span>
            <span className="flex items-center gap-3">
              <span className="font-bold text-green-600">{f.completionRate}% 完成</span>
              <span className={watchPctColor(f.avgWatch)}>{f.avgWatch}% 觀看</span>
              {f.overdue>0&&<span className="text-red-500 font-bold">{f.overdue} 逾期</span>}</span></div>
          <div className="h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-green-400 to-emerald-500 rounded-full" style={{width:`${f.completionRate}%`}}/></div>
        </div>))}
      </div>
    </div>

    <div>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-bold text-gray-600 dark:text-gray-300"><i className="fas fa-bell text-red-500 mr-2"></i>需要跟進（{followUp.length}）</h3>
        {followUp.length>0&&<button onClick={copyFollowUp} className="text-[11px] font-bold text-indigo-500"><i className="fas fa-copy mr-1"></i>複製名單</button>}
      </div>
      {followUp.length===0?<div className="p-4 rounded-xl bg-green-50 dark:bg-green-900/20 text-center text-xs text-green-600 font-bold">🎉 沒有臨近截止的未完成任務</div>:
        <div className="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar pr-1">
          {followUp.slice(0,40).map((f,i)=>(
            <button key={i} onClick={()=>onViewStudent(f.student.name)}
              className={`w-full text-left rounded-lg border px-3 py-2 flex items-center gap-2 ${f.overdue?'border-red-200 dark:border-red-800/50 bg-red-50/60 dark:bg-red-900/10':'border-amber-200 dark:border-amber-800/50 bg-amber-50/60 dark:bg-amber-900/10'}`}>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white dark:bg-gray-700 text-gray-500 flex-shrink-0">{f.student.form||'??'}</span>
              <span className="text-xs font-bold text-gray-700 dark:text-gray-200 flex-shrink-0">{shortenName(f.student.name)}</span>
              <span className="text-[11px] text-gray-400 truncate flex-1">{f.lesson.title}</span>
              <span className={`text-[10px] font-bold flex-shrink-0 ${f.overdue?'text-red-500':'text-amber-600'}`}>
                {f.overdue?`逾期 ${Math.abs(f.days)} 天`:f.days===0?'今日截止':`${f.days} 天後`}</span>
              <span className={`text-[10px] font-bold w-9 text-right flex-shrink-0 ${watchPctColor(f.p?.watchPct||0)}`}>{fmtPct(f.p?.watchPct||0)}</span>
            </button>))}
        </div>}
    </div>

    <div>
      <h3 className="text-sm font-bold text-gray-600 dark:text-gray-300 mb-2"><i className="fas fa-triangle-exclamation text-amber-500 mr-2"></i>最需關注的任務</h3>
      <div className="space-y-2">
        {[...lessonStats].sort((a,b)=>a.completionRate-b.completionRate).slice(0,3).map(s=>(
          <button key={s.lesson.id} onClick={()=>onViewLessonReport(s.lesson)}
            className="w-full text-left bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl p-3 card-elevation">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0"><p className="text-sm font-bold text-gray-800 dark:text-gray-100 truncate">{s.lesson.title}</p>
                <p className="text-[10px] text-gray-400 mt-0.5">{s.lesson.targetForm} · 截止 {s.lesson.dueDate||'—'} · {s.notStarted.length} 人未開始</p></div>
              <div className="text-right flex-shrink-0"><div className="text-lg font-extrabold text-green-600">{s.completionRate}%</div>
                <div className="text-[9px] text-gray-400">完成率</div></div></div></button>))}
      </div>
    </div>

    <div>
      <h3 className="text-sm font-bold text-gray-600 dark:text-gray-300 mb-2"><i className="fas fa-clock-rotate-left text-blue-500 mr-2"></i>最近活動</h3>
      <div className="space-y-1 max-h-56 overflow-y-auto custom-scrollbar pr-1">
        {recent.length===0?<p className="text-xs text-gray-400">尚無活動紀錄</p>:recent.map((r,i)=>(
          <div key={i} className="flex items-center gap-2 text-[11px] px-2 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-gray-50 dark:border-gray-700/50">
            <span className="w-6 h-6 rounded-full bg-indigo-50 dark:bg-indigo-900/40 text-[9px] font-bold text-indigo-500 flex items-center justify-center flex-shrink-0">{getInitials(r.name)}</span>
            <span className="font-bold text-gray-700 dark:text-gray-200 flex-shrink-0">{shortenName(r.name)}</span>
            <span className="text-gray-400 truncate flex-1">{r.lesson.title}</span>
            <span className={`font-bold flex-shrink-0 ${watchPctColor(r.p.watchPct)}`}>{fmtPct(r.p.watchPct)}</span>
            {r.p.completedAt&&<i className="fas fa-check-circle text-green-500 flex-shrink-0"></i>}
            <span className="text-gray-300 flex-shrink-0 w-16 text-right">{fmtRel(r.time)}</span></div>))}
      </div>
    </div>
  </div>);
}

function LessonsTab({analytics,onViewLessonReport}){
  const [grade,setGrade]=useState('all');
  const stats=useMemo(()=>{
    if(grade==='all')return analytics.lessonStats;
    return analytics.lessonStats.filter(s=>{
      const tf=String(s.lesson.targetForm||'All').toUpperCase();
      if(tf==='ALL')return true;
      return tf[0]===grade;
    });
  },[analytics.lessonStats,grade]);
  return (<div className="space-y-3">
    <div className="flex bg-gray-100 dark:bg-gray-700 p-1 rounded-xl gap-1">
      {[['all','全部'],['4','中四'],['5','中五'],['6','中六']].map(([k,l])=>(
        <button key={k} onClick={()=>setGrade(k)}
          className={`flex-1 py-1.5 text-xs font-bold rounded-lg ${grade===k?'bg-white dark:bg-gray-600 text-indigo-600 dark:text-indigo-300 shadow-sm':'text-gray-500'}`}>{l}</button>))}
    </div>
    {stats.map(s=>(
      <button key={s.lesson.id} onClick={()=>onViewLessonReport(s.lesson)}
        className="w-full text-left bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl p-4 card-elevation">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap mb-1">
              <span className="text-[10px] bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 px-2 py-0.5 rounded-md font-bold">{s.lesson.topic}</span>
              <span className="text-[10px] bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded-md font-bold"><i className="fas fa-users mr-0.5"></i>{s.lesson.targetForm}</span>
              {s.lesson.dueDate&&<span className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${isOverdue(s.lesson.dueDate)?'bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-300':'bg-gray-100 text-gray-500 dark:bg-gray-700'}`}>截止 {s.lesson.dueDate}</span>}
              {s.flagged>0&&<span className="text-[10px] bg-orange-100 dark:bg-orange-900/40 text-orange-600 px-2 py-0.5 rounded-md font-bold">⚠ {s.flagged} 異常</span>}
            </div>
            <p className="font-bold text-gray-800 dark:text-gray-100 truncate">{s.lesson.title}</p>
            <div className="mt-2.5 grid grid-cols-2 gap-3">
              <div><div className="flex justify-between text-[10px] text-gray-400 mb-0.5"><span>完成率</span><span className="font-bold">{s.completionRate}%（{s.completed}/{s.expectedCount}）</span></div>
                <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-green-400 to-emerald-500 rounded-full" style={{width:`${s.completionRate}%`}}/></div></div>
              <div><div className="flex justify-between text-[10px] text-gray-400 mb-0.5"><span>平均觀看</span><span className={`font-bold ${watchPctColor(s.avgWatch)}`}>{fmtPct(s.avgWatch)}</span></div>
                <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full bg-gradient-to-r ${watchPctGradient(s.avgWatch)}`} style={{width:fmtPct(s.avgWatch)}}/></div></div>
            </div>
            <div className="mt-2 text-[11px] text-gray-400 flex items-center gap-3 flex-wrap">
              <span><i className="fas fa-users mr-0.5"></i>{s.started} 已開始</span>
              <span><i className="fas fa-check-circle mr-0.5 text-green-500"></i>{s.completed} 完成</span>
              {s.notStarted.length>0&&<span className="text-red-400"><i className="fas fa-eye-slash mr-0.5"></i>{s.notStarted.length} 未開始</span>}
              <span><i className="fas fa-stopwatch mr-0.5"></i>{Math.round(s.totalMin)} 分鐘</span>
              {s.avgScore!=null&&<span><i className="fas fa-star mr-0.5 text-amber-400"></i>平均 {s.avgScore}%</span>}
              <span className="text-gray-300">{s.lastActive?`活動 ${fmtRel(s.lastActive)}`:''}</span></div>
          </div>
          <i className="fas fa-chevron-right text-gray-300 mt-1"></i></div></button>))}
  </div>);
}

function StudentsTab({analytics,onViewStudent}){
  const [q,setQ]=useState('');
  const [form,setForm]=useState('all');
  const [sort,setSort]=useState('class');
  const list=useMemo(()=>{
    let l=analytics.studentStats;
    if(form!=='all')l=l.filter(s=>s.form===form);
    if(q.trim()){const k=q.toLowerCase();l=l.filter(s=>String(s.name).toLowerCase().includes(k));}
    const c={class:(a,b)=>sortStudentCmp(a,b),
      completion:(a,b)=>a.completionRate-b.completionRate,
      watch:(a,b)=>a.avgWatch-b.avgWatch,
      overdue:(a,b)=>b.overdue-a.overdue,
      time:(a,b)=>b.totalMin-a.totalMin,
      active:(a,b)=>String(b.lastActive).localeCompare(String(a.lastActive))};
    return [...l].sort(c[sort]||c.class);
  },[analytics.studentStats,q,form,sort]);
  return (<div className="space-y-3">
    <div className="flex flex-col sm:flex-row gap-2">
      <div className="relative flex-1"><i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-300 text-xs"></i>
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="搜尋學生姓名…"
          className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm"/></div>
      <select value={form} onChange={e=>setForm(e.target.value)}
        className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm">
        <option value="all">全部班別</option>{analytics.forms.map(f=><option key={f} value={f}>{f} 班</option>)}</select>
      <select value={sort} onChange={e=>setSort(e.target.value)}
        className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm">
        <option value="class">依班號</option><option value="completion">完成率低→高</option>
        <option value="watch">觀看率低→高</option><option value="overdue">逾期最多</option>
        <option value="time">觀看時間最長</option><option value="active">最近活躍</option></select>
    </div>
    {list.length===0?<EmptyState icon="🔍" title="沒有符合的學生"/>:
      <div className="space-y-2">{list.map(s=>(
        <button key={s.name} onClick={()=>onViewStudent(s.name)}
          className="w-full text-left bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl p-3 card-elevation">
          <div className="flex items-center gap-3">
            <ProgressRing pct={s.completionRate} size={44} strokeWidth={4}/>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-500">{s.form||'??'}{s.number?`-${s.number}`:''}</span>
                <p className="text-sm font-bold text-gray-800 dark:text-gray-100 truncate">{shortenName(s.name)}</p>
                {s.overdue>0&&<span className="text-[10px] bg-red-100 dark:bg-red-900/40 text-red-600 px-1.5 py-0.5 rounded font-bold">{s.overdue} 逾期</span>}
                {s.flags>0&&<span className="text-[10px] bg-orange-100 dark:bg-orange-900/40 text-orange-600 px-1.5 py-0.5 rounded font-bold">⚠ {s.flags}</span>}
              </div>
              <div className="flex items-center gap-2 mt-1">
                <div className="flex-1 h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full bg-gradient-to-r ${watchPctGradient(s.avgWatch)}`} style={{width:fmtPct(s.avgWatch)}}/></div>
                <span className="text-[10px] text-gray-400 flex-shrink-0">觀看 {fmtPct(s.avgWatch)}</span></div>
              <div className="flex items-center gap-3 text-[10px] text-gray-400 mt-1 flex-wrap">
                <span>完成 {s.completed}/{s.total}</span>
                <span>時數 {Math.round(s.totalMin)}m</span>
                {s.avgScore!=null&&<span>得分 {s.avgScore}%</span>}
                <span>活躍 {fmtRel(s.lastActive)}</span></div>
            </div>
            <i className="fas fa-chevron-right text-gray-300 text-xs"></i></div></button>))}
      </div>}
  </div>);
}

function MatrixTab({analytics,onViewLessonReport,onViewStudent}){
  const toast=useToast();
  const [form,setForm]=useState(analytics.forms[0]||'all');
  const students=useMemo(()=>form==='all'?analytics.studentStats:analytics.studentStats.filter(s=>s.form===form),[analytics.studentStats,form]);
  const lessons=useMemo(()=>{
    if(form==='all')return analytics.assigned;
    return analytics.assigned.filter(l=>matchesTargetForm(l.targetForm,form));
  },[analytics.assigned,form]);
  function cellOf(sName,lesson){
    const p=analytics.lessonStats.find(s=>s.lesson.id===lesson.id)?.progressMap?.[sName]||null;
    return p;
  }
  function exportMatrix(){
    const rows=[['班別','姓名',...lessons.map(l=>l.title),'完成數','平均觀看%']];
    students.forEach(s=>{
      const cells=lessons.map(l=>{
        const p=cellOf(s.name,l);
        if(!p)return '未開始';
        return p.completedAt?`完成(${Math.round(p.watchPct)}%)`:`${Math.round(p.watchPct)}%`;
      });
      rows.push([s.form||'',shortenName(s.name),...cells,s.completed,Math.round(s.avgWatch)]);
    });
    downloadCSV(`進度矩陣_${form}_${getHKDateString()}.csv`,rows);
    toast('已匯出進度矩陣','success');
  }
  return (<div className="space-y-3">
    <div className="flex items-center gap-2 flex-wrap">
      <select value={form} onChange={e=>setForm(e.target.value)}
        className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm">
        <option value="all">全部學生</option>{analytics.forms.map(f=><option key={f} value={f}>{f} 班</option>)}</select>
      <button onClick={exportMatrix} className="px-3 py-2 rounded-xl bg-green-50 dark:bg-green-900/20 text-green-600 text-xs font-bold border border-green-200 dark:border-green-800">
        <i className="fas fa-file-csv mr-1"></i>匯出矩陣</button>
      <div className="ml-auto flex items-center gap-2 text-[10px] text-gray-400">
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-green-500 inline-block"></span>完成</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-amber-400 inline-block"></span>觀看中</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-400 inline-block"></span>低於30%</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-gray-200 inline-block"></span>未開始</span></div>
    </div>
    {lessons.length===0||students.length===0?<EmptyState icon="📊" title="沒有可顯示的資料"/>:(
      <div className="overflow-auto custom-scrollbar border border-gray-100 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800" style={{maxHeight:'60vh'}}>
        <table className="matrix-table w-full text-xs">
          <thead><tr>
            <th className="matrix-sticky-l matrix-sticky-t matrix-corner px-2 py-2 text-left font-bold text-gray-500 min-w-[130px]">學生</th>
            {lessons.map(l=>(
              <th key={l.id} className="matrix-sticky-t px-1 py-2 font-bold text-gray-500" style={{minWidth:'54px'}}>
                <button onClick={()=>onViewLessonReport(l)} className="block w-full truncate text-[10px] hover:text-indigo-500" title={l.title}>
                  {l.title.slice(0,6)}</button>
                {l.dueDate&&<div className={`text-[8px] font-normal ${isOverdue(l.dueDate)?'text-red-400':'text-gray-300'}`}>{l.dueDate.slice(5)}</div>}</th>))}
            <th className="matrix-sticky-t px-2 py-2 font-bold text-gray-500">完成</th>
          </tr></thead>
          <tbody>{students.map(s=>(
            <tr key={s.name}>
              <td className="matrix-sticky-l px-2 py-1.5">
                <button onClick={()=>onViewStudent(s.name)} className="text-left w-full">
                  <span className="text-[9px] text-gray-400 mr-1">{s.form}{s.number?`-${s.number}`:''}</span>
                  <span className="font-bold text-gray-700 dark:text-gray-200 truncate">{shortenName(s.name)}</span></button></td>
              {lessons.map(l=>{
                const p=cellOf(s.name,l);
                const pct=p?.watchPct||0;
                const cls=p?.completedAt?'bg-green-500 text-white':
                  pct>=CONFIG.VIDEO_COMPLETE_THRESHOLD?'bg-cyan-500 text-white':
                  pct>=30?'bg-amber-400 text-white':pct>0?'bg-red-400 text-white':'bg-gray-100 dark:bg-gray-700 text-gray-400';
                const flags=computeFlags(l,p);
                return (<td key={l.id} className="px-0.5 py-1 text-center">
                  <div className={`relative mx-auto rounded-md ${cls} font-bold text-[9px] flex items-center justify-center`} style={{width:46,height:26}}
                    title={`${shortenName(s.name)} · ${l.title}\n觀看 ${fmtPct(pct)}${p?.totalWatchSec?` · 播放 ${fmtMin(p.totalWatchSec)}`:''}${p?.completedAt?`\n完成 ${fmtDT(p.completedAt)}`:''}${flags.length?`\n⚠ ${flags.map(f=>f.label).join('、')}`:''}`}>
                    {p?.completedAt?'✓':pct>0?Math.round(pct):'–'}
                    {flags.length>0&&<span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-orange-500 border border-white"></span>}
                  </div></td>);})}
              <td className="px-2 py-1 text-center font-bold text-gray-600 dark:text-gray-300">{s.completed}/{s.total}</td>
            </tr>))}
          </tbody></table></div>)}
  </div>);
}

/* ===================== 教師：學生詳情 ===================== */
function TeacherStudentDetailScreen({studentName,analytics,onBack,onViewLessonReport}){
  const toast=useToast();
  const s=analytics.studentStats.find(x=>x.name===studentName);
  if(!s)return (<div className="glass-panel p-8 rounded-2xl text-center max-w-sm">
    <p className="mb-4">找不到此學生資料</p>
    <button onClick={onBack} className="bg-gray-600 text-white px-6 py-2 rounded-lg">返回</button></div>);
  function exportOne(){
    const rows=[['課題','標題','截止日','狀態','觀看%','片長','總播放分鐘','播放次數','拖動','最高倍速','離開','答對/題數','得分%','開始','最後觀看','完成','異常']];
    s.items.forEach(({lesson,p})=>{
      rows.push([lesson.topic,lesson.title,lesson.dueDate||'',
        {not_started:'未開始',watching:'觀看中',watched:'看完待答',answering:'作答中',completed:'已完成'}[computeStatus(lesson,p)],
        Math.round(p?.watchPct||0),p?.durationSec?fmtDur(p.durationSec):'',Math.round((p?.totalWatchSec||0)/60*10)/10,
        p?.sessions||0,p?.seekCount||0,p?.maxRate||1,p?.focusLoss||0,
        `${p?.correct||0}/${lesson.questions?.length||0}`,p?.score==null?'':p.score,
        p?.startedAt?fmtDT(p.startedAt):'',p?.lastViewAt?fmtDT(p.lastViewAt):'',p?.completedAt?fmtDT(p.completedAt):'',
        computeFlags(lesson,p).map(f=>f.label).join('/')]);
    });
    downloadCSV(`${shortenName(s.name)}_學習紀錄.csv`,rows);
  }
  const pending=s.items.filter(i=>!i.p?.completedAt);
  return (<div className="w-full max-w-3xl"><div className="glass-panel rounded-3xl shadow-xl overflow-hidden flex flex-col" style={{maxHeight:'95vh'}}>
    <div className="hero-gradient p-5 text-white relative flex-shrink-0">
      <div className="flex items-center gap-3 mb-3 relative">
        <button onClick={onBack} className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center"><i className="fas fa-arrow-left"></i></button>
        <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center font-bold">{getInitials(s.name)}</div>
        <div className="flex-1 min-w-0"><h2 className="font-bold text-lg truncate">{shortenName(s.name)}</h2>
          <p className="text-xs text-white/80">{s.form||'未知班別'}{s.number?`（${s.number}號）`:''} · 最近活躍 {fmtRel(s.lastActive)}</p></div>
        <button onClick={exportOne} className="h-9 px-3 rounded-full bg-white/20 text-xs font-bold"><i className="fas fa-file-csv mr-1"></i>匯出</button>
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 relative">
        {[['完成',`${s.completed}/${s.total}`],['完成率',`${s.completionRate}%`],['平均觀看',`${Math.round(s.avgWatch)}%`],
          ['總時數',`${Math.round(s.totalMin)}m`],['逾期',s.overdue]].map(([l,v])=>(
          <div key={l} className="bg-white/15 rounded-xl p-2 text-center"><div className="text-[10px] text-white/80">{l}</div>
            <div className="text-lg font-extrabold">{v}</div></div>))}
      </div>
    </div>
    <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-4">
      {pending.length>0&&(
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-amber-700 dark:text-amber-300"><i className="fas fa-hourglass-half mr-1"></i>未完成 {pending.length} 項</p>
            <button onClick={()=>copyText(`${shortenName(s.name)} 未完成：`+pending.map(p=>p.lesson.title).join('、')).then(()=>toast('已複製','success'))}
              className="text-[11px] font-bold text-amber-600"><i className="fas fa-copy mr-1"></i>複製提醒</button></div>
          <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">{pending.map(p=>p.lesson.title).join('、')}</p></div>)}
      {s.items.length===0?<EmptyState icon="📭" title="此學生沒有派發任務"/>:s.items.map(({lesson,p})=>{
        const flags=computeFlags(lesson,p);
        const totalQ=lesson.questions?.length||0;
        return (<div key={lesson.id} className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl p-3.5 card-elevation">
          <div className="flex items-start gap-3">
            <ProgressRing pct={p?.watchPct||0} size={44} strokeWidth={4}/>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                <span className="text-[10px] bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 px-1.5 py-0.5 rounded font-bold">{lesson.topic}</span>
                <StatusBadge status={computeStatus(lesson,p)}/>
                {lesson.dueDate&&<span className={`text-[10px] font-bold ${isOverdue(lesson.dueDate)&&!p?.completedAt?'text-red-500':'text-gray-400'}`}>截止 {lesson.dueDate}</span>}
              </div>
              <button onClick={()=>onViewLessonReport(lesson)} className="font-bold text-gray-800 dark:text-gray-100 text-sm truncate block text-left hover:text-indigo-500">{lesson.title}</button>
              {p?.segments&&p?.durationSec>0&&(<div className="mt-2">
                <CoverageBar segments={p.segments} duration={p.durationSec} height={7} title="已觀看片段"/>
                <div className="flex justify-between text-[9px] text-gray-300 mt-0.5"><span>0:00</span><span>{fmtDur(p.durationSec)}</span></div></div>)}
              <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-1 text-[10px] text-gray-400">
                <span><i className="fas fa-eye mr-1"></i>{fmtPct(p?.watchPct||0)}</span>
                <span><i className="fas fa-stopwatch mr-1"></i>{fmtMin(p?.totalWatchSec||0)}</span>
                <span><i className="fas fa-repeat mr-1"></i>{p?.sessions||0} 次</span>
                <span><i className="fas fa-bookmark mr-1"></i>{p?.lastPosition?fmtDur(p.lastPosition):'—'}</span>
                {totalQ>0&&<span><i className="fas fa-check mr-1"></i>答對 {p?.correct||0}/{totalQ}</span>}
                {p?.score!=null&&<span><i className="fas fa-star mr-1 text-amber-400"></i>{p.score}%</span>}
                <span><i className="fas fa-clock mr-1"></i>{p?.lastViewAt?fmtRel(p.lastViewAt):'未開始'}</span>
                {p?.completedAt&&<span className="text-green-500"><i className="fas fa-flag-checkered mr-1"></i>{fmtDT(p.completedAt)}</span>}
              </div>
              {flags.length>0&&<div className="mt-1.5"><FlagChips flags={flags}/></div>}
              {totalQ>0&&p?.answers&&Object.keys(p.answers).length>0&&(
                <div className="mt-2 space-y-1">{lesson.questions.map((q,qi)=>{
                  const a=p.answers[q.id];const ok=isAnswerCorrect(q,a);
                  return (<div key={q.id} className="flex items-center gap-2 text-[11px]">
                    <span className="font-bold text-gray-400 w-6 text-right flex-shrink-0">Q{qi+1}</span>
                    <span className="text-gray-500 dark:text-gray-400 flex-1 truncate" title={q.text}>{q.text}</span>
                    {a!==undefined&&a!==''?(
                      <span className={`flex-shrink-0 px-1.5 py-0.5 rounded font-bold ${ok?'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300':'bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-300'}`}>
                        {q.type==='mcq'?`選 ${['A','B','C','D','E'][parseInt(a)]||a}`:a}<i className={`fas ${ok?'fa-check':'fa-times'} ml-1`}></i></span>
                    ):<span className="flex-shrink-0 px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-400">未作答</span>}
                  </div>);})}
                </div>)}
            </div></div></div>);})}
    </div></div></div>);
}

/* ===================== 教師：單課報告 ===================== */
function HeatmapView({rows}){
  const data=useMemo(()=>{
    const buckets=new Array(HEAT_BUCKETS).fill(0);
    let dur=0,has=false;
    rows.forEach(({p})=>{
      if(!p)return;
      dur=Math.max(dur,p.durationSec||0);
      (p.heat||[]).forEach((v,i)=>{if(v>0){buckets[i]=(buckets[i]||0)+v;has=true;}});
    });
    if(!has)return null;
    const max=Math.max(...buckets,1);
    return {buckets,max,dur:dur||HEAT_BUCKETS};
  },[rows]);
  if(!data)return <EmptyState icon="🔥" title="暫無重看熱點資料" subtitle="學生重複觀看某片段後，此處會顯示熱點分佈。"/>;
  const {buckets,max,dur}=data;
  const segLen=dur/HEAT_BUCKETS;
  const hot=buckets.map((v,i)=>({i,v})).filter(x=>x.v>max*0.4).sort((a,b)=>b.v-a.v).slice(0,5);
  return (<div className="space-y-4">
    <div className="p-3 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-xl">
      <p className="text-xs font-bold text-orange-700 dark:text-orange-300 mb-1"><i className="fas fa-fire mr-1"></i>重看熱點圖</p>
      <p className="text-[11px] text-orange-600 dark:text-orange-400">條越高＝該片段被全班重複觀看越多次，代表難點，建議實體課重點講解。</p></div>
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
      <div className="flex items-end gap-0.5 h-28">
        {buckets.map((v,i)=>{
          const h=(v/max)*100,isHot=v>max*0.4;
          return (<div key={i} className="flex-1 flex flex-col items-center justify-end group relative">
            <div className={`w-full rounded-t ${isHot?'bg-gradient-to-t from-red-500 to-orange-400':'bg-gradient-to-t from-indigo-200 to-blue-200 dark:from-indigo-800 dark:to-blue-900'}`}
              style={{height:`${Math.max(h,2)}%`}}/>
            <div className="absolute bottom-full mb-1 hidden group-hover:block bg-gray-800 text-white text-[10px] px-2 py-1 rounded whitespace-nowrap z-10">
              {fmtDur(i*segLen)}–{fmtDur((i+1)*segLen)} · {v} 次</div></div>);})}
      </div>
      <div className="flex justify-between text-[9px] text-gray-400 mt-1.5"><span>0:00</span><span>{fmtDur(dur)}</span></div></div>
    {hot.length>0&&(<div>
      <h4 className="text-xs font-bold text-gray-600 dark:text-gray-300 mb-2"><i className="fas fa-exclamation-triangle text-amber-500 mr-1"></i>建議實體課重點講解片段</h4>
      <div className="space-y-2">{hot.map((x,i)=>(
        <div key={i} className="flex items-center gap-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/50 rounded-lg px-3 py-2">
          <span className="text-lg">{['🔥','🌡️','⚠️','📌','📍'][i]}</span>
          <div className="flex-1"><p className="text-xs font-bold text-gray-700 dark:text-gray-200">{fmtDur(x.i*segLen)} – {fmtDur((x.i+1)*segLen)}</p>
            <p className="text-[10px] text-amber-600">重複觀看 {x.v} 次</p></div>
          <div className="w-16 h-1.5 bg-gray-200 dark:bg-gray-600 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-orange-400 to-red-500" style={{width:`${(x.v/max)*100}%`}}/></div></div>))}
      </div></div>)}
  </div>);
}

function TeacherLessonReportScreen({lesson,analytics,onBack,onViewStudent}){
  const toast=useToast();
  const stat=analytics.lessonStats.find(s=>s.lesson.id===lesson.id)
    ||{lesson,rows:[],started:0,completed:0,notStarted:[],avgWatch:0,totalMin:0,avgScore:null,expectedCount:0,completionRate:0};
  const [tab,setTab]=useState('students');
  const [sort,setSort]=useState('watch_desc');
  const [filter,setFilter]=useState('all');
  const [expanded,setExpanded]=useState(null);
  const totalQ=lesson.questions?.length||0;

  const rows=useMemo(()=>{
    let r=[...stat.rows];
    if(filter==='completed')r=r.filter(x=>x.p?.completedAt);
    else if(filter==='watching')r=r.filter(x=>x.p&&!x.p.completedAt&&(x.p.watchPct||0)>0);
    else if(filter==='not_started')r=r.filter(x=>!((x.p?.watchPct||0)>0));
    else if(filter==='flagged')r=r.filter(x=>computeFlags(lesson,x.p).length>0);
    const c={
      watch_desc:(a,b)=>(b.p?.watchPct||0)-(a.p?.watchPct||0),
      watch_asc:(a,b)=>(a.p?.watchPct||0)-(b.p?.watchPct||0),
      class:(a,b)=>sortStudentCmp(a.student,b.student),
      time:(a,b)=>(b.p?.totalWatchSec||0)-(a.p?.totalWatchSec||0),
      score:(a,b)=>(b.p?.score||-1)-(a.p?.score||-1),
      recent:(a,b)=>String(b.p?.lastViewAt||'').localeCompare(String(a.p?.lastViewAt||''))};
    return r.sort(c[sort]||c.watch_desc);
  },[stat.rows,filter,sort,lesson]);

  const qa=useMemo(()=>buildQuestionAnalytics(lesson,stat.rows),[lesson,stat.rows]);

  function exportCSV(){
    const qHeaders=(lesson.questions||[]).map((q,i)=>`Q${i+1}: ${q.text}`);
    const headers=['班別','姓名','狀態','觀看%','已看秒','片長秒','總播放分鐘','播放次數','拖動次數','最高倍速','離開次數',
      '答對','題數','得分%','開始時間','最後觀看','完成時間','異常','觀看片段',...qHeaders];
    const rowsOut=[headers];
    stat.rows.forEach(({student,p})=>{
      const ans=(lesson.questions||[]).map(q=>{
        const a=p?.answers?.[q.id];
        if(a===undefined||a===null||a==='')return '未作答';
        if(q.type==='mcq'){const i=parseInt(a,10);return (q.options?.[i]!==undefined?q.options[i]:a)+(isAnswerCorrect(q,a)?' ✓':' ✗');}
        return a+(isAnswerCorrect(q,a)?' ✓':' ✗');
      });
      rowsOut.push([student.form||'',shortenName(student.name),
        {not_started:'未開始',watching:'觀看中',watched:'看完待答',answering:'作答中',completed:'已完成'}[computeStatus(lesson,p)],
        Math.round(p?.watchPct||0),p?.watchedSec||0,p?.durationSec||0,Math.round((p?.totalWatchSec||0)/60*10)/10,
        p?.sessions||0,p?.seekCount||0,p?.maxRate||1,p?.focusLoss||0,p?.correct||0,totalQ,
        p?.score==null?'':p.score,p?.startedAt?fmtDT(p.startedAt):'',p?.lastViewAt?fmtDT(p.lastViewAt):'',
        p?.completedAt?fmtDT(p.completedAt):'',computeFlags(lesson,p).map(f=>f.label).join('/'),p?.segments||'',...ans]);
    });
    downloadCSV(`${lesson.title}_進度追蹤.csv`,rowsOut);
    toast('已匯出課題 CSV','success');
  }
  function copyNotStarted(){
    copyText(stat.notStarted.map(n=>shortenName(n)).join('、')).then(()=>toast('已複製未開始名單','success'));
  }

  return (<div className="w-full max-w-4xl"><div className="glass-panel rounded-3xl shadow-xl overflow-hidden flex flex-col" style={{maxHeight:'95vh'}}>
    <div className="hero-gradient p-5 text-white relative flex-shrink-0">
      <div className="flex items-center gap-3 mb-3 relative">
        <button onClick={onBack} className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center"><i className="fas fa-arrow-left"></i></button>
        <div className="flex-1 min-w-0"><span className="text-xs text-white/80">課題追蹤報告 · {lesson.targetForm} · 截止 {lesson.dueDate||'—'}</span>
          <h2 className="font-bold text-base sm:text-lg truncate">{lesson.title}</h2></div>
        <button onClick={exportCSV} className="h-9 px-3 rounded-full bg-white/20 text-xs font-bold"><i className="fas fa-file-csv mr-1"></i>CSV</button>
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 relative">
        {[['應完成',stat.expectedCount],['已開始',stat.started],['已完成',stat.completed],
          ['完成率',`${stat.completionRate}%`],['平均觀看',fmtPct(stat.avgWatch)],['總觀看',`${Math.round(stat.totalMin)}m`]].map(([l,v])=>(
          <div key={l} className="bg-white/15 rounded-xl p-2 text-center"><div className="text-[10px] text-white/80">{l}</div>
            <div className="text-lg font-extrabold">{v}</div></div>))}
      </div>
    </div>
    <div className="flex bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700 flex-shrink-0">
      {[{id:'students',label:`學生 (${stat.rows.length})`,icon:'fa-users'},
        {id:'questions',label:'題目分析',icon:'fa-clipboard-question'},
        {id:'heatmap',label:'重看熱點',icon:'fa-fire'}].map(t=>(
        <button key={t.id} onClick={()=>setTab(t.id)}
          className={`flex-1 py-2.5 text-sm font-bold flex items-center justify-center gap-1.5 relative ${tab===t.id?'text-indigo-600 dark:text-indigo-400':'text-gray-400'}`}>
          <i className={`fas ${t.icon} text-xs`}></i>{t.label}
          {tab===t.id&&<div className="absolute bottom-0 left-1/4 right-1/4 h-0.5 bg-indigo-500 rounded-t"></div>}</button>))}
    </div>
    <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-5">
      {tab==='students'&&(<div className="space-y-3">
        <div className="flex gap-2 flex-wrap items-center">
          <div className="flex gap-1.5 flex-wrap">
            {[['all','全部',stat.rows.length],['completed','已完成',stat.completed],
              ['watching','觀看中',stat.rows.filter(r=>r.p&&!r.p.completedAt&&(r.p.watchPct||0)>0).length],
              ['not_started','未開始',stat.notStarted.length],
              ['flagged','⚠ 異常',stat.rows.filter(r=>computeFlags(lesson,r.p).length>0).length]].map(([k,l,c])=>(
              <button key={k} onClick={()=>setFilter(k)}
                className={`text-xs px-2.5 py-1.5 rounded-full font-bold ${filter===k?'bg-indigo-600 text-white':'bg-gray-100 dark:bg-gray-700 text-gray-500'}`}>
                {l} <span className={`text-[9px] px-1 rounded ${filter===k?'bg-white/20':'bg-white dark:bg-gray-600'}`}>{c}</span></button>))}
          </div>
          <select value={sort} onChange={e=>setSort(e.target.value)}
            className="ml-auto px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-xs">
            <option value="watch_desc">觀看高→低</option><option value="watch_asc">觀看低→高</option>
            <option value="class">依班號</option><option value="time">播放時間</option>
            <option value="score">得分</option><option value="recent">最近活動</option></select>
          {stat.notStarted.length>0&&<button onClick={copyNotStarted} className="text-xs px-2.5 py-1.5 rounded-full bg-red-50 dark:bg-red-900/20 text-red-500 font-bold">
            <i className="fas fa-copy mr-1"></i>未開始名單</button>}
        </div>
        {rows.length===0?<EmptyState icon="🔍" title="沒有符合條件的學生"/>:
          <div className="space-y-2">{rows.map(({student,p})=>{
            const answered=p?.answers?Object.keys(p.answers).length:0;
            const flags=computeFlags(lesson,p);
            const open=expanded===student.name;
            return (<div key={student.name} className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl overflow-hidden">
              <div className="px-3 py-2.5 flex items-center gap-2">
                <button onClick={()=>onViewStudent(student.name)} className="flex items-center gap-2 min-w-0" style={{width:'34%'}}>
                  <span className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-100 to-purple-100 dark:from-indigo-900/40 dark:to-purple-900/40 flex items-center justify-center text-[10px] font-bold text-indigo-600 dark:text-indigo-300 flex-shrink-0">{getInitials(student.name)}</span>
                  <span className="min-w-0 text-left">
                    <span className="block text-sm font-bold text-gray-700 dark:text-gray-200 truncate">{shortenName(student.name)}</span>
                    <span className="block text-[9px] text-gray-400">{student.form||'??'}{student.number?`-${student.number}`:''}</span></span></button>
                <div className="flex-1 min-w-0">
                  {p?.segments&&p?.durationSec>0?
                    <CoverageBar segments={p.segments} duration={p.durationSec} height={7} title={`已看 ${fmtPct(p.watchPct)}`}/>:
                    <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full bg-gradient-to-r ${watchPctGradient(p?.watchPct||0)}`} style={{width:fmtPct(p?.watchPct||0)}}/></div>}
                  <div className="flex items-center gap-2 mt-1 text-[9px] text-gray-400">
                    <span className={`font-bold ${watchPctColor(p?.watchPct||0)}`}>{fmtPct(p?.watchPct||0)}</span>
                    {p?.totalWatchSec>0&&<span>{fmtMin(p.totalWatchSec)}</span>}
                    {p?.sessions>0&&<span>{p.sessions} 次</span>}
                    {p?.lastViewAt&&<span>{fmtRel(p.lastViewAt)}</span>}</div></div>
                {totalQ>0&&<span className={`text-xs font-bold w-10 text-center flex-shrink-0 ${answered>=totalQ?'text-green-500':'text-gray-400'}`}>{answered}/{totalQ}</span>}
                <div className="flex-shrink-0"><StatusBadge status={computeStatus(lesson,p)} compact/></div>
                <button onClick={()=>setExpanded(open?null:student.name)} className="text-gray-400 w-5 flex-shrink-0">
                  <i className={`fas fa-chevron-${open?'up':'down'} text-xs`}></i></button>
              </div>
              {flags.length>0&&<div className="px-3 pb-2"><FlagChips flags={flags}/></div>}
              {open&&(<div className="px-3 pb-3 border-t border-gray-50 dark:border-gray-700/50">
                <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-1 text-[10px] text-gray-400">
                  <span>片長 {p?.durationSec?fmtDur(p.durationSec):'—'}</span>
                  <span>最後位置 {p?.lastPosition?fmtDur(p.lastPosition):'—'}</span>
                  <span>拖動 {p?.seekCount||0} 次</span>
                  <span>最高倍速 {p?.maxRate||1}×</span>
                  <span>離開畫面 {p?.focusLoss||0} 次</span>
                  <span>開始 {p?.startedAt?fmtDT(p.startedAt):'—'}</span>
                  <span>最後觀看 {p?.lastViewAt?fmtDT(p.lastViewAt):'—'}</span>
                  <span className={p?.completedAt?'text-green-500 font-bold':''}>完成 {p?.completedAt?fmtDT(p.completedAt):'—'}</span></div>
                {totalQ>0&&(<div className="mt-2 space-y-1">{lesson.questions.map((q,qi)=>{
                  const a=p?.answers?.[q.id];const ok=isAnswerCorrect(q,a);
                  return (<div key={q.id} className="flex items-start gap-2 text-[11px]">
                    <span className="font-bold text-gray-400 w-6 text-right flex-shrink-0">Q{qi+1}</span>
                    <span className="text-gray-500 dark:text-gray-400 flex-1 truncate" title={q.text}>{q.text}</span>
                    {a!==undefined&&a!==''?(
                      <span className={`flex-shrink-0 px-1.5 py-0.5 rounded font-bold ${ok?'bg-green-100 dark:bg-green-900/40 text-green-700':'bg-red-100 dark:bg-red-900/40 text-red-600'}`}>
                        {q.type==='mcq'?`選 ${['A','B','C','D','E'][parseInt(a)]||a}`:a}<i className={`fas ${ok?'fa-check':'fa-times'} ml-1`}></i></span>
                    ):<span className="flex-shrink-0 px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-400">未作答</span>}</div>);})}
                </div>)}
              </div>)}
            </div>);})}
          </div>}
      </div>)}

      {tab==='questions'&&(totalQ===0?<EmptyState icon="❓" title="此課題沒有題目" subtitle="可在「發佈／編輯任務」加入題目以追蹤理解程度。"/>:(
        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 text-[11px] text-indigo-600 dark:text-indigo-300">
            <i className="fas fa-lightbulb mr-1"></i>答對率最低的題目 = 學生最弱的概念，建議課堂優先講解。</div>
          {[...qa].sort((a,b)=>(a.rate==null?101:a.rate)-(b.rate==null?101:b.rate)).map(item=>(
            <div key={item.q.id} className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl p-3.5">
              <div className="flex items-start gap-2 mb-2">
                <span className="w-6 h-6 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">Q{item.index+1}</span>
                <p className="text-sm font-bold text-gray-700 dark:text-gray-200 flex-1">{item.q.text}</p>
                <div className="text-right flex-shrink-0">
                  <div className={`text-lg font-extrabold ${item.rate==null?'text-gray-300':item.rate>=70?'text-green-500':item.rate>=40?'text-amber-500':'text-red-500'}`}>
                    {item.rate==null?'—':`${item.rate}%`}</div>
                  <div className="text-[9px] text-gray-400">答對率</div></div></div>
              <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden mb-2">
                <div className={`h-full rounded-full ${item.rate>=70?'bg-green-500':item.rate>=40?'bg-amber-500':'bg-red-500'}`} style={{width:`${item.rate||0}%`}}/></div>
              <p className="text-[10px] text-gray-400 mb-2">{item.answered} 人作答 · {item.correct} 人正確</p>
              {item.q.type==='mcq'?(<div className="space-y-1">
                {item.q.options.map((opt,oi)=>{
                  const n=item.dist[String(oi)]||0;
                  const pct=item.answered?Math.round(n/item.answered*100):0;
                  const correct=String(oi)===String(item.q.answer);
                  return (<div key={oi} className="flex items-center gap-2 text-[11px]">
                    <span className={`w-5 font-bold ${correct?'text-green-600':'text-gray-400'}`}>{['A','B','C','D','E'][oi]}</span>
                    <span className={`flex-1 truncate ${correct?'font-bold text-green-700 dark:text-green-300':'text-gray-500'}`}>{opt}</span>
                    <div className="w-24 h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                      <div className={`h-full ${correct?'bg-green-500':'bg-gray-400'}`} style={{width:`${pct}%`}}/></div>
                    <span className="w-12 text-right text-gray-400">{n} 人</span></div>);})}
              </div>):(<div className="flex flex-wrap gap-1.5">
                {Object.entries(item.dist).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([k,v])=>{
                  const ok=isAnswerCorrect(item.q,k);
                  return (<span key={k} className={`text-[10px] px-2 py-0.5 rounded font-bold ${ok?'bg-green-100 dark:bg-green-900/40 text-green-700':'bg-red-100 dark:bg-red-900/40 text-red-600'}`}>{k} ×{v}</span>);})}
                {item.q.answer&&<span className="text-[10px] text-gray-400">（標準答案：{item.q.answer}）</span>}
              </div>)}
            </div>))}
        </div>))}

      {tab==='heatmap'&&<HeatmapView rows={stat.rows}/>}
    </div>
  </div></div>);
}

/* ===================== 任務管理（含題目編輯器） ===================== */
function AssignmentAdminScreen({userName,onBack,refetchLessons,lessons=[],analytics}){
  const toast=useToast();
  const [tab,setTab]=useState('create');
  const [busy,setBusy]=useState(false);
  const [editingId,setEditingId]=useState(null);
  const [topic,setTopic]=useState('必修部分');
  const [title,setTitle]=useState('');
  const [description,setDescription]=useState('');
  const [videoId,setVideoId]=useState('');
  const [dueDate,setDueDate]=useState('');
  const [estimatedMin,setEstimatedMin]=useState(10);
  const [targetForm,setTargetForm]=useState('All');
  const [videoSel,setVideoSel]=useState('');
  const [questions,setQuestions]=useState([]);

  const uniqueVideos=useMemo(()=>{
    const seen=new Set(),out=[];
    lessons.forEach(l=>{if(l.videoId&&!seen.has(l.videoId)){seen.add(l.videoId);out.push({videoId:l.videoId,title:l.title,topic:l.topic});}});
    return out;
  },[lessons]);

  function resetForm(){
    setEditingId(null);setTitle('');setDescription('');setVideoId('');setVideoSel('');
    setDueDate('');setEstimatedMin(10);setTargetForm('All');setQuestions([]);
  }
  function loadForEdit(l){
    setEditingId(l.id);setTopic(l.topic||'必修部分');setTitle(l.title||'');setDescription(l.description||'');
    setVideoId(l.videoId||'');setDueDate(l.dueDate||'');setEstimatedMin(l.estimatedMin||10);
    setTargetForm(l.targetForm||'All');setQuestions((l.questions||[]).map(q=>({...q})));setVideoSel('custom');setTab('create');
  }
  function addQuestion(type){
    setQuestions(q=>[...q,{id:`q${Date.now().toString(36)}`,type,text:'',options:type==='mcq'?['','','',''] : [],answer:type==='mcq'?'0':''}]);
  }
  function updateQ(i,patch){setQuestions(qs=>qs.map((q,idx)=>idx===i?{...q,...patch}:q));}
  function removeQ(i){setQuestions(qs=>qs.filter((_,idx)=>idx!==i));}

  async function post(payload){
    if(!isScriptConfigured()){toast('⚠️ 未配置 Google Sheet','error');return false;}
    setBusy(true);
    try{
      const res=await fetch(CONFIG.GOOGLE_SCRIPT_URL,{method:'POST',redirect:'follow',
        headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(payload)});
const raw=await res.text();
      let data=null;try{data=JSON.parse(raw);}catch{}
      if(!data){toast('後端未回傳 JSON（請檢查部署權限是否為「任何人」）','error');return false;}
      if(data.ok===true||data.success===true||data.result==='success')return true;      toast(`操作失敗: ${data.error||JSON.stringify(data)}`,'error');return false;
    }catch(e){toast(`網絡錯誤: ${e.message}`,'error');return false;}
    finally{setBusy(false);}
  }
  function validate(){
    if(!title.trim()){toast('請輸入任務標題','warning');return false;}
    if(!videoId.trim()){toast('請輸入影片 ID','warning');return false;}
    if(!dueDate){toast('派發任務必須設定截止日期','warning');return false;}
    for(let i=0;i<questions.length;i++){
      const q=questions[i];
      if(!q.text.trim()){toast(`第 ${i+1} 題缺少題目文字`,'warning');return false;}
      if(q.type==='mcq'&&q.options.filter(o=>o.trim()).length<2){toast(`第 ${i+1} 題至少需 2 個選項`,'warning');return false;}
    }
    return true;
  }
  function buildLesson(id){
    return {id,topic,title:title.trim(),description:description.trim(),videoId:videoId.trim(),
      dueDate,estimatedMin:Number(estimatedMin)||0,targetForm:targetForm.trim()||'All',
      questions:questions.map((q,i)=>({id:q.id||`q${i+1}`,type:q.type,text:q.text.trim(),
        options:q.type==='mcq'?q.options.map(o=>o.trim()).filter(o=>o!==''):[],answer:String(q.answer||'')}))};
  }
  async function handleCreate(){
    if(!validate())return;
    const ok=await post({action:'createLesson',lesson:buildLesson(`lesson_${Date.now()}`),
      createdBy:userName,createdAt:new Date().toISOString()});
    if(ok){toast('🎉 任務發佈成功，已同步 Google Sheet','success');resetForm();
      await refetchLessons();setTab('status');}
  }
  async function handleUpdate(){
    if(!validate())return;
    const ok=await post({action:'updateLesson',lessonId:editingId,lesson:buildLesson(editingId),
      updatedBy:userName,updatedAt:new Date().toISOString()});
    if(ok){toast('✅ 任務更新成功','success');resetForm();await refetchLessons();setTab('status');}
  }
  async function handleDelete(id,t){
    if(!window.confirm(`確定刪除「${t}」？此操作不可復原。`))return;
    const ok=await post({action:'deleteLesson',lessonId:id,deletedBy:userName,deletedAt:new Date().toISOString()});
    if(ok){toast('🗑️ 任務已刪除','success');await refetchLessons();}
  }

  return (<div className="w-full max-w-2xl"><div className="glass-panel rounded-3xl shadow-xl overflow-hidden flex flex-col" style={{maxHeight:'95vh'}}>
    <div className="hero-gradient p-5 text-white relative flex-shrink-0">
      <div className="flex items-center gap-3 relative">
        <button onClick={onBack} className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center"><i className="fas fa-arrow-left"></i></button>
        <div><h2 className="font-bold text-lg"><i className="fas fa-bullhorn mr-2"></i>任務管理中心</h2>
          <p className="text-xs text-white/80">建立／編輯課題與題目，並追蹤完成情況</p></div></div>
    </div>
    <div className="px-5 pt-4 pb-2 flex-shrink-0">
      <div className="flex bg-gray-100 dark:bg-gray-700 p-1 rounded-xl">
        <button onClick={()=>setTab('create')} className={`flex-1 py-2 text-sm font-bold rounded-lg ${tab==='create'?'bg-white dark:bg-gray-600 text-indigo-600 shadow-sm':'text-gray-500'}`}>
          <i className="fas fa-plus-circle mr-1"></i>{editingId?'編輯任務':'發佈新任務'}</button>
        <button onClick={()=>setTab('status')} className={`flex-1 py-2 text-sm font-bold rounded-lg ${tab==='status'?'bg-white dark:bg-gray-600 text-indigo-600 shadow-sm':'text-gray-500'}`}>
          <i className="fas fa-chart-pie mr-1"></i>已派發 ({analytics.lessonStats.length})</button></div>
    </div>
    <div className="flex-1 overflow-y-auto custom-scrollbar p-5">
      {tab==='create'?(<div className="space-y-4">
        <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl text-xs text-blue-700 dark:text-blue-300">
          <i className="fas fa-cloud-upload-alt mr-1"></i>發佈後即時同步 Google Sheet，所有學生設備自動載入；學生觀看數據亦會即時回傳。</div>
        <div><label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5"><i className="fas fa-film text-indigo-500 mr-1"></i>選擇教學影片</label>
          <select value={videoSel} onChange={e=>{
            const v=e.target.value;setVideoSel(v);
            if(v==='custom'){setVideoId('');setTitle('');}
            else if(v!==''){const x=uniqueVideos[Number(v)];if(x){setVideoId(x.videoId);setTitle(x.title);setTopic(x.topic);}}
            else{setVideoId('');setTitle('');}}}
            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm">
            <option value="">-- 請選擇影片 --</option>
            {uniqueVideos.map((v,i)=><option key={i} value={i}>{v.title}</option>)}
            <option value="custom">➕ 手動輸入全新 YouTube 影片…</option></select></div>
        {(videoSel==='custom'||uniqueVideos.length===0)&&(
          <div className="p-3 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-200 dark:border-gray-700">
            <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">YouTube 影片 ID</label>
            <input value={videoId} onChange={e=>setVideoId(e.target.value.trim())} placeholder="例如：dQw4w9WgXcQ"
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm"/></div>)}
        <div><label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">任務標題</label>
          <input value={title} onChange={e=>setTitle(e.target.value)} placeholder="選取影片後會自動填入"
            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm"/></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">單元主題</label>
            <select value={topic} onChange={e=>setTopic(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm">
              {['必修部分','Ch.1 細胞','Ch.4 光合作用','Ch.12 遺傳','E1 人體生理學','E2 生態學','E3 微生物與生物技術','E4 生物技術導論']
                .map(t=><option key={t} value={t}>{t}</option>)}</select></div>
          <div><label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">預計時長（分鐘）</label>
            <input type="number" value={estimatedMin} onChange={e=>setEstimatedMin(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm"/></div></div>
        <div><label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">任務說明</label>
          <textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="請同學注意觀看重點…"
            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 h-20 resize-none text-sm"/></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">派發班級</label>
            <select value={targetForm} onChange={e=>setTargetForm(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm">
              <option value="All">全體</option>
              <optgroup label="── 按年級 ──"><option value="4">中四（全部班別）</option><option value="5">中五（全部班別）</option><option value="6">中六（全部班別）</option></optgroup>
              <optgroup label="── 中四 ──">{['4A','4B','4C','4D'].map(c=><option key={c} value={c}>{c}班</option>)}</optgroup>
              <optgroup label="── 中五 ──">{['5A','5B','5C','5D'].map(c=><option key={c} value={c}>{c}班</option>)}</optgroup>
              <optgroup label="── 中六 ──">{['6A','6B','6C','6D'].map(c=><option key={c} value={c}>{c}班</option>)}</optgroup>
            </select></div>
          <div><label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">截止日期 <span className="text-red-500">*</span></label>
            <input type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm"/></div></div>

        {/* 題目編輯器 */}
        <div className="border-t border-gray-100 dark:border-gray-700 pt-4">
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-bold text-gray-700 dark:text-gray-300"><i className="fas fa-clipboard-question text-indigo-500 mr-1"></i>檢核題目（{questions.length}）</label>
            <div className="flex gap-1.5">
              <button onClick={()=>addQuestion('mcq')} className="text-[11px] px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 font-bold">+ 選擇題</button>
              <button onClick={()=>addQuestion('fill')} className="text-[11px] px-2 py-1 rounded-lg bg-purple-50 dark:bg-purple-900/30 text-purple-600 font-bold">+ 填充題</button></div></div>
          <p className="text-[10px] text-gray-400 mb-2">加入題目後，學生必須觀看至 {CONFIG.VIDEO_UNLOCK_THRESHOLD}% 才解鎖，並須答完才算完成；老師可看到每題答對率。</p>
          <div className="space-y-2">{questions.map((q,i)=>(
            <div key={q.id} className="p-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600">Q{i+1}</span>
                <select value={q.type} onChange={e=>updateQ(i,{type:e.target.value,options:e.target.value==='mcq'?(q.options.length?q.options:['','','','']):[],answer:e.target.value==='mcq'?'0':''})}
                  className="text-[11px] px-2 py-1 rounded border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800">
                  <option value="mcq">選擇題</option><option value="fill">填充題</option></select>
                <button onClick={()=>removeQ(i)} className="ml-auto text-red-400 text-xs"><i className="fas fa-trash"></i></button></div>
              <input value={q.text} onChange={e=>updateQ(i,{text:e.target.value})} placeholder="題目文字…"
                className="w-full px-3 py-2 mb-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm"/>
              {q.type==='mcq'?(<div className="space-y-1.5">
                {q.options.map((o,oi)=>(
                  <div key={oi} className="flex items-center gap-2">
                    <input type="radio" name={`ans_${q.id}`} checked={String(q.answer)===String(oi)} onChange={()=>updateQ(i,{answer:String(oi)})}/>
                    <span className="text-[11px] font-bold text-gray-400 w-3">{['A','B','C','D','E'][oi]}</span>
                    <input value={o} onChange={e=>updateQ(i,{options:q.options.map((x,xi)=>xi===oi?e.target.value:x)})}
                      placeholder={`選項 ${['A','B','C','D','E'][oi]}`}
                      className="flex-1 px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs"/>
                    {q.options.length>2&&<button onClick={()=>updateQ(i,{options:q.options.filter((_,xi)=>xi!==oi)})} className="text-gray-300 text-xs"><i className="fas fa-times"></i></button>}
                  </div>))}
                {q.options.length<5&&<button onClick={()=>updateQ(i,{options:[...q.options,'']})} className="text-[11px] text-indigo-500 font-bold">+ 增加選項</button>}
                <p className="text-[10px] text-gray-400">請點選左方圓圈設定正確答案</p></div>
              ):(<input value={q.answer} onChange={e=>updateQ(i,{answer:e.target.value})} placeholder="參考答案（會忽略大小寫與空格）"
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm"/>)}
            </div>))}
          </div>
        </div>

        {editingId&&<div className="p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 rounded-xl text-xs text-amber-700 flex items-center justify-between">
          <span><i className="fas fa-pen mr-1"></i>正在編輯已發佈任務</span>
          <button onClick={resetForm} className="font-bold">取消編輯</button></div>}
        <button onClick={editingId?handleUpdate:handleCreate} disabled={busy}
          className={`w-full py-3 rounded-xl font-bold text-white shadow-lg flex items-center justify-center gap-2 ${busy?'bg-gray-400':editingId?'bg-gradient-to-r from-amber-500 to-orange-500':'bg-gradient-to-r from-indigo-500 to-purple-600'}`}>
          {busy?<><i className="fas fa-spinner fa-spin"></i>處理中…</>:editingId?<><i className="fas fa-save"></i>確認更新任務</>:<><i className="fas fa-paper-plane"></i>確認發佈任務</>}</button>
      </div>):(
        <AssignedLessonsView lessonStats={analytics.lessonStats} onEdit={loadForEdit} onDelete={handleDelete}/>
      )}
    </div>
  </div></div>);
}

function AssignedLessonsView({lessonStats,onEdit,onDelete}){
  const [grade,setGrade]=useState('all');
  const filtered=useMemo(()=>{
    if(grade==='all')return lessonStats;
    if(grade==='ALL_G')return lessonStats.filter(s=>String(s.lesson.targetForm||'All').toUpperCase()==='ALL');
    return lessonStats.filter(s=>{const tf=String(s.lesson.targetForm||'').toUpperCase();return tf!=='ALL'&&tf[0]===grade;});
  },[lessonStats,grade]);
  if(!lessonStats.length)return <EmptyState icon="📭" title="尚無已派發任務" subtitle="切換到「發佈新任務」開始建立。"/>;
  return (<div className="space-y-3">
    <div className="flex gap-1.5 flex-wrap">
      {[['all','全部'],['4','中四'],['5','中五'],['6','中六'],['ALL_G','全體']].map(([k,l])=>(
        <button key={k} onClick={()=>setGrade(k)}
          className={`text-xs px-3 py-1.5 rounded-full font-bold border ${grade===k?'bg-indigo-600 text-white border-indigo-600':'bg-white dark:bg-gray-800 text-gray-500 border-gray-200 dark:border-gray-600'}`}>{l}</button>))}
    </div>
    {filtered.map(s=><AssignedLessonCard key={s.lesson.id} stat={s} onEdit={onEdit} onDelete={onDelete}/>)}
  </div>);
}

function AssignedLessonCard({stat,onEdit,onDelete}){
  const [open,setOpen]=useState(false);
  const {lesson,rows,started,completed,notStarted,completionRate,avgWatch,avgScore}=stat;
  const totalQ=lesson.questions?.length||0;
  const started_rows=rows.filter(r=>(r.p?.watchPct||0)>0).sort((a,b)=>(b.p?.watchPct||0)-(a.p?.watchPct||0));
  return (<div className="rounded-2xl border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden card-elevation">
    <div className="p-4">
      <div className="flex justify-between items-start gap-2 mb-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap mb-1">
            <span className="text-[10px] bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 px-2 py-0.5 rounded-md font-bold">{lesson.topic}</span>
            <span className="text-[10px] bg-amber-100 dark:bg-amber-900/50 text-amber-700 px-2 py-0.5 rounded-md font-bold"><i className="fas fa-users mr-0.5"></i>{lesson.targetForm}</span>
            {lesson.dueDate&&<span className={`text-[10px] px-2 py-0.5 rounded-md ${isOverdue(lesson.dueDate)?'text-red-500 bg-red-50 dark:bg-red-900/20':'text-gray-400 bg-gray-50 dark:bg-gray-900'}`}>截止 {lesson.dueDate}</span>}
            {totalQ>0&&<span className="text-[10px] bg-purple-50 dark:bg-purple-900/30 text-purple-600 px-2 py-0.5 rounded-md font-bold">{totalQ} 題</span>}
          </div>
          <h3 className="font-bold text-gray-800 dark:text-gray-100 text-sm line-clamp-1">{lesson.title}</h3></div>
        <div className="text-right flex-shrink-0">
          <div className="text-2xl font-extrabold bg-gradient-to-r from-green-500 to-emerald-500 bg-clip-text text-transparent">{completionRate}%</div>
          <div className="text-[9px] text-gray-400 -mt-1">完成率</div>
          <div className="flex gap-1 mt-1">
            <button onClick={()=>onEdit(lesson)} className="text-[10px] px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 font-bold"><i className="fas fa-pen text-[9px] mr-0.5"></i>編輯</button>
            <button onClick={()=>onDelete(lesson.id,lesson.title)} className="text-[10px] px-2 py-1 rounded-lg bg-red-50 dark:bg-red-900/30 text-red-500 font-bold"><i className="fas fa-trash text-[9px] mr-0.5"></i>刪除</button></div></div></div>
      <div className="grid grid-cols-4 gap-2 mb-2.5">
        {[
          ["已開始", started, "bg-blue-50 dark:bg-blue-900/20", "text-blue-500", "text-blue-600 dark:text-blue-400"],
          ["已完成", completed, "bg-green-50 dark:bg-green-900/20", "text-green-500", "text-green-600 dark:text-green-400"],
          ["未開始", notStarted.length, "bg-red-50 dark:bg-red-900/20", "text-red-500", "text-red-600 dark:text-red-400"],
          ["平均觀看", fmtPct(avgWatch), "bg-amber-50 dark:bg-amber-900/20", "text-amber-500", "text-amber-600 dark:text-amber-400"]
        ].map(([l, v, bgCls, lblCls, valCls]) => (
          <div key={l} className={`${bgCls} rounded-lg p-2 text-center`}>
            <div className={`text-[10px] ${lblCls} font-medium`}>{l}</div>
            <div className={`text-base font-extrabold ${valCls}`}>{v}</div>
          </div>
        ))}
      </div>
      <div className="h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden mb-2.5">
        <div className="h-full bg-gradient-to-r from-green-400 to-emerald-500 rounded-full" style={{width:`${completionRate}%`}}/></div>
      <button onClick={()=>setOpen(o=>!o)} className="w-full text-xs py-1.5 rounded-lg bg-gray-50 dark:bg-gray-700 text-gray-500 font-bold">
        <i className={`fas fa-chevron-${open?'up':'down'} text-[10px] mr-1`}></i>{open?'收起詳情':`查看詳細追蹤（${rows.length} 人）`}</button>
    </div>
    {open&&(<div className="border-t border-gray-100 dark:border-gray-700">
      {started_rows.length>0&&(<div className="p-3">
        <p className="text-[11px] font-bold text-gray-400 mb-2"><i className="fas fa-play-circle text-blue-400 mr-1"></i>已開始（{started_rows.length}）</p>
        <div className="space-y-1.5">{started_rows.map(({student,p})=>{
          const answered=p?.answers?Object.keys(p.answers).length:0;
          return (<div key={student.name} className={`rounded-lg border px-3 py-2 ${p?.completedAt?'border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-900/10':'border-gray-100 dark:border-gray-700/50'}`}>
            <div className="flex items-center gap-2">
              <span className="text-sm">{p?.completedAt?'✅':p?.watchPct>=80?'▶️':'👁️'}</span>
              <span className="text-xs font-bold text-gray-700 dark:text-gray-200 flex-1 truncate">{shortenName(student.name)}</span>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <div className="w-14 h-1.5 bg-gray-200 dark:bg-gray-600 rounded-full overflow-hidden">
                  <div className={`h-full bg-gradient-to-r ${watchPctGradient(p?.watchPct)}`} style={{width:fmtPct(p?.watchPct)}}/></div>
                <span className={`text-[10px] font-bold w-8 text-right ${watchPctColor(p?.watchPct)}`}>{fmtPct(p?.watchPct)}</span>
                {totalQ>0&&<span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${answered>=totalQ?'bg-green-100 text-green-700':'bg-gray-100 dark:bg-gray-700 text-gray-500'}`}>{answered}/{totalQ}</span>}
              </div></div></div>);})}
        </div></div>)}
      {notStarted.length>0&&(<div className="p-3 bg-red-50/30 dark:bg-red-900/10 border-t border-gray-50 dark:border-gray-700/50">
        <p className="text-[11px] font-bold text-red-400 mb-2"><i className="fas fa-eye-slash mr-1"></i>未開始（{notStarted.length}）</p>
        <div className="flex flex-wrap gap-1.5">{notStarted.map(n=>(
          <span key={n} className="text-[11px] bg-red-100 dark:bg-red-900/30 text-red-600 px-2 py-0.5 rounded-full font-medium border border-red-200 dark:border-red-800/50">{shortenName(n)}</span>))}
        </div></div>)}
    </div>)}
  </div>);
}

/* ===================== 主程式 ===================== */
function FlippedClassroomApp(){
  const toast=useToast();
  const [userName,setUserName]=useState(()=>localStorage.getItem(CONFIG.STORAGE.username)||localStorage.getItem(CONFIG.STORAGE.legacyUsername)||'');
  const [isGuest,setIsGuest]=useState(false);
  const [isDark,setIsDark]=useState(()=>localStorage.getItem(CONFIG.STORAGE.darkMode)==='true');
  const [screen,setScreen]=useState('home');
  const [activeLesson,setActiveLesson]=useState(null);
  const [activeStudent,setActiveStudent]=useState(null);
  const [dashTab,setDashTab]=useState('overview');
  const [previewStudent,setPreviewStudent]=useState(null);

  const {lessons,loading:lessonsLoading,error:lessonsError,syncing:lessonsSyncing,refetchLessons}=useLessons();
  const effectiveUser=previewStudent||userName;
  const {allProgress,loading,error,syncing:progressSyncing,lastSync,submitProgress,getProgress,refetch}=useProgressData(effectiveUser);
  const {users:registeredUsers,userMap,refetchUsers}=useRegisteredUsers(userName);
  const analytics=useAnalytics(lessons,allProgress,registeredUsers,userMap);

  useEffect(()=>{if(userName&&userName!=='訪客 (未登入)')registerUserOnLogin(userName);},[userName]);
  const isEmbedded = useMemo(() => {
    try { return window.self !== window.top; } catch (_) { return true; }
  }, []);
  useEffect(()=>{document.documentElement.classList.toggle('dark',isDark);
    localStorage.setItem(CONFIG.STORAGE.darkMode,isDark);localStorage.setItem('fc_dark_mode',isDark);},[isDark]);
  useEffect(()=>{
    const sync=e=>{if(e.key==='bio_revise_dark_mode')setIsDark(e.newValue==='true');};
    const onMsg=e=>{if(e.origin===window.location.origin&&e.data?.type==='hinhin-theme')setIsDark(Boolean(e.data.isDark));};
    window.addEventListener('storage',sync);
    window.addEventListener('message',onMsg);
    return()=>{window.removeEventListener('storage',sync);window.removeEventListener('message',onMsg);};
  },[]);
  useEffect(()=>{
    if(!userName){localStorage.removeItem(CONFIG.STORAGE.username);setIsGuest(false);setScreen('home');setPreviewStudent(null);}
    else localStorage.setItem(CONFIG.STORAGE.username,userName);
  },[userName]);
  useEffect(()=>{if(error)toast(`進度同步警告：${error}`,'warning',4000);},[error]);

  /* 教師畫面自動刷新 */
  useEffect(()=>{
    if(!isTeacher(userName))return;
    if(!['teacher_dashboard','teacher_lesson_report','teacher_student'].includes(screen))return;
    const t=setInterval(()=>{refetch();},CONFIG.TEACHER_REFRESH_MS);
    return ()=>clearInterval(t);
  },[screen,userName,refetch]);

  const previewMode=!!previewStudent;
  const currentIsAssignment=activeLesson&&!previewMode&&effectiveUser&&effectiveUser!=='訪客 (未登入)'
    &&!isTeacher(effectiveUser)&&isAssignedLesson(activeLesson)
    &&matchesTargetForm(activeLesson.targetForm,parseUserForm(effectiveUser));

  const Guard=({children})=>isTeacher(userName)?children:(
    <div className="glass-panel p-8 rounded-2xl shadow-xl text-center max-w-sm">
      <i className="fas fa-lock text-4xl text-red-500 mb-4"></i>
      <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-2">權限不足</h2>
      <button onClick={()=>setScreen('home')} className="bg-gray-600 text-white px-6 py-2 rounded-lg">返回</button></div>);

  return (<div className={`flipped-app min-h-screen transition-colors ${isDark?'dark bg-gray-900':'bg-gradient-to-br from-indigo-50 via-purple-50/30 to-blue-50'} flex items-start justify-center p-3 md:p-6 pt-4`}>
    {!isEmbedded && <button aria-label={isDark?'切換淺色模式':'切換深色模式'} aria-pressed={isDark} title={isDark?'切換淺色模式':'切換深色模式'} onClick={()=>setIsDark(d=>!d)}
      className="theme-toggle fixed top-4 right-4 z-[999] w-10 h-10 rounded-full bg-white dark:bg-gray-800 shadow-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-yellow-400 flex items-center justify-center">
      <i className={`fas ${isDark?'fa-sun':'fa-moon'} text-lg`}></i></button>}

    <AnimatePresence mode="wait">
      {screen==='home'&&(
        <motion.div key="home" initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-20}} className="w-full flex justify-center">
          <HomeScreen userName={effectiveUser} setUserName={setUserName} setIsGuest={setIsGuest}
            lessons={lessons} lessonsLoading={lessonsLoading} lessonsError={lessonsError} refetchLessons={refetchLessons}
            getProgress={getProgress} allProgress={allProgress}
            onOpenLesson={l=>{setActiveLesson(l);setScreen('lesson');}}
            onOpenTeacher={()=>{setDashTab('overview');setScreen('teacher_dashboard');}}
            onOpenStudents={()=>{setDashTab('students');setScreen('teacher_dashboard');}}
            onOpenAdmin={()=>setScreen('assignment_admin')}
            previewStudent={previewStudent} setPreviewStudent={setPreviewStudent}
            registeredUsers={registeredUsers} lessonsSyncing={lessonsSyncing} progressSyncing={progressSyncing}
            analytics={analytics}/>
        </motion.div>)}

      {screen==='lesson'&&activeLesson&&(
        <motion.div key="lesson" initial={{opacity:0,x:50}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-50}} className="w-full flex justify-center">
          <LessonPlayerScreen lesson={activeLesson} userName={effectiveUser}
            initialProgress={getProgress(activeLesson.id,effectiveUser)}
            onSaveProgress={(id,rec,opts)=>submitProgress(id,rec,opts)}
            onBack={()=>setScreen('home')} isAssignment={!!currentIsAssignment} previewMode={previewMode}/>
        </motion.div>)}

      {screen==='teacher_dashboard'&&(
        <motion.div key="tdash" initial={{opacity:0,x:50}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-50}} className="w-full flex justify-center">
          <Guard><TeacherDashboardScreen analytics={analytics} lessons={lessons} allProgress={allProgress}
            loading={loading||progressSyncing} lastSync={lastSync} initialTab={dashTab}
            onBack={()=>setScreen('home')}
            onRefresh={()=>{refetch();refetchUsers();refetchLessons();}}
            onViewLessonReport={l=>{setActiveLesson(l);setScreen('teacher_lesson_report');}}
            onViewStudent={n=>{setActiveStudent(n);setScreen('teacher_student');}}/></Guard>
        </motion.div>)}

      {screen==='teacher_lesson_report'&&activeLesson&&(
        <motion.div key="treport" initial={{opacity:0,x:50}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-50}} className="w-full flex justify-center">
          <Guard><TeacherLessonReportScreen lesson={activeLesson} analytics={analytics}
            onBack={()=>setScreen('teacher_dashboard')}
            onViewStudent={n=>{setActiveStudent(n);setScreen('teacher_student');}}/></Guard>
        </motion.div>)}

      {screen==='teacher_student'&&activeStudent&&(
        <motion.div key="tstudent" initial={{opacity:0,x:50}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-50}} className="w-full flex justify-center">
          <Guard><TeacherStudentDetailScreen studentName={activeStudent} analytics={analytics}
            onBack={()=>setScreen('teacher_dashboard')}
            onViewLessonReport={l=>{setActiveLesson(l);setScreen('teacher_lesson_report');}}/></Guard>
        </motion.div>)}

      {screen==='assignment_admin'&&(
        <motion.div key="aadmin" initial={{opacity:0,x:50}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-50}} className="w-full flex justify-center">
          <Guard><AssignmentAdminScreen userName={userName} onBack={()=>setScreen('home')}
            refetchLessons={refetchLessons} lessons={lessons} analytics={analytics}/></Guard>
        </motion.div>)}
    </AnimatePresence>
  </div>);
}

function Root(){return (<ToastProvider><FlippedClassroomApp/></ToastProvider>);}
ReactDOM.createRoot(document.getElementById('root')).render(<Root/>);

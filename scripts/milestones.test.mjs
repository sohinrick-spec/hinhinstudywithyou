import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import React from 'react';
import {createRoot} from 'react-dom/client';
import {renderToStaticMarkup} from 'react-dom/server';
import {transformSync} from '@babel/core';

// Exercise the same JSX fragments used by the virtual core and lazy arena.
const read=name=>fs.readFileSync('src/'+name,'utf8');
const section=(file,from,to)=>file.slice(file.indexOf(from),file.indexOf(to,file.indexOf(from)));
const ctx=vm.createContext({React,...React,crypto,TextEncoder,getAppSession_:()=>null,getGoogleCredential_:()=>null,
  sendMainApi_:async()=>({json:async()=>({questions:{}})})});
const code=[
  read('config.js'),read('answer-rules.js'),read('answer-log.js'),
  read('campaign-rules.js'),read('campaign.js'),
  section(read('utils.js'),'function formatText','function decodeJwtResponse'),
  section(read('utils.js'),'function getQuestionId','function shortenName'),
  section(read('utils.js'),'function shuffleArray','function safeDateStr'),
  section(read('utils.js'),'function getQuestionFingerprint','const CHAPTER_SIMULATIONS'),
  section(read('screens-result.js'),'function resolveOptions','const ReviewItem'),
  section(read('learning.js'),'function mergeCampaign','function useDailyLearning'),
  section(read('screens-home.js'),'function StudySheet','function StartScreen'),
  section(read('screens-home.js'),'const starterCatalog','function mountCatRoomPreview'),
  read('room-catalog.js'),read('room-shop.js'),read('exploration.js'),
  read('boss-art.jsx'),read('world-boss.jsx'),
  'globalThis.catalog=petRoomCatalog;'
].join('\n').replace(/^import .*$/gm,'').replace(/^export /gm,'');
vm.runInContext(transformSync(code,{babelrc:false,configFile:false,presets:['@babel/preset-react']}).code,ctx);
const render=(component,props)=>renderToStaticMarkup(React.createElement(component,props));
const raidTools={Report:ctx.QuestionReport,Feedback:ctx.OptionFeedback,logAnswer:ctx.recordAnswer,flush:ctx.flushAnswers};
const titles=ctx.titleCollection({wins:10},200,4,'hunter');

test('profile shows concrete unlock progress and equipped humorous title',()=>{
  const html=render(ctx.TitleGallery,{titles,learning:{}});
  assert.match(html,/病原體黑名單常客/);
  assert.match(html,/展示中 · 自選/);
  assert.match(html,/MC 答啱題數/);
  assert.match(html,/未解鎖/);
});

test('all owned species have art, five stages and a working room and wardrobe',()=>{
  const routes=new Set();
  assert.equal(ctx.catalog.length,31);
  for (const pet of ctx.catalog) {
    assert.equal(pet.rightFacing,true);
    const form=ctx.companionForm(pet.art,100,{streak:7,wins:3,mastered:Array.from({length:20},(_,i)=>i)});
    routes.add(form.route);
    assert.equal(form.equipped,5);
    const html=render(ctx.EvolutionSheet,{pet:{...pet,peak:100},form,options:ctx.roomOptions({room:{season:{value:1}}}),learning:{}});
    assert.ok(html.includes(form.line+'守護者'));
    assert.match(html,/pet-wings/);
    assert.match(html,/pet-crown/);
    assert.match(html,/charm-(spring|summer|autumn|winter)\.webp/);
    assert.ok(fs.existsSync('src/cat-room-art/'+pet.art+'.png'));
    assert.ok(html.includes('src/cat-room-art/'+pet.art+'.png'));
  }
  assert.equal(routes.size,3);
});

test('raid thresholds, Sunday crown, review options, rank title and seven monster designs render',()=>{
  const sunday=Date.parse('2026-12-20T00:00Z')/86400000;
  const board={day:sunday,form:1,players:1,leaders:[{name:'Ada',badge:'hunter',rank:1,damage:3}]};
  assert.equal(ctx.bossPhase(null),0);
  for (const [hp,phase] of [[1000,0],[751,0],[750,1],[501,1],[500,2],[251,2],[250,3],[1,3]]) {
    assert.equal(ctx.bossPhase(hp),phase);
    const html=render(ctx.RaidField,{board:{...board,hp}});
    assert.match(html,new RegExp('phase-'+phase));
    assert.match(html,/星冕/);
  }
  assert.ok(!render(ctx.RaidField,{board:{...board,day:sunday+1,hp:1}}).includes('星冕'));
  const journal=render(ctx.RaidJournal,{board,titles,display:s=>s});
  assert.match(journal,/病原體黑名單常客/);
  const html=render(ctx.RaidReview,{...raidTools,format:s=>s,mistakes:[{id:'a',choice:0,answer:2}],
    questions:new Map([['a',{question:'Test',options:['A1','','C3'],explanation:'Explanation'}]])});
  assert.match(html,/A × 你的選擇/);
  assert.match(html,/C ✓ 正解/);
  assert.match(html,/Explanation/);
  const art=new Set();
  for (let i=0;i<7;i++) for (let phase=0;phase<4;phase++) {
    let pixels=0;
    ctx.paintMonster({clearRect(){},fillRect(...args){assert.ok(args.every(Number.isFinite));pixels++}},i,phase,0,true);
    assert.ok(pixels>100);
    art.add(pixels);
  }
  assert.ok(art.size>7);
  const shell=render(ctx.WorldBoss,{...raidTools,ready:true,titles,questions:new Map(),onProgress(){},post:async()=>({}),display:s=>s,format:s=>s,openImage(){},zoom:{current:null},play(){}});
  assert.match(shell,/正在同步全校戰況/);
});

function createMiniDom() {
  const makeStyle=()=>{
    const store={};
    return new Proxy(store,{
      set(t,k,v){t[k]=v;return true;},
      get(t,k){return k==='setProperty'?(p,v)=>{t[p]=v;}:t[k]??'';}
    });
  };
  class Node {
    constructor(nodeType,nodeName) {
      this.nodeType=nodeType;this.nodeName=nodeName;this.childNodes=[];this.parentNode=null;
      this.ownerDocument=doc;
    }
    get firstChild(){return this.childNodes[0]??null;}
    get nextSibling(){
      if (!this.parentNode) return null;
      const list=this.parentNode.childNodes;
      return list[list.indexOf(this)+1]??null;
    }
    appendChild(child){return this.insertBefore(child,null);}
    insertBefore(child,ref){
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode=this;
      if (!ref) this.childNodes.push(child);
      else {
        const idx=this.childNodes.indexOf(ref);
        this.childNodes.splice(idx<0?this.childNodes.length:idx,0,child);
      }
      if (child.tagName==='IMG') imgMountLog.push({src:child.src,display:child.style.display,parentClass:this._className});
      return child;
    }
    removeChild(child){
      const idx=this.childNodes.indexOf(child);
      if (idx>=0) this.childNodes.splice(idx,1);
      child.parentNode=null;
      return child;
    }
  }
  class Elem extends Node {
    constructor(tag){
      super(1,tag.toUpperCase());
      this.tagName=this.nodeName;
      this.attrs={};
      this.listeners={};
      this.style=makeStyle();
      this._className='';
    }
    scrollIntoView(){}
    getContext(){return new Proxy({},{get:()=>()=>{}});}
    get className(){return this._className;}
    set className(v){
      this._className=String(v);
      this.attrs.class=this._className;
      if (this._className.includes('raid-img-wrap')) classLog.push(this._className);
    }
    setAttribute(k,v){
      this.attrs[k]=String(v);
      if (k==='class') this.className=v;
      else if (k==='src') this.src=String(v);
    }
    removeAttribute(k){
      delete this.attrs[k];
      if (k==='class') this._className='';
      else if (k==='src') delete this.src;
    }
    addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);}
    removeEventListener(type,fn){
      if (!this.listeners[type]) return;
      this.listeners[type]=this.listeners[type].filter(f=>f!==fn);
    }
    dispatch(type,event={}){
      const ev={type,target:this,currentTarget:this,bubbles:true,cancelable:true,defaultPrevented:false,
        preventDefault(){this.defaultPrevented=true;},stopPropagation(){this._stopped=true;},...event};
      for (let node=this;node && !ev._stopped;node=node.parentNode) {
        ev.currentTarget=node;
        for (const fn of [...(node.listeners?.[type]||[])]) fn(ev);
      }
    }
    querySelectorAll(tag){
      const out=[];
      const walk=n=>{
        for (const c of n.childNodes) {
          if (c.nodeType===1 && (c.tagName===tag.toUpperCase() || c._className.split(' ').includes(tag.replace(/^\./,'')))) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel){return this.querySelectorAll(sel)[0]??null;}
  }
  class Text extends Node {
    constructor(text){super(3,'#text');this.nodeValue=String(text);}
    set textContent(v){this.nodeValue=String(v);}
    get textContent(){return this.nodeValue;}
  }
  const classLog=[], imgMountLog=[];
  const doc={
    createElement:tag=>new Elem(tag),
    createElementNS:(_ns,tag)=>new Elem(tag),
    createTextNode:text=>new Text(text),
    querySelector:()=>null,
    addEventListener(){},removeEventListener(){},
    defaultView:globalThis,
    hidden:false
  };
  const rootEl=new Elem('div');
  doc.body=rootEl;
  doc.documentElement=rootEl;
  return {doc,rootEl,classLog,imgMountLog,HTMLElement:Elem};
}

test('RaidImage and WorldBoss never show previous question image or loaded state when switching ce0033 to dse1435',async()=>{
  const brainUrl='https://raw.githubusercontent.com/sohinrick-spec/hinhinstudywithyou/main/assets/past-paper-mcq/c2ab31c63fd056871f7f8a20.webp';
  const legUrl='https://i.imgur.com/dse1435-leg.png';
  const {doc,rootEl,classLog,imgMountLog}=createMiniDom();
  const prevDoc=globalThis.document, prevWin=globalThis.window, prevIframe=globalThis.HTMLIFrameElement, prevAct=globalThis.IS_REACT_ACT_ENVIRONMENT, prevImg=globalThis.Image;
  globalThis.document=doc;
  globalThis.window=globalThis;
  globalThis.HTMLIFrameElement=class {};
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  globalThis.Image=class { set referrerPolicy(_){} set decoding(_){} set src(_){} };
  ctx.document=doc;
  ctx.window={matchMedia:()=>({matches:false}),requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{}};
  ctx.Image=globalThis.Image;
  ctx.setInterval=()=>1;
  ctx.clearInterval=()=>{};
  ctx.queueMicrotask=queueMicrotask;
  const root=createRoot(rootEl);
  try {
    const now=Date.now();
    const baseBoard={day:1,reset:now+3600000,hp:1000,maxHp:1000,lives:20,damage:0,turns:0,form:0,players:1,leaders:[],queueSize:5};
    const q1={token:'tok-ce0033',id:'pastpaper_16_ce0033',text:'橫膈膜的活動受哪部分控制？(0033)',image:brainUrl,expires:now+60000,options:[{index:0,text:'1'},{index:1,text:'2'}]};
    const q2={token:'tok-dse1435',id:'mcq_ch17_dse1435',text:'左腳哪些肌肉是屈肌？',image:legUrl,expires:now+60000,options:[{index:0,text:'3和4'},{index:1,text:'1和3'}]};
    let call=0;
    const post=async({command})=>{
      call++;
      if (command==='status') return {...baseBoard,now,question:q1};
      return {...baseBoard,now:now+1000,turns:1,hp:999,damage:1,feedback:{token:'tok-ce0033',id:'pastpaper_16_ce0033',correct:true},question:q2};
    };
    await React.act(async()=>{
      root.render(React.createElement(ctx.WorldBoss,{...raidTools,ready:true,titles,questions:new Map(),onProgress(){},post,display:s=>s,format:s=>s,openImage(){},zoom:{current:null},play(){}}));
    });
    const reportButton=()=>rootEl.querySelectorAll('button').filter(b=>b.textContent==='回報此題');
    assert.equal(reportButton().length,1);
    const firstReport=reportButton()[0];
    const img1=rootEl.querySelector('img');
    assert.equal(img1.src,'./assets/past-paper-mcq/c2ab31c63fd056871f7f8a20.webp','same-origin copy loads first');
    assert.equal(img1.style.display,'none');
    await React.act(async()=>{img1.dispatch('load');});
    assert.equal(img1.style.display,'');

    classLog.length=0;
    imgMountLog.length=0;
    const choiceBtn=rootEl.querySelector('.raid-choices').querySelector('button');
    await React.act(async()=>{choiceBtn.dispatch('click');});

    assert.equal(reportButton().length,1,'previous report button must leave the DOM on advance');
    assert.notEqual(reportButton()[0],firstReport);
    const imgs=rootEl.querySelectorAll('img');
    assert.equal(imgs.length,1);
    assert.equal(imgs[0].src,legUrl);
    assert.ok(!imgs.some(i=>i.src===brainUrl),'brain image URL must not remain in DOM');
    assert.equal(imgs[0].style.display,'none','new question image must stay hidden before onLoad');
    assert.ok(!classLog.some(c=>c.includes('loaded')),'RaidImage must never commit loaded state for dse1435 before onLoad');
    assert.ok(!imgMountLog.some(m=>m.display!=='none'||m.parentClass.includes('loaded')),'new img must never mount visible or inside loaded wrapper before onLoad');
    assert.ok(rootEl.querySelector('.raid-img-state'),'loading state must be shown while dse1435 image loads');

    await React.act(async()=>{imgs[0].dispatch('load');});
    assert.equal(imgs[0].style.display,'');
    assert.equal(call,2);

    // Direct RaidImage rerender without key change + candidate fallback + manual retry
    await React.act(async()=>{
      root.render(React.createElement(ctx.RaidImage,{src:brainUrl,alt:'brain'}));
    });
    const direct1=rootEl.querySelector('img');
    await React.act(async()=>{direct1.dispatch('load');});
    assert.equal(direct1.style.display,'');
    imgMountLog.length=0;
    await React.act(async()=>{
      root.render(React.createElement(ctx.RaidImage,{src:legUrl,alt:'leg'}));
    });
    const direct2=rootEl.querySelector('img');
    assert.equal(direct2.src,legUrl);
    assert.equal(direct2.style.display,'none');
    assert.equal(rootEl.querySelector('.raid-img-wrap').className,'raid-img-wrap loading');
    assert.ok(!imgMountLog.some(m=>m.display!=='none'));
    for (let i=0;i<3;i++) {
      await React.act(async()=>{rootEl.querySelector('img').dispatch('error');});
    }
    const retryBtn=rootEl.querySelector('.raid-img-retry');
    assert.ok(retryBtn,'retry button must appear after all candidates fail');
    await React.act(async()=>{retryBtn.dispatch('click');});
    assert.equal(rootEl.querySelector('img').src,legUrl+'?_m=1');
    assert.equal(rootEl.querySelector('img').style.display,'none');
  } finally {
    try { await React.act(async()=>{root.unmount();}); } catch {}
    globalThis.document=prevDoc;
    globalThis.window=prevWin;
    globalThis.HTMLIFrameElement=prevIframe;
    globalThis.IS_REACT_ACT_ENVIRONMENT=prevAct;
    globalThis.Image=prevImg;
  }
});

test('100 distinct monsters, legacy forms, Sunday frames and cutover agree with Apps Script',()=>{
  const backend=vm.createContext({});
  vm.runInContext(fs.readFileSync('backend/WorldBoss.gs','utf8'),backend);
  const day=backend.bossDay_(Date.parse('2026-12-19T05:00:00+08:00'));
  assert.equal(vm.runInContext('monsters.length',ctx),100);
  assert.equal(vm.runInContext('new Set(monsters.map(m=>m[0])).size',ctx),100);
  for (let i=-20;i<=101;i++) {
    const expected=i<0?(day+i)%7:i%100;
    assert.equal(backend.formOfDay_(day+i),expected);
    assert.equal(vm.runInContext('formOfDay('+(day+i)+')',ctx),expected);
  }
  const canvas={clearRect(){},fillRect(){}};
  for(let n=0;n<100;n++) for(let p=0;p<4;p++) ctx.paintNewMonster(canvas,n,p,1,true);
  const m=ctx.mergeMerits({forms:[0,2]},ctx.campaignMerits({stars:{1:3,100:1}}));
  assert.deepEqual([...m.legacyForms],[0,2]);
  assert.deepEqual([...ctx.mergeMerits(m,m).forms],[0,99]);
  const progress=ctx.mergeCampaign({stars:{1:3,2:1}},{stars:{1:1,2:2,3:2}});
  assert.equal(progress.totalStars,7);
  assert.equal(progress.cleared,3);
});

test('all 100 stages can be won and lost with the real bank, retries exclude previous content unless the chapter is exhausted',()=>{
  const pool=JSON.parse(fs.readFileSync('assets/past-paper-mcq/questions.json','utf8'));
  const history=pool.slice(0,20).map(q=>({id:q.id,category:q.category,correct:false}));
  for (let w=0;w<10;w++) {
    const goals=new Set();
    for(let j=1;j<=10;j++){
      const l=ctx.campaignLevel(w*10+j);
      goals.add(l.kind);
      if (j===10) assert.equal(l.kind,'elite');
      const qs=ctx.campaignDraw(l,pool,{},history,[]);
      if (l.kind==='weakpoint') {
        const available=ctx.deduplicateQuestions(pool.filter(q=>ctx.isQuestionComplete(q)&&ctx.campaignLocal(l,q.category)&&!history.some(h=>h.id===q.id)));
        assert.equal(qs.filter(q=>ctx.campaignLocal(l,q.category)).length,Math.min(l.count,available.length));
      }
      const second=ctx.campaignDraw(l,pool,{},history,qs);
      assert.equal(qs.length,l.count);
      assert.equal(new Set(second.map(ctx.getQuestionFingerprint)).size,l.count);
      if (l.n===83) {
        assert.equal(second.filter(q=>ctx.campaignLocal(l,q.category)).length,10);
        assert.ok(second.every(q=>ctx.campaignLocal(l,q.category)||ctx.campaignLocal({w:8},q.category)));
      } else assert.equal(new Set([...qs,...second].map(ctx.getQuestionFingerprint)).size,l.count*2);
      assert.ok(qs.every(q=>!history.some(h=>h.id===q.id)));
      for(const ok of [true,false]) {
        let s=ctx.campaignInitial(l);
        for(const q of qs) {
          const qualifies=l.kind==='weakpoint'?ctx.campaignLocal(l,q.category):l.kind!=='collect'||ctx.campaignDiagram(q);
          s=ctx.campaignStep(l,s,ok,qualifies,100);
          if (s.done) break;
        }
        assert.equal(s.done,true);
        assert.equal(s.stars,ok?3:0,'stage '+l.n);
      }
    }
    assert.equal(goals.size,10);
  }
});

test('play all ten objective types through the actual answer, explanation and settlement buttons',async()=>{
  const {doc,rootEl}=createMiniDom();
  const before={document:globalThis.document,window:globalThis.window,HTMLIFrameElement:globalThis.HTMLIFrameElement,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
  Object.assign(globalThis,{document:doc,window:globalThis,HTMLIFrameElement:class {},IS_REACT_ACT_ENVIRONMENT:true});
  Object.assign(ctx,{document:doc,window:{matchMedia:()=>({matches:true}),scrollTo(){}},setInterval:()=>1,clearInterval(){},
    readLearning:()=>({}),hkDay:()=>'2026-12-18',api:{fetchFlashcards:async()=>({cards:Array.from({length:5},(_,i)=>({term:'term'+i,definition:'definition'}))})}});
  const root=createRoot(rootEl);
  const click=async b=>React.act(async()=>{assert.ok(b);b.dispatch('click');});
  try {
    for(let n=1;n<=10;n++) for(const correct of [true,false]) {
      const l=ctx.campaignLevel(n);
      const questions=Array.from({length:l.count},(_,i)=>({id:String(i),category:'Ch.2 細胞',question:'Q'+i,
        options:['A','B'],correctIndex:0,explanation:'Explanation',explanation_img:'assets/test.png'}));
      let saved=null,answers=0;
      await React.act(async()=>root.render(React.createElement(ctx.CampaignBattle,{key:n+String(correct),level:l,questions,
        saveCampaign:p=>{saved=p;},onAnswer:(_,ok)=>{answers++;assert.equal(ok,correct);}})));
      if (l.kind==='awaken') for(let i=0;i<10;i++) await click(rootEl.querySelector('.quest-go'));
      for(let i=0;i<l.count && !rootEl.querySelector('.quest-stars');i++){
        await click(rootEl.querySelector('.raid-choices').querySelectorAll('button')[correct?0:1]);
        if (!correct) assert.ok(rootEl.querySelector('p'));
        await click(rootEl.querySelector('.quest-go'));
      }
      assert.ok(rootEl.querySelector('.quest-stars'),l.kind);
      assert.ok(answers>0);
      assert.equal(saved?.stars[n]||0,correct?3:0);
    }
  } finally {
    await React.act(async()=>root.unmount());
    Object.assign(globalThis,before);
  }
});

test('campaign skills match objectives and stars require perfect answers and time',()=>{
  const levels=Array.from({length:100},(_,i)=>ctx.campaignLevel(i+1));
  for (const [skill,kinds] of Object.entries({venom:['combo','survive','elite'],frenzy:['timed'],shield:['damage','awaken','elite'],regen:['damage','awaken','elite']})) {
    assert.deepEqual(new Set(levels.filter(l=>l.skill===skill).map(l=>l.kind)),new Set(kinds));
  }
  assert.deepEqual(levels.filter(l=>l.kind==='elite'&&l.w>1).slice(0,4).map(l=>l.skill),['shield','regen','venom','fog']);
  const grade=(l,answers,time)=>answers.reduce((s,a)=>ctx.campaignStep(l,s,a,true,time),ctx.campaignInitial(l)).stars;
  const timed=levels[4];
  assert.equal(grade(timed,[false,true,true,true,true],240),1);
  assert.equal(grade(timed,Array(4).fill(true),72),3);
  assert.equal(grade(timed,Array(4).fill(true),71),2);
  assert.equal(grade(levels[5],Array(7).fill(true).concat(false),240),2);
  assert.equal(grade(levels[5],Array(6).fill(true).concat(false,false),240),1);
});

test('weakpoint fills only from neighbours and avoids impossible targets',()=>{
  const pool=JSON.parse(fs.readFileSync('assets/past-paper-mcq/questions.json','utf8'));
  const l=ctx.campaignLevel(7);
  const main=ctx.campaignDraw(l,pool,{},[],[]).slice(0,l.target);
  const rest=pool.filter(q=>!ctx.campaignLocal(l,q.category));
  const draw=ctx.campaignDraw(l,main.concat(rest),{},[],[]);
  assert.equal(draw.length,l.count);
  assert.equal(draw.filter(q=>ctx.campaignLocal(l,q.category)).length,l.target);
  assert.ok(draw.every(q=>main.includes(q)||ctx.campaignLocal({w:2},q.category)));
  assert.equal(ctx.campaignDraw(l,rest,{},[],[]).length,0);
});

test('campaign ticket failures show the real reason and sync map locks from cloud stars',async()=>{
  const {doc,rootEl}=createMiniDom();
  const textOf=n=>n.nodeType===3?String(n.nodeValue??''):[n._text||'',n.textContent||'',...(n.childNodes||[]).map(textOf)].join('');
  const before={document:globalThis.document,window:globalThis.window,HTMLIFrameElement:globalThis.HTMLIFrameElement,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
  Object.assign(globalThis,{document:doc,window:globalThis,HTMLIFrameElement:class {},IS_REACT_ACT_ENVIRONMENT:true});
  Object.assign(ctx,{document:doc,window:{matchMedia:()=>({matches:true}),scrollTo(){}},setInterval:()=>1,clearInterval(){}});
  const root=createRoot(rootEl);
  const click=async b=>React.act(async()=>{assert.ok(b);b.dispatch('click');});
  try {
    const l=ctx.campaignLevel(6);
    const questions=Array.from({length:l.count},(_,i)=>({id:'q'+i,category:'Ch.2 細胞',question:'Q'+i,options:['A','B'],correctIndex:0}));
    ctx.postCheckedMainApi_=async payload=>{
      if (payload.action==='campaign_start') {
        const err=new Error('關卡未解鎖（雲端紀錄已通關至第 1 關）');
        err.serverRejected=true;
        throw err;
      }
      return {result:'success',room:{campaignStars:{1:3}}};
    };
    const flush=()=>React.act(async()=>{for(let i=0;i<6;i++) await Promise.resolve();});
    await React.act(async()=>root.render(React.createElement(ctx.CampaignBattle,{key:'reject',level:l,questions,
      account:'4A01 Test',saveCampaign(){},onAnswer(){},retry(){},next(){},back(){},refreshWallet(){}})));
    await flush();
    assert.ok(textOf(rootEl).includes('未能取得挑戰票'),textOf(rootEl));
    assert.ok(textOf(rootEl).includes('雲端紀錄已通關至第 1 關'),textOf(rootEl));
    assert.ok(!textOf(rootEl).includes('BOSS 逃走咗'));

    ctx.postCheckedMainApi_=async()=>{ throw new Error('網絡中斷'); };
    await React.act(async()=>root.render(React.createElement(ctx.CampaignBattle,{key:'transient',level:l,questions,
      account:'4A01 Test',saveCampaign(){},onAnswer(){},retry(){},next(){},back(){},refreshWallet(){}})));
    await flush();
    for (let i=0;i<l.count;i++) {
      await click(rootEl.querySelector('.raid-choices').querySelectorAll('button')[0]);
      await click(rootEl.querySelector('.quest-go'));
    }
    await flush();
    assert.ok(textOf(rootEl).includes('未能取得挑戰票'),textOf(rootEl));
    assert.ok(textOf(rootEl).includes('網絡中斷'),textOf(rootEl));
    assert.ok(!textOf(rootEl).includes('BOSS 逃走咗'));

    ctx.postCheckedMainApi_=async()=>({result:'success',room:{campaignStars:{1:3}}});
    await React.act(async()=>root.render(React.createElement(ctx.Campaign,{key:'map',initial:null,
      progress:{cleared:5,totalStars:15,stars:{1:3,2:3,3:3,4:3,5:3}},teacher:false,account:'4A01 Test',
      pool:questions,book:{},history:[],saveCampaign(){},onAnswer(){},onExit(){},refreshWallet(){}})));
    await flush();
    assert.ok(textOf(rootEl).includes('雲端紀錄已通關至第 1 關'),textOf(rootEl));
    const stage6=rootEl.querySelector('.quest-world').querySelectorAll('button')[5];
    assert.ok(stage6.disabled || 'disabled' in stage6.attrs);
  } finally {
    await React.act(async()=>root.unmount());
    Object.assign(globalThis,before);
  }
});

test('Campaign forwards onAnswer into CampaignBattle when starting a stage',async()=>{
  const {doc,rootEl}=createMiniDom();
  const before={document:globalThis.document,window:globalThis.window,HTMLIFrameElement:globalThis.HTMLIFrameElement,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
  Object.assign(globalThis,{document:doc,window:globalThis,HTMLIFrameElement:class {},IS_REACT_ACT_ENVIRONMENT:true});
  Object.assign(ctx,{document:doc,window:{matchMedia:()=>({matches:true}),scrollTo(){}},setInterval:()=>1,clearInterval(){}});
  const root=createRoot(rootEl);
  try {
    const l=ctx.campaignLevel(1);
    const questions=Array.from({length:l.count},(_,i)=>({id:'c'+i,category:'Ch.2 細胞',question:'CQ'+i,options:['A','B'],correctIndex:0}));
    const answers=[];
    await React.act(async()=>root.render(React.createElement(ctx.Campaign,{key:'run',initial:1,
      progress:{cleared:0,totalStars:0,stars:{}},teacher:false,account:'',
      pool:questions,book:{},history:[],saveCampaign(){},onAnswer:(q,ok)=>answers.push([q.id,ok]),onExit(){},refreshWallet(){}})));
    const firstBtn=rootEl.querySelector('.raid-choices')?.querySelectorAll('button')[0];
    assert.ok(firstBtn);
    await React.act(async()=>{firstBtn.dispatch('click');});
    assert.equal(answers.length,1);
    assert.equal(answers[0][1],true);
    assert.ok(questions.some(q=>q.id===answers[0][0]));
  } finally {
    await React.act(async()=>root.unmount());
    Object.assign(globalThis,before);
  }
});

test('300 distinct room decorations, valid traditional labels, slots and matching compressed artwork',()=>{
  const items=vm.runInContext('roomCatalog',ctx);
  const dir='src/cat-room-art/room/';
  assert.equal(items.length,300);
  assert.equal(new Set(items.map(x=>x.id)).size,300);
  assert.deepEqual(new Set(fs.readdirSync(dir).filter(f=>!f.startsWith('.'))),new Set(items.map(x=>x.id+'.webp')));
  assert.equal(items.filter(x=>x.slot==='window').length,33);
  assert.equal(items.filter(x=>!x.price).length,4);
  for(const {id,name,slot,price} of items) {
    assert.match(name,/\p{Script=Han}/u);
    assert.match(slot,/^(window|wall|hanging|rug|left\/right|small|plant|wallpaper)$/);
    assert.ok(Number.isInteger(price)&&price>=0&&price<=800);
    const bytes=fs.readFileSync(dir+id+'.webp');
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
    const type=bytes.toString('ascii',12,16);
    assert.ok(['VP8X','VP8 '].includes(type));
    const size=type==='VP8X'?[bytes.readUIntLE(24,3)+1,bytes.readUIntLE(27,3)+1]:
      [bytes.readUInt16LE(26)&16383,bytes.readUInt16LE(28)&16383];
    assert.ok(Math.max(...size)<=256,id);
  }
  assert.equal(items.find(x=>x.id==='owl-lamp').name,'貓頭鷹燈');
  assert.equal(items.find(x=>x.id==='lion-dance').slot,'wall');
  assert.equal(items.find(x=>x.id==='microscope').slot,'left/right');
});

test('room migration retains legacy indices, season overrides, starter kit and blank slots',()=>{
  const old={room:{view:{value:2},wall:{value:3},season:{value:1},plant:{value:2},floor:{value:1}}};
  const now=Date.parse('2026-12-18T04:00Z');
  const options=ctx.roomOptions(old,{},now);
  assert.deepEqual({...options},{window:'window-star',wall:'wall-clock',hanging:'charm-winter',plant:'plant-flower',
    left:null,right:null,small:'pet-bed',rug:'rug-stripe',wallpaper:null});
  const pet={roomOwned:['sofa'],roomLayout:{left:'sofa',right:'sofa',hanging:null,wallpaper:'wallpaper-polka'}};
  const next=ctx.roomOptions(old,pet,now);
  assert.equal(next.hanging,null);
  assert.equal(next.wallpaper,null);
  assert.equal(next.left,'sofa');
  assert.equal(next.right,'sofa');
  assert.equal(old.room.season.value,1);
  assert.equal(Object.values(ctx.roomOptions({})).filter(Boolean).length,4);
  const empty=ctx.roomOptions({room:{view:{value:null},floor:{value:null},plant:{value:0}}},{roomLayout:{small:null}});
  assert.ok(Object.values(empty).every(x=>x===null));
  assert.ok(ctx.roomAccess({decorations:['A','B']},{}).has('plant-flower'));
});

test('HK Monday specials, seasonal availability, bilingual search and price order',()=>{
  const cal=s=>ctx.roomCalendar(Date.parse(s));
  const sunday=cal('2027-01-03T15:59:59Z'), monday=cal('2027-01-03T16:00:00Z');
  assert.deepEqual(sunday.deals,cal('2026-12-28T03:00:00Z').deals);
  assert.notDeepEqual(monday.deals,sunday.deals);
  const owned=new Set(['sofa']);
  const list=(query='',filter='all',order='low')=>ctx.roomResults(monday,owned,'',query,filter,order);
  assert.equal(list('SOFA','owned')[0].name,'梳化');
  assert.equal(list('顯微鏡')[0].id,'microscope');
  assert.equal(list('snowman').length,0);
  owned.add('snowman');
  assert.equal(list('snowman').length,1);
  assert.equal(list('snowman','new').length,0);
  assert.equal(list('','sale').length,3);
  const prices=Array.from(list('','all','high'),x=>ctx.roomPrice(x,monday));
  assert.deepEqual(prices,[...prices].sort((a,b)=>b-a));
  for(let week=0;week<55;week++) {
    const c=ctx.roomCalendar(Date.UTC(2026,0,5+week*7));
    assert.equal(new Set(c.deals).size,3);
    for (const id of c.deals) {
      const item=vm.runInContext('roomById',ctx).get(id);
      assert.ok(item.price && !vm.runInContext('roomMonths',ctx)[id]);
      assert.equal(ctx.roomPrice(item,c),Math.round(item.price*.8));
    }
  }
});

test('DailyLearningCard shows all three quests and ResultScreen renders cheatReport notice',()=>{
  const uiCtx=vm.createContext({
    React,...React,window:{addEventListener(){},removeEventListener(){}},
    getHKDateString:()=>'2026-12-20',safeDateStr:()=>'',formatText:s=>s,chapterSettings:()=>null,
    questionConcept:()=>({key:''}),confidenceLabel:()=>'',OptionFeedback:()=>null,LoadingImage:()=>null,
    QuestionReport:()=>null,getSimulationsForCategory:()=>[],StudyIcon:()=>null,
    MotionDiv:'div',AnimatePresence:({children})=>children,motion:{div:'div',button:'button'},
    calculateBattlePoint:()=>0,findUser:()=>null,computeRankings:()=>({daily:[],weeklyRank:[]}),
    ReviewActions:()=>null,LeaderboardTable:()=>null,
    formatTime:()=>'10s',formatScoreTime:()=>'10s',confetti:()=>{},localStorage:{getItem:()=>null,setItem(){}},CONFIG:{DAILY_CHALLENGE_COUNT:60}
  });
  const uiCode=[
    section(read('learning.js'),'function hkDay','function useDailyLearning'),
    section(read('learning.js'),'function DailyRewardNotice','function confidenceLabel'),
    read('screens-result.js')
  ].join('\n');
  vm.runInContext(transformSync(uiCode,{babelrc:false,configFile:false,presets:['@babel/preset-react']}).code,uiCtx);

  const cardHtml=render(uiCtx.DailyLearningCard,{
    plan:{questions:[{id:'q1'}],due:1,weak:0,done:false,streak:2},
    signedIn:true,study:true,toggle(){},start(){},resume(){},discard(){},refresh(){},
    claimExtra:async()=>({result:'success'}),
    challenge:{day:uiCtx.hkDay(),completedQuestions:60,hadPerfect:false,wrongReviewed:5,
      quests:{quest_60q:true,quest_perfect:false,quest_10wrong:false}}
  });
  assert.match(cardHtml,/今日完成 60 題/);
  assert.match(cardHtml,/任一測驗達 100% 正確率/);
  assert.match(cardHtml,/到期錯題重溫答對 5 題/);
  assert.match(cardHtml,/5\/5/);
  assert.match(cardHtml,/已領取/);
  assert.match(cardHtml,/領取/);

  const resHtml=render(uiCtx.ResultScreen,{
    results:[{detail:{id:'q1',question:'Q',options:['A','B'],correctIndex:0},isCorrect:true,userSelectedIndex:0}],
    pool:[],onSimilar(){},onCards(){},onRestart(){},totalTime:1000,leaderboardData:null,
    userName:'4A01 Ada',loadingRank:false,isGuest:false,pendingSubmitCount:0,
    cheatReport:{isSuspicious:true,reasons:['平均每題作答時間過短（< 1.0 秒）']}
  });
  assert.match(resHtml,/本次練習未記入成績、金幣及排行榜/);
  assert.match(resHtml,/平均每題作答時間過短/);
});

test('QuestionScopeSelector lists E3 and StatsScreen renders weak E3 drill action',()=>{
  const ssrCtx=vm.createContext({
    React,...React,
    CONFIG:{ELECTIVES:['E1','E2','E3','E4'],WRONG_BOOK_MASTERY_THRESHOLD:5,LEVEL:{baseXp:40,increment:20,maxLevel:100}},
    ALL_CHAPTERS:[2,3],ERROR_TAGS:[],SPACED_REP_DAYS:7,
    ALL_CH_FILTER:null,LEVEL_TITLES:[{min:1,name:'新手'}],
    MotionDiv:'div',AnimatePresence:({children})=>children,motion:{div:'div',button:'button'},
    useToast:()=>()=>{},isTeacher:()=>false,shortenName:n=>n,
    getStudentRecords:(r)=>r,parseScoreTotal:(r)=>({score:Number(r[2]),total:Number(r[3])}),
    extractRecordDateStr:(r)=>r[7],getHKDateString:()=>'2026-12-20',
    calculateActiveStreak:()=>1,findUser:()=>({totalQuestions:10}),getLevelInfo:()=>({level:1,title:'Lv.1'}),
    computeChapterStats:()=>[{chapter:'E3',chapterNum:null,accuracy:40,total:10,attempts:2,reliability:'medium',confidenceScore:2}],
    computeDailyBestBattle:()=>[],getSimulationsForCategory:()=>[],
    KPICard:()=>null,DonutChart:()=>null,ChapterMasteryGrid:()=>null,LineChart:()=>null,StudyIcon:()=>null,ActivityCalendar:()=>null,
    formatScopeShort:s=>s
  });
  const code=[
    section(read('screens-home.js'),'function QuestionScopeSelector','function StudySheet'),
    section(read('components.js'),'function PlayerAvatar','const LeaderboardTable'),
    section(read('screens-practice.js'),'function StatsScreen','function LeaderboardScreen')
  ].join('\n');
  vm.runInContext(transformSync(code,{babelrc:false,configFile:false,presets:['@babel/preset-react']}).code,ssrCtx);

  const scopeHtml=render(ssrCtx.QuestionScopeSelector,{
    settings:{enableCore:true,selectedChapters:[2],enableElective:true,selectedElectives:['E3']},
    setSettings(){}
  });
  assert.match(scopeHtml,/E1, E2, E3, E4/);
  assert.match(scopeHtml,/>E3</);

  const statsHtml=render(ssrCtx.StatsScreen,{
    onBack(){},userName:'4A01 Ada',leaderboardData:{records:[['','4A01 Ada',2,5,1000,40,'20mc','2026-12-20','E3']],users:[]},
    wrongBookCount:0,wrongBook:{},onPracticeChapters(){},onShowWrongBook(){}
  });
  assert.match(statsHtml,/<hinhin-avatar name="4A01 Ada"/);
  assert.match(statsHtml,/立即特訓 E3/);
  assert.match(statsHtml,/title="特訓 E3"/);
});

test('HD 1536x256 sprites, evolution PNGs, and stage/species anchors render without SVG',()=>{
  for (const pet of ctx.catalog) {
    const buf=fs.readFileSync('src/cat-room-art/'+pet.art+'.png');
    assert.equal(buf.readUInt32BE(16),1536,pet.art+' width');
    assert.equal(buf.readUInt32BE(20),256,pet.art+' height');
  }
  for (const route of ['leaf','tide','star']) {
    for (let stage=1;stage<=5;stage++) {
      if (stage>=2) assert.ok(fs.existsSync(`src/cat-room-art/evolution/${route}-stage${stage}-headpiece.png`));
      if (stage>=3) assert.ok(fs.existsSync(`src/cat-room-art/evolution/${route}-stage${stage}-wing.png`));
      const html=render(ctx.EvolvedPet,{art:'mochi',level:stage,route});
      assert.doesNotMatch(html,/<svg/);
      assert.equal(html.includes('pet-crown'),stage>=2);
      assert.equal(html.includes('pet-wings'),stage>=3);
      assert.equal(html.includes('pet-sparkles'),stage===5);
    }
  }
  const otter2=render(ctx.EvolvedPet,{art:'otter-mochacream',level:2,route:'tide'});
  assert.match(otter2,/bottom:82\.03%/);
  assert.match(otter2,/width:17\.19%/);
  const otter5=render(ctx.EvolvedPet,{art:'otter-mochacream',level:5,route:'tide'});
  assert.match(otter5,/bottom:79\.69%/);
  assert.match(otter5,/width:35\.94%/);
  const platypus=render(ctx.EvolvedPet,{art:'platypus-pudding',level:5,route:'tide'});
  assert.match(platypus,/pet-crown[^>]*bottom:32\.81%/);
  assert.match(platypus,/pet-wings[^>]*bottom:5\.47%/);
  assert.match(render(ctx.EvolvedPet,{art:'capybara-onsen',level:5,route:'tide'}),/bottom:79\.69%/);
  assert.match(render(ctx.EvolvedPet,{art:'kinako',level:5,route:'leaf'}),/bottom:82\.81%/);
  assert.match(render(ctx.EvolvedPet,{art:'kangaroo-malt',level:5,route:'leaf'}),/bottom:75\.78%/);
  assert.match(render(ctx.EvolvedPet,{art:'squirrel-hazelnut',level:5,route:'leaf'}),/bottom:74\.22%/);
  const leaf3=render(ctx.EvolvedPet,{art:'dog-chacha',level:3,route:'leaf'});
  assert.match(leaf3,/pet-crown[^>]*bottom:74\.22%/);
  assert.match(leaf3,/pet-crown[^>]*width:37\.50%/);
});

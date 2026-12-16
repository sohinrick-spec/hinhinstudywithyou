import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {transformSync} from '@babel/core';

// Exercise the same JSX fragments used by the virtual core and lazy arena.
const read=name=>fs.readFileSync('src/'+name,'utf8');
const section=(file,from,to)=>file.slice(file.indexOf(from),file.indexOf(to,file.indexOf(from)));
const ctx=vm.createContext({React,...React});
const code=[
  read('config.js'),
  section(read('learning.js'),'function mergeMerits','function useDailyLearning'),
  section(read('screens-home.js'),'function StudySheet','function StartScreen'),
  section(read('screens-home.js'),'const starterCatalog','function mountCatRoomPreview'),
  read('exploration.js'),
  read('boss-art.jsx'),read('world-boss.jsx'),
  'globalThis.catalog=petRoomCatalog;'
].join('\n').replace(/^import .*$/gm,'').replace(/^export /gm,'');
vm.runInContext(transformSync(code,{babelrc:false,configFile:false,presets:['@babel/preset-react']}).code,ctx);
const render=(component,props)=>renderToStaticMarkup(React.createElement(component,props));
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
    const html=render(ctx.EvolutionSheet,{pet:{...pet,peak:100},form,options:{season:1},learning:{}});
    assert.ok(html.includes(form.line+'守護者'));
    assert.match(html,/pet-wings/);
    assert.match(html,/pet-crown/);
    assert.match(html,/window-charm/);
    assert.ok(fs.existsSync('src/cat-room-art/'+pet.art+'.png'));
    assert.ok(html.includes('src/cat-room-art/'+pet.art+'.png'));
  }
  assert.equal(routes.size,3);
});

test('raid thresholds, Sunday crown, review options, rank title and seven monster designs render',()=>{
  const sunday=Date.parse('2026-12-20T00:00Z')/86400000;
  const board={day:sunday,form:1,players:1,leaders:[{name:'Ada',badge:'hunter',rank:1,damage:3}]};
  for (const [hp,phase] of [[1500,0],[1126,0],[1125,1],[751,1],[750,2],[376,2],[375,3],[1,3]]) {
    const html=render(ctx.RaidField,{board:{...board,hp}});
    assert.match(html,new RegExp('phase-'+phase));
    assert.match(html,/星冕/);
  }
  assert.ok(!render(ctx.RaidField,{board:{...board,day:sunday+1,hp:1}}).includes('星冕'));
  const journal=render(ctx.RaidJournal,{board,titles,display:s=>s});
  assert.match(journal,/病原體黑名單常客/);
  const html=render(ctx.RaidReview,{format:s=>s,mistakes:[{id:'a',choice:0,answer:2}],
    questions:new Map([['a',{question:'Test',options:['A1','','C3'],explanation:'Explanation'}]])});
  assert.match(html,/A × 你揀咗/);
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
  const shell=render(ctx.WorldBoss,{ready:true,titles,questions:new Map(),onProgress(){},post:async()=>({}),display:s=>s,format:s=>s,openImage(){},zoom:{current:null},play(){}});
  assert.match(shell,/正在同步全校戰況/);
});

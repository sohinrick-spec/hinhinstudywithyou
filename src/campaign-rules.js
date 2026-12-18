// Pure rules shared by Vite and Apps Script. A server replay grades wallet claims.
const campaignWorlds = [
  ['細胞深淵','2 3 4'], ['能量熔爐','20 21'], ['遺傳迷宮','25 26'],
  ['人體要塞 I','5 6 8'], ['人體要塞 II','7 15 16 18 E1'], ['生態荒野','19 28 E2'],
  ['演化裂谷','28 29 30'], ['微生物巢穴','23 24'], ['生物科技實驗室','27 E4'], ['終焉病原體','']
];
function campaignLevel(n) {
  const w=Math.ceil(n/10), p=(n-1)%10, offset=(w-1)*3;
  const kinds=['damage','combo','accuracy','revenge','timed','survive','weakpoint','awaken','collect','elite'];
  const slot=(p+offset)%10;
  // Swap the rotated elite with the last slot so each goal occurs once.
  const kind=kinds[p===9?9:slot===9?(9+offset)%10:slot];
  const skills={
    damage:['regen','shield','fog'], awaken:['shield','regen','fog'],
    elite:['shield','regen','venom','fog'], timed:['frenzy','fog'],
    combo:['venom','fog'], survive:['fog','venom']
  }[kind]||['fog'];
  const skill=w===1?null:skills[(w-2)%skills.length];
  const count=8+Math.floor(w/3), combo=4+Math.floor(w/4), damage=6+w;
  const target=4+Math.floor(w/3), duration=count*30;
  const goals={
    damage:'造成 '+damage+' 傷害', combo:'連續答啱 '+combo+' 題', accuracy:'完成 '+count+' 題 · 正確率 ≥80%',
    revenge:'復仇 · 答啱 '+target+' 題', timed:duration+' 秒內答啱 '+target+' 題',
    survive:'守住愛心捱過 '+count+' 題', weakpoint:'答啱本章 '+target+' 題',
    awaken:'溫習 5 張閃卡再打出 '+damage+' 傷害', collect:'答啱 '+target+' 道圖表題',
    elite:'傷害 '+damage+' ＋ '+(w%2?'連擊 '+combo:'正確率 ≥80%')
  };
  return {n,w,kind,skill,count,combo,damage,target,duration,goal:goals[kind],world:campaignWorlds[w-1][0]};
}
function campaignLocal(level,category) {
  const m=String(category).trim().match(/^(?:ch\.?\s*|第\s*)(\d+)|^(E\d+)\b/i);
  return level.w===10 || !!m && campaignWorlds[level.w-1][1].split(' ').includes((m[1]||m[2]).toUpperCase());
}
function campaignInitial(level) {
  return {turn:0,hits:0,damage:0,combo:0,best:0,hearts:3,shield:level.skill==='shield'?3:0,points:0,stars:0,done:false};
}
function campaignStep(l,s,correct,qualifies,remaining) {
  if (s.done) return s;
  const turn=s.turn+1, combo=correct?s.combo+1:0, best=Math.max(combo,s.best);
  const hits=s.hits+Number(correct), rate=hits/turn, points=s.points+Number(correct&&qualifies);
  const shield=Math.max(0,s.shield-Number(combo>=2));
  const delta=correct?(combo>=3?2:1)/(shield?2:1):l.skill==='regen'?-1:0;
  const damage=Math.max(0,s.damage+delta);
  const hearts=Math.min(3,s.hearts+(!correct?-1:combo%4===0?1:0));
  const dead=(l.kind==='survive'||l.skill==='venom') && !hearts;
  const passed={
    damage:damage>=l.damage, awaken:damage>=l.damage, combo:best>=l.combo,
    accuracy:turn===l.count && rate>=.8, survive:turn===l.count,
    revenge:hits>=l.target, timed:hits>=l.target && remaining>0,
    weakpoint:points>=l.target, collect:points>=l.target,
    elite:damage>=l.damage && (l.w%2?best>=l.combo:rate>=.8)
  }[l.kind] && !dead;
  const done=passed || dead || turn===l.count || (l.kind==='timed' && remaining<=0);
  const stars=!passed?0:hits===turn && (l.kind!=='timed' || remaining>=l.duration*.3)?3:rate>=.85?2:1;
  return {turn,hits,combo,best,points,damage,hearts,shield,stars,done};
}

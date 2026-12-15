import React, {useState,useRef,useEffect} from 'react';
import {BossArt, monsters} from './boss-art.jsx';
import './styles/arena.css';

export function BossEntry({onOpen,disabled}) {
  const [day,setDay]=useState(()=>Math.floor((Date.now()+10800000)/86400000));
  useEffect(()=>{
    const timer=setTimeout(()=>setDay(Math.floor((Date.now()+10800000)/86400000)),(day+1)*86400000-10800000-Date.now()+50);
    return ()=>clearTimeout(timer);
  },[day]);
  return <button type="button" className="raid-entry" onClick={onOpen} disabled={disabled}>
    <span className="raid-stamp"><BossArt form={day%7} still/></span>
    <span><strong>每日世界 BOSS</strong><small>全校協力 · {monsters[day%7][0]}</small></span>
    <span className="raid-prize">200 金幣 <b>→</b></span>
  </button>;
}

function RaidField({board,pet,effect}) {
  const phase=board.hp<=375?2:board.hp<=750?1:0;
  const [name,type]=monsters[board.form];
  return <div className={'raid-field phase-'+phase+(board.hp?'':' defeated')}>
    <div className="raid-sky" aria-hidden="true">
      <svg viewBox="0 0 400 100" preserveAspectRatio="none" shapeRendering="crispEdges">
        <path fill="#57738a" d="M0 45h20v9h18v9h25v-6h21v-9h17v9h16v7h24v6h27v-5h20v-7h25v-9h19v10h20v10h21v-8h33V49h18v-9h20v13h23V39h33v61H0Z"/>
        <path fill="#334d65" d="M0 51h12v8h9v6h19v-6h5V43h4v-7h4v23h6v10h11v7h27v-8h21v-8h9v9h18v10h31v-8h17v6h33v-7h42v-5h50v-7h26V40h6v-8h5v30h22V47h13v-5h20v58H0Z"/>
        <path fill="#1b293e" d="M0 68h16v12h20v6h35v-3h43v4h27v6h79v-5h31v-5h74v4h28v-6h28v-7h19v26H0Z"/>
        <path fill="#88c4bb" d="M16 79h20v2H16zm55 3h43v2H71zm70 10h79v1h-79zm110-10h74v2h-74zm102-2h28v2h-28z"/>
      </svg>
      <span className="raid-pet pet-arena-sprite" style={{backgroundImage:'url(src/cat-room-art/'+pet+'.png)'}}/>
      <BossArt form={board.form} phase={phase}/>
      {effect && <div key={effect.token} className={'raid-strike '+(effect.correct?'outgoing':'incoming')}><i/><b>−1</b></div>}
    </div>
    <div className="raid-enemy"><div><strong>{name}</strong><small>{type} · {board.hp?['潛伏','覺醒','狂暴'][phase]:'已擊敗'}</small></div>
      <b>{board.hp.toLocaleString('en-US')} / 1,500 HP</b></div>
    <div className="raid-track"><span style={{width:(board.hp/15)+'%'}}/></div>
  </div>;
}

function RaidStats({board,display}) {
  return <details className="raid-ranks" open={!board.question}>
    <summary>傷害排行榜 <span>全校 {board.players} 人參戰</span></summary>
    {board.lastHit && <p>最後一擊　{display(board.lastHit)}</p>}
    {board.leaders.length ? <ol>{board.leaders.map((p,i)=>
      <li key={i} className={p.mine?'mine':''}><b>{p.rank}</b><span>{display(p.name)}{p.mine?'（你）':''}</span><strong>{p.damage}</strong></li>)}</ol>
      : <p>今日未有人出戰，等你打出第一擊。</p>}
    {board.players>10 && <small>顯示首 10 位，傷害相同並列。</small>}
  </details>;
}

export function WorldBoss({post,pet,display,format,openImage,zoom,play,onReward}) {
  const [board,setBoard]=useState(null), [error,setError]=useState('');
  const [pending,setPending]=useState(false), [effect,setEffect]=useState(null);
  const [now,setNow]=useState(Date.now());
  const ref=useRef({seq:0,offset:0});
  const runtime=ref.current;
  const q=board?.question;
  async function request(command='status',choice) {
    if (runtime.busy || (command==='status' && runtime.polling)) return;
    const write=command!=='status';
    if (write) {runtime.busy=true; setPending(true)}
    else runtime.polling=true;
    const seq=++runtime.seq;
    try {
      const data=await post({action:'world_boss',command,day:board?.day,turns:board?.turns,token:q?.token,choice});
      if (seq!==runtime.seq || !runtime.active) return;
      if (!Array.isArray(data.leaders)) throw new Error('對戰服務更新中，請稍後重試。');
      runtime.offset=data.now-Date.now();
      setNow(data.now);
      setBoard(data);
      setError('');
      const hit=data.feedback;
      if (hit && hit.token===runtime.question) {
        setEffect(hit);
        play(hit.correct?'attack':'damaged');
      } else if (!hit || hit.token!==runtime.feedback) setEffect(null);
      runtime.question=data.question?.token;
      runtime.feedback=hit?.token;
      if (!data.hp && runtime.hp) play('victory');
      runtime.hp=data.hp;
      if (data.paid && runtime.paid!==data.day) {
        runtime.paid=data.day;
        onReward?.();
      }
    } catch(err) {
      if (seq===runtime.seq && runtime.active) setError(err.message || '未能連線，請重試。');
    } finally {
      if (write) {runtime.busy=false;setPending(false)}
      else runtime.polling=false;
    }
  }
  const poll=useRef();
  poll.current=()=>request();
  useEffect(()=>{
    runtime.active=true;
    poll.current();
    const sync=()=>{if(!document.hidden) poll.current()};
    const timer=setInterval(()=>setNow(Date.now()+runtime.offset),1000);
    const refresh=setInterval(sync,15000);
    document.addEventListener('visibilitychange',sync);
    return ()=>{
      runtime.active=false;
      clearInterval(refresh);clearInterval(timer);
      document.removeEventListener('visibilitychange',sync);
    };
  },[]);
  const expired=q && now>=q.expires;
  const refreshDay=board && now>=board.reset;
  useEffect(()=>{
    if (q && q.expires>now && !refreshDay) return;
    zoom.current?.close();
  },[q?.token,expired,refreshDay]);
  useEffect(()=>{
    if (!expired && !refreshDay) return;
    poll.current();
    const retry=setInterval(()=>poll.current(),3000);
    return ()=>clearInterval(retry);
  },[expired,refreshDay]);
  const notice=error && <p role="alert" className="raid-error">{error} <button onClick={()=>request()}>重新連線</button></p>;
  if (!board) return notice || <p role="status" className="raid-wait">正在同步全校戰況…</p>;
  const remain=Math.min(60,Math.max(0,Math.ceil(((q?.expires||0)-now)/1000)));
  const reset=Math.max(0,Math.ceil((board.reset-now)/60000));
  const won=!board.hp,dead=!board.lives,earned=board.damage>=10;
  const feedback=board.feedback;
  const reward=won ? board.paid?'200 金幣已入帳':earned?'正在派發 200 金幣':'傷害未滿 10 點，今次未獲獎勵'
    : earned?'已達標，擊敗 BOSS 後自動獲得 200 金幣'
    : dead?'傷害未滿 10 點，今次未獲獎勵':'再答對 '+(10-board.damage)+' 題，討伐成功可得 200 金幣';
  return <section className={'raid'+(q?' answering':'')} aria-label="每日世界 BOSS">
    <div className="raid-reset"><b>全校協力</b><span>香港時間 05:00 刷新 · 餘 {Math.floor(reset/60)} 小時 {reset%60} 分</span></div>
    <RaidField board={board} pet={pet} effect={effect}/>
    <div className="raid-stats">
      <span>我的 HP <b>{board.lives} / 20</b></span><span>我的傷害 <b>{board.damage}</b></span><span>我的排名 <b>{board.rank?'#'+board.rank:'—'}</b></span>
    </div>
    {notice}
    <div className="raid-body">
      <div className="raid-play">
        {q ? <>
          <div className="raid-question-top"><b>第 {board.turns+1} 題 · {q.fromBook?'錯題重溫':'隨機練習'}</b>
            <strong className={remain<11?'urgent':''} role="timer">{remain} 秒</strong></div>
          <div className="raid-clock"><span style={{width:remain/60*100+'%'}}/></div>
          <h2>{format(q.text)}</h2>
          {q.image && <button className="raid-image" aria-label="放大題圖" onClick={()=>openImage(q.image)}><img src={q.image} alt="題目圖片"/></button>}
          <div className="raid-choices">{q.options.map((o,i)=>
            <button key={o.index} disabled={pending||expired||refreshDay} onClick={()=>request('answer',o.index)}>
              <b>{String.fromCharCode(i+65)}</b><span>{format(o.text)}{o.image && <img src={o.image} alt={'選項 '+String.fromCharCode(i+65)}/>}</span>
            </button>)}</div>
          <small>{expired?'時間到，正在同步結果…':'答錯或超時扣 1 HP，離開後倒數會繼續。'}</small>
        </> : <>
          <div role="status" className="raid-message">
            <h2>{won?'全校已擊敗 BOSS！':dead?'今日已耗盡 HP':feedback?feedback.correct?'答啱！BOSS −1 HP':(feedback.timedOut?'時間到':'答錯了')+' · 你 −1 HP':'每日世界 BOSS'}</h2>
            {feedback && !feedback.correct && <p>正確答案　{format(feedback.solution.text)}
              {feedback.solution.image && <button onClick={()=>openImage(feedback.solution.image)}><img src={feedback.solution.image} alt="正確選項"/></button>}</p>}
            <p>{reward}</p>
          </div>
          {!won && !dead && <button type="button" className="raid-go" disabled={pending||refreshDay} onClick={()=>request('draw')}>
            {pending?'正在出題…':board.turns?'下一題　→':'開始挑戰　→'}</button>}
          <p>每題 60 秒，優先抽錯題，冇可用錯題就隨機出題。答啱扣 BOSS 1 HP，答錯或超時扣自己 1 HP。</p>
          <p>累積答對 10 題，陣亡或離線仍保留資格。刷新前未能擊敗 BOSS 就不派獎。</p>
        </>}
      </div>
      <RaidStats board={board} display={display}/>
    </div>
  </section>;
}

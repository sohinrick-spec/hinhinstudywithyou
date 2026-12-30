import React, {useState,useRef,useEffect} from 'react';
import {bossPhase,BossArt, monsters,formOfDay,dailyMonster,legacyMonsters} from './boss-art.jsx';
import './styles/arena.css';

export function BossEntry({onOpen,disabled}) {
  const [day,setDay]=useState(()=>Math.floor((Date.now()+10800000)/86400000));
  useEffect(()=>{
    const timer=setTimeout(()=>setDay(Math.floor((Date.now()+10800000)/86400000)),(day+1)*86400000-10800000-Date.now()+50);
    return ()=>clearTimeout(timer);
  },[day]);
  return <button type="button" className="raid-entry" onClick={onOpen} disabled={disabled}>
    <span className="raid-stamp"><BossArt day={day} form={formOfDay(day)} special={specialDay(day)} still/></span>
    <span><strong>每日世界 BOSS</strong><small>全校協力 · {dailyMonster(day)[0]}</small></span>
    <span className="raid-prize">500 金幣 <b>→</b></span>
  </button>;
}

function RaidField({board,pet,effect}) {
  const phase=bossPhase(board.hp);
  const [name,type]=dailyMonster(board.day);
  return <div className={'raid-field phase-'+phase+(board.hp?'':' defeated')}>
    <div className="raid-sky" aria-hidden="true">
      <svg viewBox="0 0 400 100" preserveAspectRatio="none" shapeRendering="crispEdges">
        <path fill="#57738a" d="M0 45h20v9h18v9h25v-6h21v-9h17v9h16v7h24v6h27v-5h20v-7h25v-9h19v10h20v10h21v-8h33V49h18v-9h20v13h23V39h33v61H0Z"/>
        <path fill="#334d65" d="M0 51h12v8h9v6h19v-6h5V43h4v-7h4v23h6v10h11v7h27v-8h21v-8h9v9h18v10h31v-8h17v6h33v-7h42v-5h50v-7h26V40h6v-8h5v30h22V47h13v-5h20v58H0Z"/>
        <path fill="#1b293e" d="M0 68h16v12h20v6h35v-3h43v4h27v6h79v-5h31v-5h74v4h28v-6h28v-7h19v26H0Z"/>
        <path fill="#88c4bb" d="M16 79h20v2H16zm55 3h43v2H71zm70 10h79v1h-79zm110-10h74v2h-74zm102-2h28v2h-28z"/>
      </svg>
      <span className="raid-pet">{pet}</span>
      <BossArt day={board.day} form={formOfDay(board.day)} phase={phase} special={specialDay(board.day)}/>
      {effect && <div key={effect.token} className={'raid-strike '+(effect.correct?'outgoing':'incoming')}><i/><b>−1</b></div>}
    </div>
    <div className="raid-enemy"><div><strong>{specialDay(board.day)?'星冕 · ':''}{name}</strong><small>{type} · {board.hp?['潛伏','蛻變','覺醒','狂暴'][phase]:'已擊敗'}</small></div>
      <b>{board.hp.toLocaleString('en-US')} / 1,000 HP</b></div>
    <div className="raid-track"><span style={{width:Math.min(100,board.hp/10)+'%'}}/></div>
  </div>;
}

function RaidStats({board,display,titles}) {
  return <details className="raid-ranks" open={!board.question}>
    <summary>傷害排行榜 <span>全校 {board.players} 人參戰</span></summary>
    {board.lastHit && <p>最後一擊　<hinhin-avatar name={board.lastHit} initial={display(board.lastHit)?.[0]}/> {display(board.lastHit)}</p>}
    {board.leaders.length ? <ol>{board.leaders.map((p,i)=>
      <li key={i} className={p.mine?'mine':''}><b>{p.rank}</b><span><hinhin-avatar name={p.name} initial={display(p.name)?.[0]}/> {display(p.name)}{p.mine?'（你）':''}{p.badge && <small>{titles.entries.find(t=>t.id===p.badge)?.name}</small>}</span><strong>{p.damage}</strong></li>)}</ol>
      : <p>今日未有人出戰，等你打出第一擊。</p>}
    {board.players>10 && <small>顯示首 10 位，傷害相同並列。</small>}
  </details>;
}

function monsterNote(type) {
  return ({
    噬菌體:'噬菌體以細菌為宿主。',桿菌:'桿菌的細胞呈棒狀。',螺旋菌:'螺旋菌有螺旋形的細胞。',弧菌:'弧菌的外形似逗號。',
    球菌團:'球菌可聚集成葡萄串狀。',鏈球菌:'鏈球菌分裂後可連成鏈狀。',細菌:'細菌沒有由核膜包圍的細胞核。',
    真菌:'真菌細胞壁含幾丁質。',黴菌:'黴菌的菌絲可組成菌絲體。',寄生真菌:'寄生真菌從宿主吸收養分。',
    酵母菌:'酵母菌可用出芽方式繁殖。',孢子:'部分真菌透過孢子散播。',寄生蟲:'寄生蟲依靠宿主獲取養分。',
    瘧原蟲:'瘧原蟲可經雌性按蚊傳播。',原生生物:'變形蟲用偽足攝取食物。',包膜病毒:'病毒包膜含有脂質。'
  })[type] || '病毒必須利用活的宿主細胞才能複製。';
}
const fieldNotes=[
  ['噬菌體','噬菌體是感染細菌的病毒。圖中像腳的部分代表某些噬菌體用來附着在細菌表面的尾絲。'],
  ['病毒與細胞','病毒沒有細胞結構，需要利用宿主細胞才能複製。單憑圓形的外觀，無法判斷它是否細胞。'],
  ['真菌','真菌有細胞核，屬於真核生物。許多真菌由菌絲組成，也有單細胞真菌，例如酵母菌。'],
  ['寄生關係','寄生生物從宿主取得養分，宿主會受損。寄生是一種生活方式。寄生生物可以屬於不同的分類群。'],
  ['單細胞真核生物','草履蟲只有一個細胞，靠纖毛移動。並非所有原生生物都會令人患病。'],
  ['螺旋形細菌','部分細菌呈螺旋形。真菌具有由核膜包圍的細胞核，細菌則沒有。'],
  ['免疫記憶','再次遇到相同抗原時，記憶細胞可以令特異性免疫反應更快。圖中的多眼怪是虛構角色。']
];
const specialDay=day=>(day+4)%7===0;
const preloadedRaidImages=new Map();
function localAssetUrl(url) {
  const m=String(url || '').match(/^https:\/\/raw\.githubusercontent\.com\/sohinrick-spec\/hinhinstudywithyou\/[^/]+\/(assets\/.+)$/i);
  return m ? './'+m[1] : '';
}
function imageCandidates(url) {
  const local=localAssetUrl(url);
  const bust=(src,n)=>src+(src.includes('?')?'&':'?')+'_retry='+n;
  // Same-origin copy first: it is served by Pages and cached by the service worker.
  return local ? [local,url,bust(local,1),bust(url,2)] : [url,bust(url,1),bust(url,2)];
}
function preloadRaidImages(urls) {
  for (const url of urls || []) {
    if (!url || preloadedRaidImages.has(url)) continue;
    if (preloadedRaidImages.size>=60) preloadedRaidImages.delete(preloadedRaidImages.keys().next().value);
    const img=new Image();
    img.referrerPolicy='no-referrer';
    img.decoding='async';
    img.src=url;
    preloadedRaidImages.set(url,img);
  }
}

export function RaidImage({src,alt}) {
  const [attempt,setAttempt]=useState({src,step:0,manual:0});
  const [loadedSrc,setLoadedSrc]=useState('');
  const [errorSrc,setErrorSrc]=useState('');
  const step=attempt.src===src?attempt.step:0;
  const manual=attempt.src===src?attempt.manual:0;
  const candidates=imageCandidates(src);
  const base=candidates[Math.min(step,candidates.length-1)];
  const activeSrc=base + (manual ? (base.includes('?')?'&':'?')+'_m='+manual : '');
  const state=loadedSrc===activeSrc?'loaded':errorSrc===activeSrc?'error':'loading';
  const retry=(e)=>{
    e.stopPropagation();
    setLoadedSrc('');
    setErrorSrc('');
    setAttempt({src,step:0,manual:manual+1});
  };
  return <span className={'raid-img-wrap '+state}>
    {state==='loading' && <span className="raid-img-state" role="status">圖片載入中…</span>}
    {state==='error' && <span className="raid-img-state is-error">
      圖片未能載入
      <span role="button" tabIndex={0} className="raid-img-retry" onClick={retry}
        onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();retry(e)}}}>重試</span>
    </span>}
    <img key={activeSrc} src={activeSrc} alt={alt} referrerPolicy="no-referrer" decoding="async"
      style={{display:state==='loaded'?'':'none'}}
      onLoad={()=>setLoadedSrc(activeSrc)}
      onError={()=>{
        if (step+1<candidates.length) setAttempt({src,step:step+1,manual});
        else setErrorSrc(activeSrc);
      }}/>
  </span>;
}

function RaidReview({Feedback,Report,mistakes,questions,format,openImage}) {
  if (!mistakes?.length) return null;
  const picture=(url,label,key)=>url && <button key={key} type="button" onClick={()=>openImage(url)}><RaidImage key={key} src={url} alt={label}/></button>;
  return <details className="raid-notes raid-review">
    <summary>今日錯題 · {mistakes.length}　查看詳解</summary>
    <small>已加入錯題本。以下選項按原題次序排列，方便對照解釋。</small>
    {[...mistakes].reverse().map(({id,choice,answer},i)=>{
      const item=questions.get(id);
      if (!item) return <p key={id+':'+i}>題目 {id} 暫未載入。</p>;
      return <details key={id+':'+(mistakes.length-i)}>
        <summary>{choice==null?'超時':'答錯'} · {item.category}　{format(item.question || '圖片題')}</summary>
        {picture(item.question_img,'題圖',id+':q:'+item.question_img)}
        {Array.from({length:8},(_,idx)=>{
          const text=item.options?.[idx] || item['opt_'+idx], image=item['opt_'+idx+'_img'];
          if (!text && !image) return null;
          return <div key={idx}><b>{String.fromCharCode(65+idx)} {idx===answer?'✓ 正解':idx===choice?'× 你的選擇':''} </b>
            {format(text || '')}{picture(image,'選項圖',id+':opt:'+idx+':'+image)}</div>;
        })}
        <Feedback question={item} index={choice}/>
        <p>{format(item.explanation || item.hint || (item.explanation_img?'圖解':'暫未有詳解，請對照正確答案。'))}</p>
        {picture(item.explanation_img,'詳解圖',id+':exp:'+item.explanation_img)}
        <Report question={item} mode="world_boss" selectedIndex={choice}/>
      </details>;
    })}
  </details>;
}

function RaidJournal({collection,board,display,journal,titles}) {
  const [page,setPage]=useState('recent');
  const union=key=>[...new Set([collection,journal].flatMap(data=>data?.formVersion===2 ? data[key]||[] : key==='legacyForms'?data?.forms||[]:[]))];
  const forms=union('forms'), legacy=union('legacyForms');
  return <section className="raid-log">
    <div className="raid-tabs">{[['recent','戰況'],['history','討伐紀錄'],['guide','病原圖鑑']].map(([key,label])=>
      <button key={key} type="button" aria-pressed={page===key} onClick={()=>setPage(key)}>{label}</button>)}</div>
    {page==='recent' ? <>
      <div className="raid-feed"><b>最近出擊</b>
        {board.recent?.length ? board.recent.map((p,i)=><div key={i}>
          <time>{new Date(p.at+28800000).toISOString().slice(11,16)}</time>
          <span><hinhin-avatar name={p.name} initial={display(p.name)?.[0]}/> {display(p.name)}</span><b>累計 {p.damage}</b></div>) : <p>等緊第一擊。</p>}
      </div>
      <RaidStats board={board} display={display} titles={titles}/>
    </> : page==='history' ? <div className="raid-history">
      <b>單日最高 {Math.max(board.damage,journal?.peak || 0)} 傷害 · 討伐成功 {journal?.wins || 0} 次</b>
      <small>最近 30 場全校討伐 · 日期按香港早上 5 時起計</small>
      {journal?.history?.length ? journal.history.map(h=>
        <div key={h.day}><BossArt day={h.day} form={formOfDay(h.day)} special={specialDay(h.day)} still/>
          <span>{new Date(h.day*86400000).toISOString().slice(0,10)} · {dailyMonster(h.day)[0]}
            <small>{h.players} 人 · {h.hp?'餘 '+h.hp+' HP':'已擊敗'} · 你造成 {h.damage} 傷害</small></span></div>) : <p>首場討伐結束後，紀錄會在這裏顯示。</p>}
    </div> : <div className="raid-guide">
      <b>已收集 {forms.length} / 100</b>
      <small>闖關過關，或者造成至少 1 點傷害並擊敗 BOSS，即可收集。每逢星期日有星冕形態。造型屬幻想創作。</small>
      {monsters.map(([name,title],i)=><details key={i} className={forms.includes(i)?'':'locked'}>
        <summary><BossArt form={i} still/><span>{name}<small>{forms.includes(i)?title:'未收集'}</small></span></summary>
        <p>{forms.includes(i)?title+' · 造型屬幻想創作。'+monsterNote(title):'挑戰第 '+(i+1)+' 關收集！'}</p>
      </details>)}
      {!!legacy.length && <b>歷代收藏 · {legacy.length} / 7</b>}
      {fieldNotes.map(([title,text],i)=>legacy.includes(i) && <details key={title}>
        <summary><BossArt day={0} form={i} still/><span>{legacyMonsters[i][0]}<small>{title}</small></span></summary>
        <p>{text}</p>
      </details>)}
    </div>}
  </section>;
}

export function WorldBoss({Report,Feedback,logAnswer,flush,collection,ready,accessError,titles,questions,onProgress,post,pet,display,format,openImage,zoom,play,onReward}) {
  const [journal,setJournal]=useState(null);
  const [board,setBoard]=useState(null), [error,setError]=useState('');
  const [pending,setPending]=useState(false), [effect,setEffect]=useState(null), [picked,setPicked]=useState(null);
  const [now,setNow]=useState(Date.now());
  const ref=useRef({seq:0,offset:0});
  const runtime=ref.current;
  const q=board?.question;
  const [logSession]=useState(()=>crypto.randomUUID());
  const shown=useRef(Date.now());
  useEffect(()=>{shown.current=Date.now()},[q?.token]);
  useEffect(()=>()=>{void flush()},[]);
  const expired=q && now>=q.expires;
  const refreshDay=board && now>=board.reset;
  async function request(command='status',choice) {
    if (runtime.busy || (command==='status' && runtime.polling)) return;
    const write=command!=='status';
    if (write) {runtime.busy=true; setPending(true)}
    else runtime.polling=true;
    const answeredAt=Date.now(), started=shown.current;
    const seq=++runtime.seq;
    try {
      const wantLog=!runtime.log || runtime.log.day!==board?.day || (runtime.hp===0 && !runtime.log.won) || refreshDay;
      const data=await post({action:'world_boss',command,chain:command==='answer',previousId:q?.id,
        badge:titles.active.id,journal:!!wantLog,day:board?.day,turns:board?.turns,token:q?.token,choice});
      if (seq!==runtime.seq || !runtime.active) return;
      if (!Array.isArray(data.leaders)) throw new Error('對戰服務更新中，請稍後重試。');
      runtime.offset=data.now-Date.now();
      setNow(data.now);
      setBoard(data);
      if (data.nextImages?.length) preloadRaidImages(data.nextImages);
      if (data.journal) {
        runtime.log={day:data.day,won:!data.hp};
        setJournal(data.journal);
      } else if (!data.hp && runtime.log && !runtime.log.won) {
        queueMicrotask(()=>poll.current());
      }
      onProgress(data);
      setError('');
      const hit=data.feedback;
      if (hit && hit.token===runtime.question) {
        if (command==='answer' && !hit.timedOut) {
          logAnswer({question:questions.get(hit.id) || {...q,question:q?.text},mode:'world_boss',sessionId:logSession,selectedIndex:hit.choice,
            correctIndex:hit.answer,started,answeredAt,review:!!q?.fromBook,explanationViewed:false});
          if (!data.hp || !data.lives) void flush();
        }
        setEffect(hit);
        if (hit.correct && data.hp && data.lives && !data.question && command==='answer') {
          runtime.next=hit.token;
        }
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
      if (write) {runtime.busy=false;setPending(false);setPicked(null)}
      else runtime.polling=false;
    }
  }
  useEffect(()=>{
    if (runtime.next && board?.feedback?.token===runtime.next && !q && !pending) {
      runtime.next=null;
      request('draw');
    }
  },[board,pending]);
  useEffect(()=>{
    if (!board || !board.hp || !board.lives || refreshDay) return;
    if ((board.queueSize ?? 0)>2 || runtime.preparing) return;
    runtime.preparing=true;
    let active=true;
    post({action:'world_boss',command:'prepare',day:board.day,previousId:q?.id || board.feedback?.id,reuse:true})
      .then(res=>{ if (active && res?.nextImages?.length) preloadRaidImages(res.nextImages); })
      .catch(()=>{})
      .finally(()=>{ runtime.preparing=false; });
    return ()=>{ active=false; };
  },[board?.day,board?.turns,board?.queueSize,board?.hp,board?.lives,q?.id,refreshDay]);
  useEffect(()=>{
    if (!q) return;
    preloadRaidImages([q.image,...(q.options || []).map(o=>o.image)]);
    const anchor=document.querySelector('.raid-question-top');
    if (anchor && anchor.getBoundingClientRect().top<0) anchor.scrollIntoView({block:'start'});
  },[q?.token]);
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
  const reward=won ? board.paid?'500 金幣已入帳':earned?'正在派發 500 金幣':'傷害未滿 10 點，本次未獲獎勵'
    : earned?'已達標，擊敗 BOSS 後自動獲得 500 金幣'
    : dead?'傷害未滿 10 點，本次未獲獎勵':'再答對 '+(10-board.damage)+' 題，討伐成功可得 500 金幣';
  return <section className={'raid'+(q?' answering':'')} aria-label="每日世界 BOSS">
    <div className="raid-reset"><b>全校協力</b><span>香港時間 05:00 刷新 · 餘 {Math.floor(reset/60)} 小時 {reset%60} 分</span></div>
    <RaidField board={board} pet={pet} effect={effect}/>
    <div className="raid-stats">
      <span>我的 HP <b>{board.lives} / 20</b></span><span>我的傷害 <b>{board.damage}</b></span><span>我的排名 <b>{board.rank?'#'+board.rank:'—'}</b></span>
    </div>
    {notice}
    <div className="raid-body">
      <div className="raid-play">
        {q ? <React.Fragment key={q.token}>
          {feedback?.correct && <span className="sr-only" role="status">答對！BOSS 扣 1 HP，已進入下一題。</span>}
          <div className="raid-question-top"><b>第 {board.turns+1} 題 · {q.fromBook?'錯題重溫':q.fromScope?'已學課題':'隨機練習'}</b>
            <strong className={remain<11?'urgent':''} role="timer">{remain} 秒</strong></div>
          <div className="raid-clock"><span style={{width:remain/60*100+'%'}}/></div>
          <h2>{format(q.text)}</h2>
          {q.image && <button key={q.token+':'+q.image} className="raid-image" aria-label="放大題圖" onClick={()=>openImage(q.image)}><RaidImage key={q.token+':'+q.image} src={q.image} alt="題目圖片"/></button>}
          <div className="raid-choices">{q.options.map((o,i)=>
            <button key={o.index} className={pending&&picked===o.index?'picked':''} aria-busy={pending&&picked===o.index}
              disabled={pending||expired||refreshDay} onClick={()=>{setPicked(o.index);request('answer',o.index)}}>
              <b>{String.fromCharCode(i+65)}</b><span>{format(o.text)}{o.image && <RaidImage key={q.token+':'+o.index+':'+o.image} src={o.image} alt={'選項 '+String.fromCharCode(i+65)}/>}</span>
            </button>)}</div>
          <small role="status">{expired?'時間到，正在同步結果…':pending&&picked!=null?'已提交 '+String.fromCharCode(65+q.options.findIndex(o=>o.index===picked))+'，判定中…':'答對後自動進入下一題，答錯或超時扣 1 HP。離開後繼續倒數。'}</small>
          <Report question={q} mode="world_boss"/>
        </React.Fragment> : <>
          <div role="status" className="raid-message">
            <h2>{won?'全校已擊敗 BOSS！':dead?'今日已耗盡 HP':feedback?feedback.correct?'答對！BOSS −1 HP':(feedback.timedOut?'時間到':'答錯了')+' · 你 −1 HP':'每日世界 BOSS'}</h2>
            {feedback && !feedback.correct && <p>正確答案　{format(feedback.solution.text)}
              {feedback.solution.image && <button key={(feedback.token||feedback.id||'')+':'+feedback.solution.image} onClick={()=>openImage(feedback.solution.image)}><RaidImage key={(feedback.token||feedback.id||'')+':'+feedback.solution.image} src={feedback.solution.image} alt="正確選項"/></button>}</p>}
            {feedback && !feedback.correct && <Feedback question={questions.get(feedback.id)} index={feedback.choice}/>}
            <p>{reward}</p>
            {feedback && <Report key={feedback.id} question={questions.get(feedback.id)} mode="world_boss" selectedIndex={feedback.choice}/>}
          </div>
          {won && board.damage>0 && <small>已收集「{dailyMonster(board.day)[0]}」· 打開病原圖鑑查看生物筆記</small>}
          <RaidReview Report={Report} Feedback={Feedback} mistakes={board.mistakes} questions={questions} format={format} openImage={openImage}/>
          {!won && !dead && <button type="button" className="raid-go" disabled={!ready||pending||refreshDay} onClick={()=>request('draw')}>
            {!ready?(accessError || '載入出戰寵物…'):pending?'正在出題…':board.turns?'下一題　→':'開始挑戰　→'}</button>}
          <p>每題限時 60 秒。系統會從教師為本年級指定的課題、已練習的課題及錯題簿抽題，期間會安排重溫錯題。未有紀錄時會隨機抽題。答對時 BOSS 減少 1 HP，答錯或超時則自己減少 1 HP。</p>
          <p>累積答對 10 題，陣亡或離線仍保留資格。刷新前未能擊敗 BOSS 就不派獎。</p>
        </>}
      </div>
      <RaidJournal collection={collection} board={board} display={display} journal={journal} titles={titles}/>
    </div>
  </section>;
}

import {monsters} from './boss-art.jsx';
import {RaidImage} from './world-boss.jsx';

const campaignSkills={
  regen:'再生 · 答錯回復 1 HP',shield:'護盾 · 連擊每次破一層，破盾前傷害減半',
  frenzy:'狂怒 · 餘下 25% HP 時每題限時減半',fog:'迷霧 · 隱藏章節',
  venom:'毒霧 · 答錯斷連擊兼扣一心'
};
function campaignDiagram(q) {
  return !!(q.question_img || q.explanation_img || resolveOptions(q).some((_,i)=>q['opt_'+i+'_img']));
}
function campaignDraw(l,pool,book,history,previous) {
  const recent=new Set(history.slice(-20).map(h=>h.id));
  const wrong=new Set(history.filter(h=>!h.correct).map(h=>h.id));
  const weak=new Set(history.filter(h=>!h.correct).map(h=>normalizeCategoryName(h.category)));
  const avoid=new Set(pool.filter(q=>recent.has(getQuestionId(q))).concat(previous).map(getQuestionFingerprint));
  const all=deduplicateQuestions(shuffleArray(pool.filter(q=>isQuestionComplete(q) && !recent.has(getQuestionId(q)) && !avoid.has(getQuestionFingerprint(q)))));
  const local=all.filter(q=>campaignLocal(l,q.category));
  const adjacent=local.length>=30?[]:all.filter(q=>[l.w-1,l.w+1].some(w=>w>=1&&w<10&&campaignLocal({w},q.category)));
  const rank=(list,score)=>list.slice().sort((a,b)=>score(b)-score(a));
  const mix=rank(all,q=>Number(weak.has(normalizeCategoryName(q.category))));
  if (l.kind==='revenge') return rank(mix,q=>book[getQuestionId(q)]?2:wrong.has(getQuestionId(q))?1:0).slice(0,l.count);
  if (l.kind==='collect') return rank(all.filter(campaignDiagram),q=>Number(!!q.question_img||resolveOptions(q).some((_,i)=>q['opt_'+i+'_img']))*2+Number(campaignLocal(l,q.category))).slice(0,l.count);
  const main=l.w===10?rank(local,q=>Number(isDseQuestion(q))):local;
  // Keep the weak-point quota intact when a small chapter needs neighbouring topics.
  const filler=adjacent.length?shuffleArray(adjacent):[];
  if (l.kind==='weakpoint') {
    // A small chapter may have fewer than two runs' worth of questions.
    if (main.length<l.target) {
      const reserve=pool.filter(q=>campaignLocal(l,q.category) && isQuestionComplete(q) && avoid.has(getQuestionFingerprint(q)));
      main.push(...deduplicateQuestions(shuffleArray(reserve)).slice(0,l.count-main.length));
    }
    if (main.length<l.target) return [];
    return shuffleArray([...new Set([...main,...filler])].slice(0,l.count));
  }
  const primary=main.slice(0,Math.round(l.count*.7));
  const others=mix.filter(q=>!primary.includes(q) && (l.w===10||!campaignLocal(l,q.category)));
  return shuffleArray([...new Set([...primary,...filler,...others,...mix])].slice(0,l.count));
}

function CampaignCard({progress,open}) {
  const done=progress.cleared===100, l=campaignLevel(Math.min(100,progress.cleared+1));
  return <section className="quest-entry">
    <button onClick={()=>open(null)} aria-label="闖關地圖"><BossArt form={l.n-1}/>
      <span><b>{done?'已征服 100 關':'闖關模式 · 第 '+l.n+' 關'} ›</b>
        <small>{l.world} · {monsters[l.n-1][0]}</small>
        {!done && <small>目標：{l.goal}</small>}
        <small>★ {progress.totalStars} / 300 <progress value={progress.totalStars} max="300"/></small>
      </span>
    </button>
    <button className="quest-go" onClick={()=>open(done?null:l.n)}>{done?'重玩刷星':'挑戰'}</button>
  </section>;
}

function Campaign({initial,progress,teacher,account,pool,book,history,saveCampaign,onAnswer,onExit,refreshWallet}) {
  const [serverStars,setServerStars]=useState(null);
  const current=Math.min(100,progress.cleared+1);
  const serverCleared=serverStars!==null?mergeCampaign({stars:serverStars}).cleared:null;
  const effectiveCurrent=account && !teacher && serverCleared!==null?Math.min(100,serverCleared+1):current;
  const page=useRef(null);
  const [selected,select]=useState(null), [run,setRun]=useState(null);
  const focus=useRef(null), previous=useRef([]), launched=useRef(false);
  useEffect(()=>{
    if (!account || teacher) return;
    let active=true;
    postCheckedMainApi_({action:'pet_room',command:'get'}).then(res=>{
      if (!active || !res?.room) return;
      const stars=res.room.campaignStars||{};
      setServerStars(stars);
      if (Object.keys(stars).length) saveCampaign({stars});
    }).catch(()=>{});
    return ()=>{active=false;};
  },[account,teacher]);
  function start(n) {
    const level=campaignLevel(n);
    const questions=campaignDraw(level,pool,book,history,previous.current);
    if (questions.length===level.count) previous.current=questions;
    setRun({level,questions,id:crypto.randomUUID()});
    select(null);
    window.scrollTo(0,0);
  }
  useEffect(()=>{
    if (initial && pool.length && !launched.current) {
      launched.current=true;
      start(initial);
    }
  },[initial,pool.length]);
  useEffect(()=>{
    if (!run && !selected) focus.current?.scrollIntoView({block:'center'});
  },[run,selected]);
  useEffect(()=>{
    if (run || selected) page.current?.scrollIntoView({block:'start'});
  },[run,selected]);
  const back=()=>{if (run || selected) {setRun(null);select(null);} else onExit();};
  return <section ref={page} className="quest-page">
    <header><button onClick={back}>‹ {run||selected?'地圖':'主頁'}</button><b>闖關模式</b><strong>★ {progress.totalStars} / 300</strong></header>
    {!run && !selected && account && !teacher && serverCleared!==null && progress.cleared>serverCleared &&
      <p role="status">雲端紀錄已通關至第 {serverCleared} 關；訪客／離線紀錄唔會自動解鎖挑戰票，請先登入完成第 {serverCleared+1} 關。</p>}
    {run ? run.questions.length!==run.level.count ? <p>暫時未夠新題，請稍後再試。<button onClick={()=>start(run.level.n)}>重新抽題</button></p> :
      <CampaignBattle key={run.id} {...run} account={account} onAnswer={onAnswer} saveCampaign={saveCampaign}
        onServerClear={(levelN,stars)=>setServerStars(prev=>({...prev,[levelN]:Math.max(prev?.[levelN]||0,stars)}))}
        retry={()=>start(run.level.n)} next={()=>{setRun(null);select(campaignLevel(run.level.n+1));}} back={back} refreshWallet={refreshWallet}/>
    : selected ? <article className="quest-stage">
      <BossArt form={selected.n-1}/><h2>第 {selected.n} 關 · {monsters[selected.n-1][0]}</h2>
      <p>{selected.goal} · 最多 {selected.count} 題</p><p>{campaignSkills[selected.skill]||'無特殊技能'}</p>
      <p>每累積 10 星開寶箱 · 額外 30 金幣</p>
      <p>{account?(progress.stars[selected.n]?'每日首次重玩過關 +5 金幣':'首過 +'+(30+10*selected.w)+' 金幣、1 份食物'):'訪客進度會儲存喺呢部裝置，登入後挑戰可領獎。'}</p>
      <button className="quest-go" disabled={!pool.length} onClick={()=>start(selected.n)}>{pool.length?'開始挑戰':'載入題庫中…'}</button>
    </article> : campaignWorlds.map(([title],i)=><section className="quest-world" key={title}>
      <h2>世界 {i+1} · {title}</h2>
      {Array.from({length:10},(_,j)=>{
        const n=i*10+j+1,l=campaignLevel(n),stars=progress.stars[n]||0,locked=!teacher&&n>effectiveCurrent;
        return <button ref={n===effectiveCurrent?focus:null} key={n} disabled={locked} onClick={()=>{select(l);window.scrollTo(0,0);}}
          className={stars?'cleared':n===effectiveCurrent?'current':''}>
          {n===effectiveCurrent && <BossArt form={n-1}/>}<b>{locked?'🔒 ':''}{n} · {monsters[n-1][0]}</b>
        {l.kind==='timed' && <small>每題詳解最多暫停 15 秒</small>}
        <small>{l.goal}</small><strong>{'★'.repeat(stars)}{'☆'.repeat(3-stars)}</strong>
        </button>;
      })}
    </section>)}
  </section>;
}

function CampaignCards({level,account,finish}) {
  const [cards,setCards]=useState([]),[index,setIndex]=useState(0),[flip,setFlip]=useState(false);
  const [attempt,reload]=useState(0);
  useEffect(()=>{
    let active=true;
    const local=readLearning('bio_flashcards_v1:'+(account||'guest')).cards||{};
    Promise.all([api.fetchFlashcards(),account?api.getFlashcardProgress().catch(()=>null):null]).then(([deck,remote])=>{
      const map={...remote?.cards,...local};
      const due=c=>map[c.id]?.[1] && map[c.id][1]<=hkDay();
      const score=c=>(due(c)?2:0)+Number(campaignLocal(level,c.chapterKey));
      if (active) setCards(shuffleArray(deck.cards.filter(c=>c.term&&c.definition)).sort((a,b)=>score(b)-score(a)).slice(0,5));
    }).catch(()=>{if(active)setCards(null);});
    return ()=>{active=false;};
  },[attempt]);
  if (!cards) return <button onClick={()=>reload(attempt+1)}>未能載入閃卡，按此重試</button>;
  const c=cards[index];
  return <article className="quest-stage"><b>喚醒 · 關鍵字 {index+1} / 5</b>
    {c?<><h2>{c.term} {c.termEn}</h2>{flip && <p>{c.definition}</p>}
      <button className="quest-go" onClick={()=>{if (!flip) setFlip(true); else if(index===4) finish(); else {setFlip(false);setIndex(index+1);}}}>
        {!flip?'揭曉定義':index===4?'迎戰 BOSS':'下一張'}</button></>:'載入中…'}</article>;
}

function campaignHud(l,s) {
  const rate=Math.floor(100*s.hits/(s.turn||1))+'%';
  const damage='傷害 '+s.damage+'/'+l.damage;
  const combo='最高連擊 '+s.best+'/'+l.combo;
  switch(l.kind) {
    case 'elite': return damage+' · '+(l.w%2?combo:'正確率 '+rate+' / 80%');
    case 'combo': return combo;
    case 'accuracy': return '正確率 '+rate+' / 80%';
    case 'survive': return '生存 '+s.turn+'/'+l.count+' · 每 4 連擊回一心';
    case 'awaken': case 'damage': return damage;
    default: return '達標 '+s.points+'/'+l.target;
  }
}

function requestCampaignTicket_(level,ids) {
  return postCheckedMainApi_({action:'campaign_start',level,ids})
    .catch(err=>({ticket:null,error:err?.message||'',serverRejected:!!err?.serverRejected}));
}

function CampaignBattle({level:l,questions,account,onAnswer,saveCampaign,onServerClear,retry,next,back,refreshWallet}) {
  const [awake,wake]=useState(l.kind!=='awaken');
  const [s,setState]=useState(()=>campaignInitial(l));
  const [feedback,show]=useState(null),[result,end]=useState(false),[zoom,enlarge]=useState('');
  const [now,tick]=useState(Date.now),[reward,setReward]=useState(null);
  const [ticketError,setTicketError]=useState(null),[ticketFailed,setTicketFailed]=useState(false);
  const [logSession]=useState(()=>crypto.randomUUID());
  useAnswerSession(questions.map(getQuestionId),logSession);
  const hud=useRef(null);
  const clock=useRef(null),ticket=useRef(null),choices=useRef([]),locked=useRef(false);
  const timed=l.kind==='timed',phase=bossPhase(1000*(1-s.damage/l.damage));
  const limit=l.skill==='frenzy' && phase===3?20:timed?40:60;
  const perQuestion=timed||l.skill==='frenzy';
  const q=questions[feedback?feedback.index:s.turn];
  const remaining=at=>timed?Math.max(0,l.duration-(at-clock.current.start)/1000):l.duration;
  const seconds=at=>Math.ceil(Math.min(timed?remaining(at):Infinity,limit-(at-clock.current.turn)/1000));
  function startTicket() {
    setTicketError(null);
    setTicketFailed(false);
    const req=requestCampaignTicket_(l.n,questions.map(getQuestionId));
    ticket.current=req;
    req.then(res=>{if(!res?.ticket) setTicketError({message:res?.error||'',serverRejected:!!res?.serverRejected});});
    return req;
  }
  useEffect(()=>{
    if (!awake||clock.current) return;
    const at=Date.now();
    clock.current={start:at,turn:at};
    tick(at);
    if (account) startTicket();
  },[awake]);
  async function settle(left) {
    setReward('獎勵結算中…');
    setTicketFailed(false);
    try {
      let issued=await ticket.current;
      if (!issued?.ticket && !timed && !issued?.serverRejected) {
        issued=await startTicket();
      }
      if (!issued?.ticket) {
        setTicketFailed(true);
        const detail=issued?.error;
        setReward('未能取得挑戰票'+(detail?'：'+detail:'，請返回地圖確認解鎖進度再挑戰。'));
        return;
      }
      const res=await postCheckedMainApi_({action:'campaign_finish',ticket:issued.ticket,choices:choices.current,remaining:left});
      const r=res.campaignReward;
      if (!r) throw Error();
      const stars=r.stars??0;
      setState(prev=>({...prev,stars}));
      if (stars) {
        saveCampaign({stars:{[l.n]:stars}});
        onServerClear?.(l.n,stars);
      }
      setReward((r.chest?'已開星星寶箱 · ':'')+'獲得 '+r.coins+' 金幣'+(r.food?'、1 份食物':''));
      refreshWallet();
    } catch (err) {
      setReward(false);
      setTicketError({message:err?.message||'',serverRejected:!!err?.serverRejected});
    }
  }
  function answer(choice) {
    if (locked.current||s.done) return;
    locked.current=true;
    const at=Date.now(),left=remaining(at);
    if (perQuestion && seconds(at)<=0) choice=null;
    const correct=choice===resolveCorrectIndex(q.correctIndex);
    const qualifies=l.kind==='weakpoint'?campaignLocal(l,q.category):l.kind!=='collect'||campaignDiagram(q);
    const after=campaignStep(l,s,correct,qualifies,left);
    choices.current.push(choice);
    clock.current.pause=at;
    recordAnswer({question:q,mode:'campaign',sessionId:logSession,selectedIndex:choice,correctIndex:resolveCorrectIndex(q.correctIndex),
      started:clock.current.turn,explanationViewed:!correct});
    if (after.done) void flushAnswers();
    onAnswer(q,correct);
    enlarge('');
    show({index:s.turn,choice,correct,left,delta:after.damage-s.damage});
    setState(account && after.done?{...after,stars:0}:after);
    tick(at);
    if (after.done) {
      if (!account && after.stars) saveCampaign({stars:{[l.n]:after.stars}});
      if (account) settle(left);
    }
  }
  useEffect(()=>{
    if (!awake||feedback||s.done||!perQuestion) return;
    const timer=setInterval(()=>{
      const at=Date.now();
      tick(at);
      if (seconds(at)<=0) answer(null);
    },200);
    return ()=>clearInterval(timer);
  },[awake,s,feedback]);
  function advance() {
    if (s.done) {end(true);window.scrollTo(0,0);return;}
    const at=Date.now();
    // Pause the overall clock while reading explanations.
    clock.current.start+=Math.min(15000,at-clock.current.pause);
    clock.current.turn=at;
    locked.current=false;
    tick(at);
    show(null);
    enlarge('');
    hud.current?.scrollIntoView?.({block:'start'});
  }
  if (!awake) return <CampaignCards level={l} account={account} finish={()=>wake(true)}/>;
  if (account && !result && !s.done && ticketError?.serverRejected) return <article className="quest-stage">
    <BossArt form={l.n-1} still/><h2>未能取得挑戰票</h2>
    <p role="status">{ticketError.message||'請返回地圖確認解鎖進度再挑戰。'}</p>
    <button className="quest-go" onClick={back}>回地圖</button>
  </article>;
  if (result) {
    const pendingOrFailed=account && (ticketFailed || reward===false || reward==='獎勵結算中…');
    return <article className="quest-stage">
      <BossArt form={l.n-1} phase={3}/><h2>{pendingOrFailed?(ticketFailed?'未能取得挑戰票':'等候確認成績'):s.stars?'第 '+l.n+' 關突破！':'BOSS 逃走咗'}</h2>
      <div className="quest-stars">{[1,2,3].map(i=><span key={i} style={{animationDelay:i*.2+'s'}}>{i<=s.stars?'★':'☆'}</span>)}</div>
      <p>答啱 {s.hits} / {s.turn} · 最高連擊 {s.best}</p>
      {!account?<p>進度已存喺本機，登入後挑戰可領獎。</p>:reward===false?<button onClick={()=>settle(feedback.left)}>未確認獎勵{ticketError?.message?'（'+ticketError.message+'）':''}，按此重試</button>:<p>{reward}</p>}
      {!!s.stars && l.n<100 && <div className="quest-next"><BossArt form={l.n} still/>下一關 · {campaignLevel(l.n+1).goal}</div>}
      <button onClick={back}>回地圖</button>　<button className="quest-go" onClick={retry}>再挑戰</button>
      {!!s.stars && l.n<100 && <button className="quest-go" onClick={next}>下一關 ›</button>}
    </article>;
  }
  const index=feedback?feedback.index:s.turn;
  const token=index+':'+getQuestionId(q);
  const picture=(src,label)=>src && <button className="raid-image" onClick={()=>enlarge(src)}><RaidImage key={token+src} src={src} alt={label}/></button>;
  const correctIndex=resolveCorrectIndex(q.correctIndex);
  return <>
    <article ref={hud} className="quest-hud">
      <div key={s.turn} className={feedback?.correct?'quest-hit':''}><BossArt form={l.n-1} phase={phase}/>
        {feedback?.correct && <strong>−{feedback.delta} HP</strong>}</div>
      <div><b>{l.n} · {monsters[l.n-1][0]}　{Math.max(0,l.damage-s.damage)} HP</b>
        <progress max={l.damage} value={Math.max(0,l.damage-s.damage)}/>
        <small>{l.goal}</small><strong>{campaignHud(l,s)}</strong>
        <small>{campaignSkills[l.skill]||'連擊 ≥3 傷害加倍'} {s.shield?'🛡 '+s.shield:''}</small>
        <small>連擊 ×{s.combo} {(l.kind==='survive'||l.skill==='venom') && '♥'.repeat(s.hearts)}</small>
      </div>
    </article>
    <article key={token} className="quest-question">
      <b>第 {index+1} / {l.count} 題　{l.skill!=='fog'&&q.category}</b>
      {l.kind==='weakpoint' && questions.some(item=>!campaignLocal(l,item.category)) && <small>本章新題不足，已加入相鄰章節，只有本章題計入目標。</small>}
      {perQuestion && clock.current && !feedback && <strong role="timer"> {timed?'餘 '+Math.ceil(remaining(now))+' 秒 · ':''}本題 {Math.max(0,seconds(now))} 秒</strong>}
      <h2>{formatText(q.question||q.title)}</h2>{picture(q.question_img,'題圖')}
      <div className="raid-choices">{resolveOptions(q).map((text,i)=>(text||q['opt_'+i+'_img'])?
        <button key={i} disabled={!!feedback} data-mark={feedback?(i===correctIndex?'right':i===feedback.choice?'wrong':''):''} onClick={()=>answer(i)}>
          <b>{String.fromCharCode(65+i)}</b><span>{formatText(text)}
          {q['opt_'+i+'_img'] && <RaidImage key={token+':'+i+':'+q['opt_'+i+'_img']} src={q['opt_'+i+'_img']} alt="選項圖"/>}</span>
        </button>:null)}</div>
      {feedback && <div role="status"><b>{feedback.correct?'答啱！':(feedback.choice===null?'超時':'答錯')+' · 正解 '+String.fromCharCode(65+correctIndex)}</b>
        {!feedback.correct && <><OptionFeedback question={q} index={feedback.choice}/><p>{formatText(q.explanation||q.hint||'請對照正確答案。')}</p>{picture(q.explanation_img,'詳解圖')}</>}
        <button className="quest-go" onClick={advance}>{s.done?'查看結算':'下一題 ›'}</button></div>}
      <QuestionReport key={token} question={q} mode="campaign" selectedIndex={feedback?.choice}/>
    </article>
    {zoom && <button className="quest-zoom" aria-label="關閉大圖" onClick={()=>enlarge('')}><RaidImage key={zoom} src={zoom} alt="放大題圖"/></button>}
  </>;
}

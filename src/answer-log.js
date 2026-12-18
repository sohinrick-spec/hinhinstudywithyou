const feedbackCache = new Map();
const feedbackReasons = ['答案可能有誤','題目或圖片不清楚','解釋或回饋有誤','其他'];
const answerPrefix = 'bio_answer_event_';
function loadOptionFeedback(ids) {
  const missing = [...new Set(ids.filter(Boolean).map(String))].filter(id=>!feedbackCache.has(id));
  for (let i=0;i<missing.length;i+=100) {
    const batch=missing.slice(i,i+100);
    const response=sendMainApi_({action:'question_feedback',ids:batch}).then(r=>r.json())
      .then(data=>data.questions || {}).catch(()=>({}));
    for (const id of batch) feedbackCache.set(id,response.then(rows=>rows[id]));
  }
}
function OptionFeedback({question,index}) {
  const id=question?.id && String(question.id);
  const [result,setResult]=useState(null);
  useEffect(()=>{
    let active=true;
    if (id && Number.isInteger(index)) {
      loadOptionFeedback([id]);
      feedbackCache.get(id)?.then(row=>{if(active)setResult({id,row})});
    }
    return ()=>{active=false};
  },[id,index]);
  const value=selectedFeedback(result && result.id===id?result.row:null,index);
  return value ? <div className="ink-note whitespace-pre-line"><strong>為何此選項不正確？</strong><p>{value}</p></div> : null;
}
async function answerDigest(value) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}
async function answerIdentity() {
  const name=getAppSession_()?.name || (getGoogleCredential_() && decodeJwtResponse(getGoogleCredential_()).name);
  return name ? answerDigest(name.trim()) : '';
}
function queuedKeys() {
  return Object.keys(localStorage).filter(key=>key.startsWith(answerPrefix)).sort();
}
let pendingAnswer=Promise.resolve();
function recordAnswer({question,mode,sessionId,selectedIndex,correctIndex,started,answeredAt=Date.now(),review=mode==='review',retry=false,confidence='',explanationViewed=false}) {
  if (![selectedIndex,correctIndex].every(i=>Number.isInteger(i)&&i>=0&&i<=3) || !question?.id) return;
  const now=answeredAt, eventId=crypto.randomUUID(), owner=answerIdentity();
  pendingAnswer=pendingAnswer.then(async()=>{
    const event={eventId,answeredAt:new Date(now).toISOString(),questionId:String(question.id),category:String(question.category||''),
      conceptKey:questionConcept(question)?.key||'',mode,sessionId,attemptType:retry?'retry':review?'review':'first',
      selectedIndex,correctIndex,confidence,durationMs:Math.min(600000,Math.max(0,now-started)),hintUsed:false,explanationViewed,
      questionHash:await answerDigest(getQuestionFingerprint(question))};
    localStorage.setItem(answerPrefix+now+'_'+eventId,JSON.stringify({owner:await owner,event}));
    const keys=queuedKeys();
    for (const key of keys.slice(0,Math.max(0,keys.length-500))) localStorage.removeItem(key);
  }).catch(()=>{});
}
let sendingAnswers=false;
async function flushAnswers(lifecycleEvent) {
  if (typeof navigator!=='undefined' && navigator.locks?.request) {
    try { await navigator.locks.request('bio-answer-sync',()=>submitQueuedAnswers(lifecycleEvent)); }
    catch (_) { /* Retry when the browser next permits background work. */ }
  } else await submitQueuedAnswers(lifecycleEvent);
}
async function submitQueuedAnswers(lifecycleEvent) {
  if (sendingAnswers) return;
  sendingAnswers=true;
  try {
    await pendingAnswer;
    const owner=await answerIdentity();
    if (!owner) return;
    const pending=queuedKeys().map(key=>({key,...JSON.parse(localStorage.getItem(key))})).filter(item=>item.event && (!item.owner || item.owner===owner));
    for (let i=0;i<pending.length;i+=100) {
      const batch=pending.slice(i,i+100);
      if (await answerIdentity()!==owner) return;
      for (const row of batch) if (!row.owner) localStorage.setItem(row.key,JSON.stringify({owner,event:row.event}));
      const payload={action:'answer_log_submit',events:batch.map(row=>row.event)};
      if (lifecycleEvent?.type==='pagehide' || document.hidden) {
        const session=getAppSession_();
        const credentials=session?{appSession:session.token}:{googleCredential:getGoogleCredential_()};
        const body=JSON.stringify({...payload,...credentials});
        if (navigator.sendBeacon?.(CONFIG.GOOGLE_SCRIPT_URL,new Blob([body],{type:'text/plain;charset=UTF-8'}))) return;
      }
      const response=await postCheckedMainApi_(payload);
      if (response.accepted+response.duplicates+response.skipped!==batch.length) return;
      for (const row of batch) localStorage.removeItem(row.key);
    }
  } catch (_) { /* Retain unacknowledged events. */ }
  finally {sendingAnswers=false}
}
function useAnswerSession(ids,sessionId) {
  useEffect(()=>{
    if (!sessionId) return;
    feedbackCache.clear();
    loadOptionFeedback(ids);
    return ()=>{void flushAnswers()};
  },[sessionId]);
}
if (typeof window!=='undefined' && typeof document!=='undefined') {
  if (document.readyState==='complete') void flushAnswers();
  for (const event of ['online','pagehide','google-authenticated','load']) window.addEventListener(event,flushAnswers);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)void flushAnswers()});
}
function QuestionReport({question,mode,selectedIndex=null}) {
  const [open,setOpen]=useState(false),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const [reason,setReason]=useState(feedbackReasons[0]),[comment,setComment]=useState('');
  const reportId=useRef(null),dialog=useRef(null);
  useEffect(()=>{if(open)dialog.current?.showModal()},[open]);
  async function act(submit) {
    setBusy(true);
    try {
      const owner=await answerIdentity();
      if (!owner) {setMessage('請先登入學校帳戶以提交回報。');return}
      const key='bio_report_'+owner+'_'+question.id;
      if (Date.now()-Number(localStorage.getItem(key))<86400000) {setOpen(false);setMessage('你已於過去二十四小時內回報此題。');return}
      if (!submit) {setOpen(true);setMessage('');return}
      reportId.current ||= crypto.randomUUID();
      const data=await postCheckedMainApi_({action:'question_report_submit',reportId:reportId.current,questionId:String(question.id),
        category:String(question.category||''),mode,reason,comment,selectedIndex,reportedAt:new Date().toISOString()});
      localStorage.setItem(key,String(Date.parse(data.reportedAt)||Date.now()));
      setMessage(data.duplicate?'你已於過去二十四小時內回報此題。':'已收到回報，謝謝。');setOpen(false);
    } catch(err) {setMessage(err.message?.includes('上限')?err.message:'暫時未能提交回報，請稍後再試。')}
    finally {setBusy(false)}
  }
  if (!question?.id) return null;
  return <div className="my-2 text-sm" onKeyDown={e=>e.stopPropagation()}>
    <button type="button" className="underline" disabled={busy} onClick={()=>act(false)}>回報此題</button>
    {open && <dialog ref={dialog} onCancel={()=>setOpen(false)} aria-label="回報此題" className="m-auto w-11/12 max-w-md p-4 rounded-lg backdrop:bg-black/40 dark:bg-gray-800 dark:text-white">
      <label>回報原因<select value={reason} onChange={e=>setReason(e.target.value)}>{feedbackReasons.map(r=><option key={r}>{r}</option>)}</select></label>
      <label className="block">補充說明（選填，最多五百字）<textarea className="block w-full" maxLength={500} value={comment} onChange={e=>setComment(e.target.value)}/></label>
      {message && <p role="status">{message}</p>}
      <button type="button" disabled={busy} onClick={()=>act(true)}>提交回報</button>　<button type="button" disabled={busy} onClick={()=>setOpen(false)}>取消</button>
    </dialog>}
    {!open && message && <p role="status">{message}</p>}
  </div>;
}

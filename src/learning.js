// All dates are epoch milliseconds. Review intervals are elapsed days.
const REVIEW_DAY = 86400000;
function reviewDueAt(entry) {
  const stage = Number(entry.correctStreak) || 0;
  return Number(entry.nextReviewAt) || (stage ? Number(entry.lastReviewAt || entry.addedAt || 0) +
    [0,1,3,7,14][Math.min(4, stage)] * REVIEW_DAY : 0);
}

function buildDailyPlan(pool, book, history, now = Date.now()) {
  const due = [], weak = [], mixed = [];
  const byChapter = new Map();
  for (const h of history) {
    const counts = byChapter.get(h.category) || [0,0];
    counts[0] += Number(!h.correct);
    counts[1]++;
    byChapter.set(h.category, counts);
  }
  const weakness = q => {
    const [errors,total] = byChapter.get(q.category) || [0,0];
    return (errors + 1) / (total + 2);
  };
  const weakChapters = new Set([...byChapter].filter(([, [errors,total]]) =>
    errors && errors / total >= 0.3).map(([name]) => name));
  for (const q of deduplicateQuestions(pool).filter(isQuestionComplete)) {
    const entry = book[getQuestionId(q)];
    if (entry) {
      if (reviewDueAt(entry) <= now) due.push(q);
    } else if (weakChapters.has(q.category)) weak.push(q);
    else mixed.push(q);
  }
  due.sort((a,b) => reviewDueAt(book[getQuestionId(a)]) - reviewDueAt(book[getQuestionId(b)]));
  weak.sort((a,b) => weakness(b) - weakness(a));
  const pick = [...due.slice(0,5), ...weak.slice(0,3), ...mixed.slice(0,2),
    ...due.slice(5), ...weak.slice(3), ...mixed.slice(2)].slice(0,10);
  return { questions: pick, challenge: weak.filter(q => q.category === weak[0]?.category).slice(0,3), due: pick.filter(q => due.includes(q)).length,
    weak: pick.filter(q => weak.includes(q)).length };
}

function assignmentQuestions(questionPool, assignment) {
  const tokens = assignment.scope.split('|')
    .flatMap(p => p.split(',').map(s => s.trim().toUpperCase()))
    .filter(Boolean);
  return deduplicateQuestions(questionPool.filter(q => {
    const cat = (q.category || '').toUpperCase();
    return tokens.some(tok => {
      // 將 tok 中的點轉義（例如 CH.2 變成 CH\.2）
      const escapedTok = tok.replace(/\./g, '\\.');
      // 使用正則表達式，(?![0-9]) 代表「後面不能緊接著數字」
      // 這樣 CH.2 就不會配對到 CH.27
      const regex = new RegExp(escapedTok + '(?![0-9])');
      return regex.test(cat);
    });
  }));
}

// The caller has already de-duplicated the scope. Reserve one slot per five
// questions for due reviews and use early repeats only if the scope is tiny.
function selectPracticeQuestions(pool, count, book, now = Date.now()) {
  const due = [], early = [], fresh = [];
  for (const q of shuffleArray(pool)) {
    const entry = book[getQuestionId(q)];
    if (!entry) fresh.push(q);
    else if (reviewDueAt(entry) <= now) due.push(q);
    else early.push(q);
  }
  due.sort((a,b) => reviewDueAt(book[getQuestionId(a)]) - reviewDueAt(book[getQuestionId(b)]));
  const slots = Math.min(3, Math.floor(count / 5));
  return shuffleArray([...due.slice(0,slots), ...fresh, ...due.slice(slots), ...early].slice(0,count));
}

function gradeRun(results) {
  const valid = results.filter(r => !r.invalid);
  return { valid, total: valid.length, correct: valid.filter(r => r.isCorrect).length };
}

function hkDay() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0,10);
}

function readLearning(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}

function mergeLearning(local, remote) {
  const rows = new Map();
  for (const h of [...(remote.history || []), ...(local.history || [])]) {
    rows.set(h.event || JSON.stringify(h), h);
  }
  const newest = (local.updated || 0) >= (remote.updated || 0) ? local : remote;
  const draft = (local.draftAt || 0) >= (remote.draftAt || 0) ? local : remote;
  const daily = (local.day || '') >= (remote.day || '') ? local : remote;
  const plans = [local.fixed, remote.fixed].filter(Boolean)
    .sort((a,b) => b.date.localeCompare(a.date) || a.created - b.created);
  const follow = new Map();
  for (const item of [...(remote.follow || []), ...(local.follow || [])]) {
    if (!follow.has(item.id) || follow.get(item.id).at < item.at) follow.set(item.id, item);
  }
  return {...newest, fixed:plans[0], draft:draft.draft, draftAt:draft.draftAt,
    day:daily.day, streak:daily.streak, last:daily.last,
    decorations:[...new Set([...(remote.decorations || []), ...(local.decorations || [])])].slice(-30),
    history:[...rows.values()].sort((a,b) => (a.at || 0)-(b.at || 0)).slice(-150),
    follow:[...follow.values()].sort((a,b) => b.at-a.at).slice(0,300)};
}

function freezePlan(pool, book, saved, date, now) {
  const dueAgain = new Set((saved.follow || []).filter(x => x.due && x.due <= now).map(x => x.id));
  const priority = pool.filter(q => dueAgain.has(getQuestionId(q)) && isQuestionComplete(q));
  const rest = pool.filter(q => !dueAgain.has(getQuestionId(q)));
  const mix = buildDailyPlan(shuffleArray(rest), book, saved.history || [], now);
  const questions = deduplicateQuestions([...priority, ...mix.questions]).slice(0,10);
  const ids = questions.map(getQuestionId);
  const due = ids.filter(id => dueAgain.has(id) || book[id]).length;
  return {date, created:now, ids, challenge:mix.challenge.map(getQuestionId), due,
    weak:Math.min(mix.weak, ids.length - due), follow:Math.min(priority.length, ids.length)};
}

function useDailyLearning(userName, pool, book, screen, ready, source) {
  const key = 'bio_learning_v1:' + (userName || 'guest');
  const cloud = !!userName && userName !== '訪客 (未登入)';
  const [, refresh] = useState(0);
  const state = useMemo(() => {
    const {pending, ...data} = readLearning(key);
    return {data, pending, ready:!cloud, revision:null};
  }, [key, cloud]);
  const publish = useCallback(() => {
    try {
      localStorage.setItem(key, JSON.stringify({...state.data, pending:state.pending}));
      state.storageError = false;
    } catch { state.storageError = true; }
    refresh(n => n+1);
  }, [state, key]);

  useEffect(() => {
    if (!cloud) return;
    let closed = false, running = false, timer;
    const schedule = (ms = 750) => {
      clearTimeout(timer);
      timer = setTimeout(sync, ms);
    };
    async function sync() {
      if (closed || running || !navigator.onLine || !accountCredential_(userName)) return;
      running = true;
      const snapshot = state.pending && state.revision !== null ? state.data : null;
      try {
        const response = await postCheckedMainApi_({action:'study_progress', revision:state.revision, snapshot});
        if (closed || !Number.isInteger(response.revision)) return;
        state.revision = response.revision;
        if (response.snapshot) {
          state.data = mergeLearning(state.data, response.snapshot);
          if (!state.revision && state.data.history?.length) state.pending = true;
        } else if (snapshot === state.data) state.pending = false;
        if (state.pending) schedule(250);
      } catch { /* Keep pending locally and retry on reconnect. */ }
      finally {
        running = false;
        if (!closed) { state.ready = true; publish(); }
      }
    }
    state.schedule = schedule;
    const fallback = setTimeout(() => { state.timeout = true; state.ready = true; refresh(n => n+1); }, 4500);
    const retry = setInterval(() => { if (state.pending || state.revision === null) sync(); }, 15000);
    const onHide = () => { if (document.hidden && state.pending) sync(); };
    window.addEventListener('online', sync);
    window.addEventListener('focus', sync);
    window.addEventListener('google-authenticated', sync);
    document.addEventListener('visibilitychange', onHide);
    sync();
    return () => {
      closed = true;
      clearTimeout(fallback);
      clearTimeout(timer);
      clearInterval(retry);
      window.removeEventListener('online', sync);
      window.removeEventListener('focus', sync);
      window.removeEventListener('google-authenticated', sync);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [state, publish, cloud, userName]);

  const save = useCallback((patch, urgent) => {
    state.data = {...state.data, ...patch};
    state.pending = cloud;
    publish();
    state.schedule?.(urgent ? 0 : 750);
  }, [state, cloud, publish]);
  const checkpoint = useCallback(draft => {
    save({draft, draftAt:Date.now()}, !draft);
  }, [save]);
  const today = hkDay();
  useEffect(() => {
    if (screen !== 'start') return;
    const timer = setInterval(() => refresh(n => n+1), 60000);
    return () => clearInterval(timer);
  }, [screen]);
  const saved = state.data;
  const fixed = saved.fixed;
  const byId = useMemo(() => new Map(pool.map(q => [getQuestionId(q), q])), [pool]);
  useEffect(() => {
    if (!userName || screen !== 'start' || pool.length === 0 || !state.ready ||
        (!ready && cloud && navigator.onLine && !state.pending && !state.timeout) ||
        fixed?.date === today) return;
    // A fast home response may arrive one render before the cloud wrong book.
    const mergedBook = !Object.keys(book).length && ready?.wrongBook ? ready.wrongBook : book;
    const next = freezePlan(pool, mergedBook, state.data, today, Date.now());
    if (next.ids.length) save({fixed:next});
  }, [userName, screen, ready, cloud, pool, book, state, state.ready, state.timeout, fixed, today, save]);
  const plan = useMemo(() => {
    if (screen !== 'start') return null;
    const valid = fixed?.date === today;
    const questions = valid ? fixed.ids.map(id => byId.get(id)) : [];
    const complete = questions.every(Boolean);
    return {...fixed, questions:complete ? questions : [], missing:!complete,
      challenge:valid ? fixed.challenge.map(id => byId.get(id)).filter(Boolean) : [],
      done:saved.day === today, last:saved.last, streak:saved.streak || 0,
      source, pending:state.pending, storageError:state.storageError, draft:saved.draft};
  }, [screen, today, fixed, byId, saved, source, state.pending, state.storageError]);
  const record = useCallback((rows, daily, run = crypto.randomUUID()) => {
    const now = Date.now();
    const saved = {...state.data, updated:now};
    const answers = rows.filter(r => !r.skipped);
    const follow = new Map((saved.follow || []).map(item => [item.id,item]));
    const history = answers.map((r,i) => {
      const id = getQuestionId(r.detail);
      const needsReview = !r.isCorrect || ['guess','unsure'].includes(r.confidence);
      const previous = follow.get(id);
      if (needsReview || (previous?.due && previous.due <= now)) {
        follow.set(id, {id, at:now, due:needsReview ? Date.parse(hkDay() + "T00:00:00+08:00") + 7 * REVIEW_DAY : 0});
      }
      return {event:run + ':' + i, at:now, id, category:r.detail.category, correct:r.isCorrect, confidence:r.confidence};
    });
    saved.follow = Array.from(follow.values()).sort((a,b) => b.at-a.at).slice(0,300);
    if (answers.length) {
      const wins = answers.filter(r => r.isCorrect).length;
      saved.encouragement = wins === answers.length ? '全對！一齊挑戰下一章啦。' :
        '今次答啱 ' + wins + ' 題，一齊重溫 ' + (answers.find(r => !r.isCorrect)?.detail.category || '錯題') + ' 啦！';
      const chapters = new Set(saved.decorations || []);
      for (const category of new Set(history.map(h => h.category).filter(Boolean))) {
        const group = history.filter(h => h.category === category);
        if (group.length >= 3 && group.every(h => h.correct)) chapters.add(category);
      }
      saved.decorations = [...chapters].slice(-30);
    }
    const events = new Map(history.map(h => [h.event,h]));
    saved.history = [...(saved.history || []).filter(h => !events.has(h.event)), ...history].slice(-150);
    if (daily && answers.length && answers.length === rows.length) {
      const today = hkDay();
      if (saved.day !== today) {
        saved.streak = Date.parse(today) - Date.parse(saved.day) === REVIEW_DAY ? (saved.streak || 0) + 1 : 1;
        saved.day = today;
      }
      saved.last = answers.filter(r => r.isCorrect).length + '/' + answers.length;
    }
    save(saved, true);
  }, [state, save]);
  return {plan, record, checkpoint};
}

function DailyLearningCard({plan, start, resume, discard, study, toggle, signedIn}) {
  if (!plan) return null;
  const {questions, due, weak, done, streak, last} = plan;
  const count = questions.length;
  return <section className="bio-daily" aria-label="今日計劃">
    {plan.source === 'saved' && <p className="ink-note" role="status">○ 使用上次儲存嘅題庫，部分圖片需連線。</p>}
    {plan.source === 'papers' && <p className="ink-note" role="status">○ 暫時只提供歷屆試題。</p>}
    {plan.storageError && <p className="ink-note" role="alert">裝置無法儲存進度，請保持連線。</p>}
    {plan.missing && <p className="ink-note">今日部分題目未載入，請連線更新題庫。</p>}
    {plan.draft && <section className="ink-resume" aria-label="未完成練習">
      <div><strong>{plan.draft.title || '未完成練習'}</strong>
        <p>已答 {plan.draft.answers.length} / {plan.draft.ids.length} 題 · {plan.pending ? '待同步' : signedIn ? '已同步' : '本機儲存'}</p></div>
      <button type="button" className="ink-primary" onClick={() => resume(false)}>繼續練習</button>
      <button type="button" onClick={() => resume(true)}>重新開始</button>
      <button type="button" onClick={discard}>放棄</button>
    </section>}
    <div className="bio-banner">
      <img className="bio-art" alt="" src="./assets/study-flask.svg"/>
      <div className="bio-duration"><StudyIcon name="clock"/>
        {count ? `約 ${Math.ceil(count * 0.8)} 分鐘` : plan.missing ? '待更新' : '正在準備題目…'}
        {done && ` · 連續 ${streak} 日 ${streak >= 7 ? '🏆' : ''}`}
      </div>
      <h1>{done ? '今日計劃已完成' : '今日溫習計劃'}</h1>
      {plan.follow > 0 && <p>包括 {plan.follow} 題一週重測</p>}
      {done && <p>今次答啱 {last}，聽日再一齊溫！</p>}
      {count > 0 && <>
        <p>到期重溫 {due} · 弱項 {weak} · 綜合 {count-due-weak}</p>
        <button type="button" onClick={() => start(questions)}>
          {done ? '再練習' : '開始'} {count} 題 <StudyIcon name="arrow"/>
        </button>
      </>}
    </div>
    <div className="bio-mode">
      <label><select aria-label="自主練習模式" value={study ? 'study' : 'quick'} onChange={e => toggle(e.target.value === 'study')}>
        <option value="study">學習模式</option><option value="quick">快速模式</option>
      </select><StudyIcon name="down"/></label>
      <small>{study ? '答錯時暫停睇詳解' : '自動跳到下一題'}。<span>老師任務沿用快速模式。</span></small>
    </div>
    {signedIn && count > 0 && <div className="bio-reward">每日首次完成並同步獲 1 份寵物糧，重溫到期題答對加親密度。</div>}
  </section>;
}

function confidenceLabel(row) {
  if (row.skipped || row.invalid) return '';
  if (row.confidence === 'sure' && !row.isCorrect) return '有把握但答錯';
  if (row.confidence === 'guess' && row.isCorrect) return '估中 · 再確認';
  return row.confidence === 'unsure' ? '未有把握' : '';
}

function chapterSettings(category) {
  const core = String(category).match(/Ch\.\s*(\d+)/i);
  if (core) return {enableCore:true, selectedChapters:[Number(core[1])], enableElective:false, selectedElectives:[]};
  const elective = String(category).match(/\bE[124]\b/i);
  return elective ? {enableCore:false, selectedChapters:[], enableElective:true, selectedElectives:[elective[0].toUpperCase()]} : null;
}

function OptionFeedback({question, index}) {
  if (index == null) return null;
  const explanation = question.optionExplanations?.[index] || question.option_explanations?.[index] ||
    question['opt_' + index + '_explanation'];
  return explanation ? <p className="ink-note">所選答案嘅問題 · {formatText(explanation)}</p> : null;
}

function similarPractice(results, pool) {
  const focus = results.filter(r => !r.skipped && (!r.isCorrect || confidenceLabel(r)))
    .sort((a,b) => Number(b.confidence === 'sure') - Number(a.confidence === 'sure'));
  const used = new Set(results.map(r => getQuestionFingerprint(r.detail)));
  const ids = new Set(results.map(r => getQuestionId(r.detail)));
  for (const category of new Set(focus.map(r => r.detail.category))) {
    const choices = pool.filter(q => q.category === category && !ids.has(getQuestionId(q)) &&
      !used.has(getQuestionFingerprint(q)) && isQuestionComplete(q));
    if (choices.length) return shuffleArray(deduplicateQuestions(choices)).slice(0,3);
  }
  return [];
}

function ReviewActions({results, pool, onSimilar}) {
  const retry = useMemo(() => similarPractice(results, pool), [results, pool]);
  const focus = results.filter(r => !r.skipped && (!r.isCorrect || confidenceLabel(r)));
  if (!focus.length) return null;
  return <section className="ink-panel">
    <h3>重點重溫</h3>
    <p>有把握但答錯 {focus.filter(r => r.confidence === 'sure').length} 題 · 估中 {focus.filter(r => r.isCorrect && r.confidence === 'guess').length} 題</p>
    <p>{focus.length} 題需要再確認，完成計分或複習後，一週後會優先排入每日計劃。</p>
    {retry.length > 0 && <button type="button" className="ink-primary" onClick={() => onSimilar(retry)}>
      再練 {retry[0].category} 同類題 · {retry.length} 題
    </button>}
  </section>;
}

function monthActivity(records, month) {
  const days = {};
  let correct = 0, total = 0;
  for (const row of records) {
    const date = extractRecordDateStr(row);
    const mark = parseScoreTotal(row);
    if (!date.startsWith(month + '-') || !mark) continue;
    const day = Number(date.slice(-2));
    days[day] = (days[day] || 0) + mark.total;
    correct += mark.score;
    total += mark.total;
  }
  return {days, total, active:Object.keys(days).length, rate:total ? correct / total * 100 : null};
}

function ActivityCalendar({records}) {
  const [offset, setOffset] = useState(0);
  const today = hkDay();
  const [y,m] = today.split('-').map(Number);
  const first = step => new Date(Date.UTC(y,m-1+step,1));
  const month = step => first(step).toISOString().slice(0,7);
  const {days, total, active, rate} = monthActivity(records, month(offset));
  const previous = monthActivity(records, month(offset-1)).rate;
  const delta = previous != null && rate != null ? rate-previous : null;
  const count = (first(offset+1)-first(offset))/REVIEW_DAY;
  return <section className="ink-panel" aria-label="溫習月曆">
    <div className="ink-month">
      <button aria-label="上個月" disabled={offset <= -2} onClick={() => setOffset(offset-1)}>←</button>
      <h3 aria-live="polite">{month(offset)} 溫習月曆</h3>
      <button aria-label="下個月" disabled={offset === 0} onClick={() => setOffset(offset+1)}>→</button>
    </div>
    <p>溫習 {active} 日 · 共 {total} 題 · 正確率 {rate == null ? '—' : rate.toFixed(1)+'%'}</p>
    <p>{delta == null || offset === -2 ? '未有足夠資料比較上月' : '較上月 ' + (delta >= 0 ? '+' : '') + delta.toFixed(1) + ' 個百分點'}</p>
    <div className="ink-calendar">
      {Array.from('一二三四五六日', d => <span key={d}>{d}</span>)}
      {Array.from({length:count},(_,i) =>
        <div key={i} style={i === 0 ? {gridColumnStart:1+(first(offset).getUTCDay()+6)%7} : undefined}
          className={days[i+1] ? 'studied' : ''} aria-current={offset === 0 && i+1 === Number(today.slice(-2)) ? 'date' : undefined}>
          {i+1}<strong>{days[i+1] ? days[i+1]+'題' : ''}</strong>
        </div>)}
    </div>
    <small>按香港日期統計近 90 日已同步嘅 MC 成績。粗框為今日。</small>
  </section>;
}

function ImprovementBoard({rows, loading}) {
  return <section className="ink-panel">
    <h3>每週進步榜</h3>
    <p>星期一起計，今週同上週各答滿 10 題，按正確率上升嘅百分點排名。</p>
    {loading ? <p>載入中…</p> : !rows.length ? <p>暫時未有符合條件嘅紀錄。</p> :
      <ol>{rows.map((student,i) => <li className="ink-rank" key={student.name}>
        <span>{i+1}　{shortenName(student.name)}</span><strong>+{student.change.toFixed(1)} 個百分點</strong>
      </li>)}</ol>}
  </section>;
}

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

function useDailyLearning(userName, pool, book, screen) {
  const key = 'bio_learning_v1:' + (userName || 'guest');
  const [minute, tick] = useState(0);
  useEffect(() => {
    if (screen !== 'start') return;
    const timer = setInterval(() => tick(n => n + 1), 60000);
    return () => clearInterval(timer);
  }, [screen]);
  const plan = useMemo(() => {
    if (screen !== 'start') return null;
    const saved = readLearning(key);
    const history = Array.isArray(saved.history) ? saved.history : [];
    const result = buildDailyPlan(shuffleArray(pool || []), book, history);
    return {...result, done: saved.day === hkDay(), last: saved.last, streak: saved.streak || 0};
  }, [key, screen, pool, book, minute]);
  const record = useCallback((rows, daily) => {
    const saved = readLearning(key);
    const answers = rows.filter(r => !r.skipped);
    const history = answers.map(r => ({category:r.detail.category, correct:r.isCorrect}));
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
    saved.history = [...(saved.history || []), ...history].slice(-150);
    if (daily && answers.length && answers.length === rows.length) {
      const today = hkDay();
      if (saved.day !== today) {
        saved.streak = Date.parse(today) - Date.parse(saved.day) === REVIEW_DAY ? (saved.streak || 0) + 1 : 1;
        saved.day = today;
      }
      saved.last = answers.filter(r => r.isCorrect).length + '/' + answers.length;
    }
    try { localStorage.setItem(key, JSON.stringify(saved)); } catch {}
  }, [key]);
  return {plan, record};
}

function DailyLearningCard({plan, start, study, toggle, signedIn}) {
  if (!plan) return null;
  const {questions, due, weak, done, streak, last} = plan;
  const count = questions.length;
  return <section className="my-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 p-4 text-left text-emerald-950 dark:text-emerald-100 border border-emerald-200 dark:border-emerald-800">
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-bold">{done ? '✓ 今日計劃已完成' : '今日溫習計劃'}</h2>
      {done && <small>連續 {streak} 日 {streak >= 7 && '🏆'}</small>}
    </div>
    {done && <p className="text-sm mt-1">🐾 今次答啱 {last}，聽日再一齊溫！</p>}
    {count > 0 && <>
      <p className="text-sm my-2">到期錯題 {due} · 弱項 {weak} · 綜合 {count-due-weak}　約 {Math.ceil(count*0.8)} 分鐘</p>
      <button type="button" className="w-full min-h-11 font-bold rounded-xl bg-emerald-700 text-white" onClick={() => start(questions)}>
        {done ? '再練習' : '開始'} {count} 題
      </button>
      {signedIn && <p className="text-xs mt-2">🐾 每日首次完成並同步可得 1 份寵物糧。按時重溫答對可增加親密度。</p>}
    </>}
    <fieldset className="mt-3 flex gap-2 text-sm">
      <legend className="sr-only">自主練習模式</legend>
      {['學習模式','快速模式'].map((name,i) => <button key={name} type="button"
        className={'flex-1 rounded-lg min-h-11 border ' + (study === !i ? 'bg-emerald-800 text-white' : 'border-emerald-400')}
        aria-pressed={study === !i} onClick={() => toggle(!i)}>{name}</button>)}
    </fieldset>
    <p className="text-xs mt-2">{study ? '自主練習答錯時停低睇解釋。' : '答題後自動前進，完成後再檢討。'} 老師任務維持快速模式。</p>
  </section>;
}

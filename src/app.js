const TeacherStatsScreen = React.lazy(() => import('virtual:hinhin-teacher'));
const AssignmentAdminScreen = React.lazy(() =>
  import('virtual:hinhin-assignments').then((m) => ({ default: m.AssignmentAdminScreen }))
);
const AssignmentReportScreen = React.lazy(() =>
  import('virtual:hinhin-assignments').then((m) => ({ default: m.AssignmentReportScreen }))
);
const PetArena = React.lazy(() => import('virtual:hinhin-arena'));
const FlashcardDeckScreen = React.lazy(() => import('virtual:hinhin-flashcards'));
const WrongBookScreen = React.lazy(() =>
  import('virtual:hinhin-review-shop').then((m) => ({ default: m.WrongBookScreen }))
);
const ShopScreen = React.lazy(() =>
  import('virtual:hinhin-review-shop').then((m) => ({ default: m.ShopScreen }))
);

function LazyScreenFallback() {
  return (
    <div className="glass-panel p-8 rounded-3xl shadow-lg text-center max-w-sm w-full">
      <i className="fas fa-spinner fa-spin text-2xl text-indigo-600 dark:text-indigo-300 mb-3"></i>
      <p className="text-sm font-bold text-gray-700 dark:text-gray-200">正在載入模組...</p>
    </div>
  );
}

class LazyChunkErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error) {
    console.warn('[LazyChunk] 模組載入失敗:', error);
  }
  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div role="alert" className="glass-panel p-8 rounded-3xl shadow-lg text-center max-w-md w-full space-y-4">
        <p className="text-lg font-extrabold text-gray-800 dark:text-gray-100">頁面載入失敗</p>
        <p className="text-sm text-gray-600 dark:text-gray-300">可能剛發佈了新版本或網絡中斷，請重新整理頁面。</p>
        <div className="flex gap-2 justify-center">
          <button type="button" onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm">
            重新載入
          </button>
          {this.props.onReset && (
            <button type="button" onClick={() => { this.setState({ hasError: false }); this.props.onReset(); }}
              className="px-4 py-2 rounded-xl bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 font-bold text-sm">
              返回主頁
            </button>
          )}
        </div>
      </div>
    );
  }
}

function BiologyFlashcardApp() {

  const toast = useToast();
  const [gameState, setGameState] = useState('start');
  const [flashcardLaunchConfig, setFlashcardLaunchConfig] = useState({ direction: 'term-to-def', autoStart: false });
  const [userName, setUserName]   = usePersistedUser();
  const [isGuest, setIsGuest]     = useState(false);
  // Don't initialise village storage or its listeners until the first visit.
  // Keep the session mounted during a round of platform practice.
  const [villageOpen, setVillageOpen] = useState(null);
  useEffect(() => { setVillageOpen(null); }, [userName, isGuest]);
  const [isDark, setIsDark]       = useDarkMode();

  /* 🆕 任務功能：當前正在做的任務、查看中的成績單 */
  const [activeAssignment, setActiveAssignment] = useState(null);
  const [viewingAssignment, setViewingAssignment] = useState(null);

  /* 🔐 管理員解鎖狀態 + 登入 Modal */
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [adminModal, setAdminModal] = useState({ open: false, target: null, pwd: '', loading: false, error: '' });

  /* 🆕 限時任務（speedrun）狀態 */
  const [speedrunRemainingMs, setSpeedrunRemainingMs] = useState(0);
  const speedrunEndedRef = useRef(false);

  const { isOnline, justReconnected } = useOnlineStatus();

  const [lastScope, setLastScope] = useState('');

  // 🆕 [H2 修復] 記錄最近一次成績上傳完成的時間戳，用於週榜去重
  const [currentRunSubmittedAt, setCurrentRunSubmittedAt] = useState(null);
  const currentRunScore = useRef(null);
  const [dailyReward, setDailyReward] = useState(null);
  const [updateAvailable, setUpdateAvailable] = useState(null);
  const [openedApps, setOpenedApps] = useState(() => ({}));

  useEffect(() => {
    const onUpdate = (event) => {
      if (event.detail?.version) setUpdateAvailable(event.detail);
    };
    window.addEventListener('app-update-available', onUpdate);
    return () => window.removeEventListener('app-update-available', onUpdate);
  }, []);

  useEffect(() => {
    if (gameState === 'flipped' || gameState === 'simulation' || gameState === 'reflection') {
      setOpenedApps(prev => (prev[gameState] ? prev : { ...prev, [gameState]: true }));
    }
  }, [gameState]);

  const [isWrongBookMode, setIsWrongBookMode] = useState(false);
  const [currentWrongStreak, setCurrentWrongStreak] = useState(0);
  const wrongBookRemovedRef = useRef(0);
  const wrongBookCoinsRef = useRef(0);

  // 🆕 累計答對題目數（錯題本×2）— 以雲端為唯一真實來源
  const [cumulativeCorrect, setCumulativeCorrect] = useState(0);

  const [settings, setSettings] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('bio_last_scope_v1') || 'null');
      if (saved && typeof saved === 'object') {
        return {
          enableCore: saved.enableCore !== undefined ? Boolean(saved.enableCore) : true,
          selectedChapters: Array.isArray(saved.selectedChapters) && saved.selectedChapters.length ? saved.selectedChapters : [...ALL_CHAPTERS],
          enableElective: Boolean(saved.enableElective),
          selectedElectives: Array.isArray(saved.selectedElectives) ? saved.selectedElectives : [],
          count: Number(saved.count) || CONFIG.QUESTIONS_PER_SESSION,
          showHints: saved.showHints !== undefined ? Boolean(saved.showHints) : true,
          dseOnly: Boolean(saved.dseOnly)
        };
      }
    } catch (_) {}
    return {
      enableCore: true,
      selectedChapters: [...ALL_CHAPTERS],
      enableElective: false,
      selectedElectives: [],
      count: CONFIG.QUESTIONS_PER_SESSION,
      showHints: true,
      dseOnly: false
    };
  });

  const lastSavedScopeLabel = useMemo(() => {
    const parts = [];
    if (settings.enableCore && settings.selectedChapters?.length) {
      parts.push(
        settings.selectedChapters.length === ALL_CHAPTERS.length
          ? '全核心'
          : settings.selectedChapters.slice(0, 3).map(c => `Ch.${c}`).join(', ') + (settings.selectedChapters.length > 3 ? ` 等${settings.selectedChapters.length}課` : '')
      );
    }
    if (settings.enableElective && settings.selectedElectives?.length) {
      parts.push(settings.selectedElectives.join(', '));
    }
    const scopeTxt = parts.join(' + ') || '全核心';
    return `${scopeTxt}${settings.dseOnly ? ' · 只做DSE' : ''} · ${settings.count || CONFIG.QUESTIONS_PER_SESSION} 題`;
  }, [settings]);

  // 同步深色模式到整合式子應用 iframe
  const syncEmbeddedTheme = useCallback((iframeEl) => {
    try {
      iframeEl?.contentWindow?.postMessage({ type: 'hinhin-theme', isDark }, window.location.origin);
    } catch (_) {}
  }, [isDark]);

  useEffect(() => {
    document.querySelectorAll('iframe[data-embedded-app="true"]').forEach(syncEmbeddedTheme);
  }, [isDark, gameState, syncEmbeddedTheme]);

  const [questions, setQuestions]   = useState([]);
  const [currentIndex, setIndex]    = useState(0);
  const [results, setResults]       = useState([]);
  const lastSubmittedIndexRef = useRef(-1);
  const answerAdvanceTimerRef = useRef(null);
  const skipRequestRef = useRef(null);
  const [isSkipping, setIsSkipping] = useState(false);
  const [timerStart, setTimerStart] = useState(0);
  const [timerMs, setTimerMs]       = useState(0);
const [mySkipCards, setMySkipCards] = useState(0);
  const [comboCount, setComboCount] = useState(0);
  const [showComboEffect, setShowComboEffect] = useState(null); // null | 3 | 5

  const { pool: questionPool, source: bankSource, error: questionError, reload: reloadQuestions } = useQuestionPool();
  const { data: leaderboardData, loading: loadingRank, error: leaderboardError, refetch: refetchLeaderboard } = useLeaderboard(userName);

  const { wrongBook, count: wrongBookCount, addWrong, recordReviewAnswer, removeFromBook, updateNote } =
    useWrongBook(userName, leaderboardData, isOnline, refetchLeaderboard);
  const [debugInfo, setDebugInfo] = useState({ error: null });

  const {scoreQueue, pendingSubmitCount, saveScoreQueue, uploadPendingScores, queueAssignment} =
    useSubmissions(userName, isGuest, isOnline, toast, refetchLeaderboard, currentRunScore, setCurrentRunSubmittedAt, setDailyReward);
  const [campaignStart,setCampaignStart]=useState(null);
  const {plan, saveCampaign, record, checkpoint, follow, learning, decorate, addMerits, recordRaid, byId} = useDailyLearning(userName, questionPool, wrongBook,
    gameState, leaderboardData || leaderboardError, bankSource);
  const runId = useRef(null);
  const runOwner = useRef(null);
  const restoredFinal = useRef(false);
  const nextStep = useRef(null);
  const dailyRun = useRef(false);
  const answerMode = isWrongBookMode?'review':activeAssignment?'assignment':dailyRun.current?'daily':'practice';
  useAnswerSession(questions.map(getQuestionId),gameState==='playing'?runId.current:null);
  const customScope = useRef(null);
  const [study, setStudy] = useState(() => readLearning('bio_study').enabled !== false);
  useImagePreload(questions, currentIndex, CONFIG.PRELOAD_AHEAD);

  React.useLayoutEffect(() => {
    window.dispatchEvent(new CustomEvent('home-update-state', {
      detail: gameState === 'start' && !pendingSubmitCount
    }));
    return () => window.dispatchEvent(new CustomEvent('home-update-state', { detail: false }));
  }, [gameState, pendingSubmitCount]);

  const { tabSwitchCount, perQuestionTimesRef, recordAnswerTime, resetAntiCheat, getCheatReport } =
    useAntiCheat(gameState, currentIndex, isWrongBookMode);

  /* 🆕 memoize 當前使用者，避免多處重複查找 */
  const currentUser = useMemo(() => findUser(leaderboardData, userName), [leaderboardData, userName]);

  // 🆕 老師身份自動視為管理員
  const isTeacherUser = useMemo(() => isTeacher(userName), [userName]);
  const villageRelease = typeof __MISTBUD_RELEASE__ !== 'undefined' && __MISTBUD_RELEASE__;
  const villagePreview = !isGuest && (villageRelease || (typeof __MISTBUD_PREVIEW__ !== 'undefined' && __MISTBUD_PREVIEW__ && isTeacherUser));
  // 🆕 最終管理員權限 = 老師登入 或 密碼解鎖
  const isAdmin = isAdminUnlocked || isTeacherUser;

  /* ============================================================
   * 🆕 限時任務 (speedrun) 邏輯 — 必須放喺所有 state 宣告之後！
   * ============================================================ */

  const isSpeedrun = !!(activeAssignment && activeAssignment.taskType === 'speedrun');
  const speedrunTargetCorrect = isSpeedrun ? Number(activeAssignment.targetCorrect || 0) : 0;
  const speedrunTimeLimitMs   = isSpeedrun ? Number(activeAssignment.timeLimitMin || 0) * 60000 : 0;

  // 即時計算當前正確題數（給限時任務用）
  const currentCorrectCount = useMemo(
    () => results.filter(r => r.isCorrect).length,
    [results]
  );

  // 限時任務的結算函式（先宣告，後面 useEffect 先用得到）
  const finishSpeedrun = useCallback((success, finalResults) => {
    if (speedrunEndedRef.current) return;
    speedrunEndedRef.current = true;
    clearTimeout(answerAdvanceTimerRef.current);
    const timeUsed = Date.now() - timerStart;
    setTimerMs(timeUsed);
    setDebugInfo({ error: null });

    const {valid, correct:correctCnt} = gradeRun(finalResults);
    if (!valid.length && finalResults.length) {
      toast('本輪沒有有效題目，不計分，請通知老師。','warning',5000);
      setGameState('start');
      return;
    }
    record(valid, false);

    const parts = [];
    if (settings.enableCore && settings.selectedChapters.length > 0) {
      parts.push(settings.selectedChapters.map(c => `Ch.${c}`).join(', '));
    }
    if (settings.enableElective && settings.selectedElectives.length > 0) {
      parts.push(settings.selectedElectives.join(', '));
    }
    const scopeStr = activeAssignment ? activeAssignment.scope : customScope.current || parts.join(' | ');
    setLastScope(scopeStr);

    if (success) {
      toast(`🏆 達標！在時限內答對 ${correctCnt} 題！`, "success", 4000);
    } else {
      toast(`⏱️ 挑戰結束！本次答對 ${correctCnt}/${speedrunTargetCorrect} 題`,
            correctCnt >= speedrunTargetCorrect ? "success" : "warning", 4000);
    }

    if (userName && !isGuest && userName !== "訪客 (未登入)" && activeAssignment) {
      queueAssignment({
        assignmentId: activeAssignment.id,
        studentName: userName,
        score: correctCnt,
        total: valid.length,
        timeMs: timeUsed
      });
    }

    setGameState('result');
  }, [timerStart, settings, activeAssignment, userName, isGuest,
      speedrunTargetCorrect, toast, refetchLeaderboard, queueAssignment, record]);

  // 限時任務倒數 + 時間到自動結束
  useEffect(() => {
    if (gameState !== 'playing' || !isSpeedrun) return;

    const updateCountdown = () => {
      const remaining = Math.max(0, speedrunTimeLimitMs - (Date.now() - timerStart));
      setSpeedrunRemainingMs(remaining);
      if (remaining === 0) finishSpeedrun(false, results);
    };
    updateCountdown();
    const tick = setInterval(updateCountdown, 250);
    return () => clearInterval(tick);
  }, [gameState, isSpeedrun, timerStart, speedrunTimeLimitMs, finishSpeedrun, results]);

  /* ============================================================
   * 以下保持原本所有邏輯不變
   * ============================================================ */

  /* 🆕 從 leaderboardData 衍生「待辦任務 / 已交任務」（依目標過濾） */
  const myAssignments = useMemo(() => {
    if (!leaderboardData) return { pending: [], submitted: [], submissionMap: {} };
    const all = leaderboardData.assignments || [];
    const subs = leaderboardData.mySubmissions || [];

    const isTeacherViewer = isTeacher(userName);
    const myForm    = getStudentForm(userName);
    const myShortLC = shortenName(userName).toLowerCase();

    const targeted = isTeacherViewer ? all : all.filter(a => {
      if (a.targetStudents && Array.isArray(a.targetStudents) && a.targetStudents.length > 0) {
        return a.targetStudents.some(t =>
          shortenName(String(t || '')).toLowerCase() === myShortLC
        );
      }
      if (a.targetForm && a.targetForm !== 'All' && String(a.targetForm) !== String(myForm)) {
        return false;
      }
      return true;
    });

    const submittedIds = new Set(subs.map(s => s.assignmentId));
    const submissionMap = {};
    for (let i = 0; i < subs.length; i++) submissionMap[subs[i].assignmentId] = subs[i];

    return {
      pending: targeted.filter(a => !submittedIds.has(a.id)),
      submitted: targeted.filter(a => submittedIds.has(a.id)),
      submissionMap
    };
  }, [leaderboardData, userName]);

  // 從雲端同步累計答對題目數
  useEffect(() => {
    if (!userName || userName === "訪客 (未登入)") {
      setCumulativeCorrect(0);
      return;
    }
    if (leaderboardData && typeof leaderboardData.cumulativeCorrect === 'number') {
      setCumulativeCorrect(leaderboardData.cumulativeCorrect);
    }
  }, [userName, leaderboardData]);

  const shownReportRewardsRef = useRef(new Set());
  useEffect(() => {
    const reward = leaderboardData?.reportReward;
    if (!reward || !(reward.coins > 0)) return;
    const ids = Array.isArray(reward.reportIds) ? reward.reportIds.filter(Boolean) : [];
    const unseen = ids.length ? ids.filter(id => !shownReportRewardsRef.current.has(id)) : [];
    if (ids.length && !unseen.length) return;
    unseen.forEach(id => shownReportRewardsRef.current.add(id));
    const count = unseen.length || Number(reward.count) || 1;
    const coins = count === Number(reward.count) ? Number(reward.coins) : count * 100;
    const msg = count === 1
      ? '多謝你回報，題目已修正，獎勵 100 金幣'
      : `多謝你回報，題目已修正，獎勵 ${coins} 金幣（${count} 條回報）`;
    toast(msg, 'success', 6000);
  }, [leaderboardData, toast]);

  useEffect(() => {
    if (!isWrongBookMode) return;
    const q = questions[currentIndex];
    if (!q) return;
    const id = getQuestionId(q);
    if (id && wrongBook[id]) {
      setCurrentWrongStreak(wrongBook[id].correctStreak || 0);
    } else {
      setCurrentWrongStreak(0);
    }
  }, [currentIndex, isWrongBookMode, questions, wrongBook]);

  const filterPoolFor = useCallback((cfg) => {
    const out = [];
    for (let i = 0; i < questionPool.length; i++) {
      const q = questionPool[i];
      if (cfg.dseOnly && !isDseQuestion(q)) continue;
      const cat = q.category || "";
      const isElective = cat.toUpperCase().startsWith("E");
      if (isElective) {
        if (!cfg.enableElective) continue;
        const em = cat.match(/^(E\d+)\b/i);
        if (em && cfg.selectedElectives.includes(em[1].toUpperCase())) out.push(q);
        continue;
      }
      const m = cat.match(/Ch\.\s*(\d+)/i);
      if (m) {
        if (!cfg.enableCore) continue;
        if (cfg.selectedChapters.includes(parseInt(m[1]))) out.push(q);
      }
    }
    return out;
  }, [questionPool]);

  const scopedCounts = useMemo(() => {
    const baseCfg = { ...settings, dseOnly: false };
    const allFiltered = deduplicateQuestions(filterPoolFor(baseCfg));
    const dseFiltered = allFiltered.filter(isDseQuestion);
    return { allCount: allFiltered.length, dseCount: dseFiltered.length };
  }, [filterPoolFor, settings]);

  const filterPool = useCallback(() => filterPoolFor(settings), [filterPoolFor, settings]);

  const startSession = useCallback((assignment = null, overrideSettings = null, daily = null, challenge = false, scopeLabel = '') => {
    if (!questionPool || questionPool.length === 0) {
      return toast("題庫是空的或還在載入！請稍等或檢查網路連線。", "warning", 4000);
    }

    if (assignment?.taskType !== 'speedrun' && learning.draft && !window.confirm('開始新練習會取代未完成嘅進度，繼續嗎？')) return;
    const activeCfg = overrideSettings || settings;
    if (!assignment && !overrideSettings && !daily) {
      try { localStorage.setItem('bio_last_scope_v1', JSON.stringify(activeCfg)); } catch (_) {}
    }

    let selected;
    let count;

    dailyRun.current = !!daily && !challenge;
    customScope.current = challenge ? scopeLabel || daily[0].category : daily ? '每日溫習' : null;
    nextStep.current = null;
    if (daily) {
      selected = daily;
      setActiveAssignment(null);
    } else if (assignment) {
      const filtered = assignmentQuestions(questionPool, assignment);
      if (filtered.length === 0) {
        return toast(`找不到符合範圍「${assignment.scope}」的題目！請聯絡老師。`, "warning", 4000);
      }
      count = Math.min(assignment.questionCount || 20, filtered.length);
      selected = shuffleArray(filtered).slice(0, count);
      setActiveAssignment(assignment);
    } else {
      const filtered = deduplicateQuestions(filterPoolFor(activeCfg));
      if (filtered.length === 0) {
        return toast("沒有符合條件的題目！請嘗試選擇更多章節。", "warning", 4000);
      }
      count = Math.min(activeCfg.count || CONFIG.QUESTIONS_PER_SESSION, filtered.length);
      selected = selectPracticeQuestions(filtered, count, wrongBook);
      setActiveAssignment(null);
    }

    selected = deduplicateQuestions(selected);
    runOwner.current = userName;
    runId.current = crypto.randomUUID();
    setQuestions(selected);
    setIndex(0);
    setResults([]);
    setDebugInfo({ error: null });
    currentRunScore.current = null;
    setCurrentRunSubmittedAt(null);
    lastSubmittedIndexRef.current = -1;
    speedrunEndedRef.current = false;
    skipRequestRef.current = null;
    setIsSkipping(false);
    setIsWrongBookMode(false);
    wrongBookRemovedRef.current = 0;
    wrongBookCoinsRef.current = 0;

    setMySkipCards(currentUser?.skipCards || 0);

    const preloadEnd = Math.min(CONFIG.PRELOAD_AHEAD, selected.length);
    for (let i = 0; i < preloadEnd; i++) {
      const urls = collectImageUrls(selected[i]);
      for (let j = 0; j < urls.length; j++) preloadImage(urls[j]);
    }

    resetAntiCheat();
    setTimerStart(Date.now());
    setGameState('playing');
  }, [questionPool, filterPoolFor, settings, wrongBook, currentUser, toast, resetAntiCheat, learning.draft, userName]);

  const startWrongBookSession = useCallback((customQuestions = null, modeLabel = '') => {
    const questionById = new Map((questionPool || []).map(q => [String(getQuestionId(q)), q]));
    const rawQuestions = deduplicateQuestions(
      customQuestions
        ? customQuestions.filter(Boolean)
        : Object.entries(wrongBook)
            .map(([id, entry]) => questionById.get(id) || entry.question)
            .filter(q => q && isQuestionComplete(q))
    );

    if (rawQuestions.length === 0) {
      return toast(customQuestions ? "目前篩選條件下沒有可複習的錯題。" : "錯題簿是空的，快去練習累積錯題吧！", "info", 3000);
    }
    dailyRun.current = false;
    customScope.current = null;
    nextStep.current = null;
    if (plan?.draft && !window.confirm('開始新練習會取代未完成嘅進度，繼續嗎？')) return;
    runOwner.current = userName;
    runId.current = crypto.randomUUID();
    resetAntiCheat();
    const qs = shuffleArray(rawQuestions);
    setQuestions(qs);
    setIndex(0);
    setResults([]);
    setDebugInfo({ error: null });
    currentRunScore.current = null;
    setCurrentRunSubmittedAt(null);
    lastSubmittedIndexRef.current = -1;
    speedrunEndedRef.current = false;
    skipRequestRef.current = null;
    setIsSkipping(false);
    setActiveAssignment(null);
    setIsWrongBookMode(true);
    wrongBookRemovedRef.current = 0;
    wrongBookCoinsRef.current = 0;
    setTimerStart(Date.now());
    setGameState('playing');
    toast(
      modeLabel
        ? `${modeLabel}（共 ${qs.length} 題），按時重溫答對 ${CONFIG.WRONG_BOOK_MASTERY_THRESHOLD} 次即可消滅！`
        : `開始複習 ${qs.length} 題錯題！按時重溫答對 ${CONFIG.WRONG_BOOK_MASTERY_THRESHOLD} 次即可消滅。`,
      "info", 4000
    );
  }, [questionPool, wrongBook, toast, plan, resetAntiCheat, userName]);

  useEffect(() => {
    if (gameState !== 'playing' || !questions.length || !runId.current) return;
    if (runOwner.current !== userName) {
      clearTimeout(answerAdvanceTimerRef.current);
      speedrunEndedRef.current = true;
      restoredFinal.current = false;
      setQuestions([]);
      setResults([]);
      setActiveAssignment(null);
      setIsWrongBookMode(false);
      setGameState('start');
      return;
    }
    if (isSpeedrun) return;
    const scope = customScope.current || [
      ...(settings.enableCore ? settings.selectedChapters.map(c => 'Ch.' + c) : []),
      ...(settings.enableElective ? settings.selectedElectives : [])
    ].join(', ');
    checkpoint({
      run:runId.current, ids:questions.map(getQuestionId), scope,
      answers:results.map(({userSelectedIndex, skipped, invalid, displayOrder, confidence, isCorrect}) =>
        ({userSelectedIndex, skipped, invalid, displayOrder, confidence, isCorrect})),
      assignmentId:activeAssignment?.id, wrong:isWrongBookMode, daily:dailyRun.current,
      title:activeAssignment?.title || (isWrongBookMode ? '錯題重溫' : customScope.current || '自主練習'),
      elapsed:Date.now() - timerStart, times:perQuestionTimesRef.current.slice(), switches:tabSwitchCount,
      removed:wrongBookRemovedRef.current, coins:wrongBookCoinsRef.current, study
    });
  }, [gameState, userName, questions, results, checkpoint, timerStart, isSpeedrun, activeAssignment,
      settings, study, isWrongBookMode, tabSwitchCount, perQuestionTimesRef]);

  async function resumePractice(restart) {
    const d = plan.draft;
    const assignment = d.assignmentId == null ? null : myAssignments.pending.find(a => a.id === d.assignmentId);
    if (d.assignmentId != null && (!assignment || assignment.taskType === 'speedrun')) {
      return toast('請連線確認老師任務仍然有效，已交或已關閉嘅任務無法續做。','warning',4000);
    }
    const lookup = new Map(questionPool.map(q => [getQuestionId(q),q]));
    if (villagePreview && (d.scope?.startsWith('考點練習 · ') || d.ids.some(id=>studyTransferItems.some(q=>q.id===id)))) {
      if (!learning.practiceReady || !await canUseStudySets(userName,getAppSession_()?.token)) {
        return toast('請先確認霧芽村使用資格，練習進度已保留。','warning',3500);
      }
      for (const q of studyExtensionRows(lookup,studyTransferItems)) lookup.set(q.id,q);
    }
    const qs = d.ids.map(id => lookup.get(id) || wrongBook[id]?.question);
    if (!qs.length || qs.some(q => !q)) return toast('題目未齊，請連線更新題庫後再試。','warning',3500);
    const rows = restart ? [] : d.answers.map((a,i) => ({...a, detail:qs[i], mode:d.wrong?'review':assignment?'assignment':d.daily?'daily':'practice',
      userAnswer:a.skipped ? '使用跳題卡跳過' : resolveOptions(qs[i])[a.userSelectedIndex] || ''}));
    if (restart && !window.confirm('由第一題重新開始？之前嘅作答將會清除。')) return;
    runOwner.current = userName;
    runId.current = restart ? crypto.randomUUID() : d.run;
    dailyRun.current = d.daily;
    customScope.current = d.scope;
    restoredFinal.current = rows.length === qs.length;
    nextStep.current = null;
    setDebugInfo({ error: null });
    currentRunScore.current = null;
    setCurrentRunSubmittedAt(null);
    lastSubmittedIndexRef.current = rows.length-1;
    skipRequestRef.current = null;
    setIsSkipping(false);
    setActiveAssignment(assignment);
    setIsWrongBookMode(d.wrong);
    wrongBookRemovedRef.current = restart ? 0 : d.removed;
    wrongBookCoinsRef.current = restart ? 0 : d.coins;
    setMySkipCards(currentUser?.skipCards || 0);
    setStudy(d.study);
    setQuestions(qs);
    setResults(rows);
    setIndex(Math.min(rows.length, qs.length-1));
    resetAntiCheat(restart ? {} : d);
    setComboCount(0);
    setTimerStart(Date.now() - (restart ? 0 : d.elapsed));
    setGameState('playing');
  }

  const startQuickSession = useCallback((preset) => {
    if (preset === 'wrongSprint') {
      startWrongBookSession();
      return;
    }
    if (preset === 'warmup10') {
      startSession(null, {
        enableCore: true,
        selectedChapters: settings.selectedChapters?.length ? settings.selectedChapters : [...ALL_CHAPTERS],
        enableElective: settings.enableElective,
        selectedElectives: settings.selectedElectives || [],
        count: 10,
        showHints: settings.showHints
      });
      return;
    }
    if (preset === 'full20') {
      startSession(null, {
        enableCore: true,
        selectedChapters: [...ALL_CHAPTERS],
        enableElective: false,
        selectedElectives: [],
        count: 20,
        showHints: settings.showHints
      });
      return;
    }
    startSession(null);
  }, [startSession, startWrongBookSession, settings]);

  const submitGameResult = useCallback(async (finalResults, timeUsed, scopeStr, completedDaily) => {
    if (isGuest || userName === "訪客 (未登入)") return;
    if (isWrongBookMode) return;

    const hasDoubleXP = currentUser ? currentUser.doubleXP > 0 : false;

    let correct = 0;
    for (let i = 0; i < finalResults.length; i++) if (finalResults[i].isCorrect) correct++;

    const payload = {
      name: getCanonicalName(userName),
      submissionId: runId.current,
      score: correct,
      total: finalResults.length,
      time: timeUsed,
      doubleXPActive: hasDoubleXP,
      dailyPlan: completedDaily,
      scope: scopeStr
    };

    if (!scoreQueue.key) return;
    currentRunScore.current = payload;
    scoreQueue.pending.push(payload);
    const saved = saveScoreQueue();
    if (!saved) {
      toast("無法在此裝置暫存成績，請保持頁面開啟直至上傳。", "warning", 5000);
    } else if (!isOnline) {
      toast("目前離線，成績已暫存在此裝置，連線後會自動上傳。", "info", 5000);
    }
    await uploadPendingScores();
  }, [isGuest, userName, isWrongBookMode, currentUser, isOnline, scoreQueue, saveScoreQueue, uploadPendingScores, toast]);

  const finishPractice = useCallback((newResults, timeUsed) => {
    if (runOwner.current !== userName) return;
    checkpoint(null);
    setTimerMs(timeUsed);

    const parts = [];
    if (settings.enableCore && settings.selectedChapters.length > 0) {
      parts.push(settings.selectedChapters.map(c => `Ch.${c}`).join(', '));
    }
    if (settings.enableElective && settings.selectedElectives.length > 0) {
      parts.push(settings.selectedElectives.join(', '));
    }
    const scopeStr = activeAssignment ? activeAssignment.scope : customScope.current || parts.join(' | ');
    setLastScope(scopeStr);

    const {valid, correct:correctCnt, total} = gradeRun(newResults);
    if (!total) {
      toast('本輪沒有有效題目，不計分，請通知老師。', 'warning', 5000);
      setGameState('start');
      return;
    }
    const completedDaily = dailyRun.current && total === newResults.length && valid.every(r => !r.skipped);
    if (isWrongBookMode || isGuest || !userName || userName === "訪客 (未登入)") record(valid, completedDaily, runId.current, isWrongBookMode);
    const acc = correctCnt / total;

    if (!isWrongBookMode && userName && !isGuest && userName !== "訪客 (未登入)") {
      const report = getCheatReport(timeUsed, acc, total);
      setDebugInfo({ cheatReport: report });

      if (report.isSuspicious) {
        const reasonText = report.reasons.map((r, i) => `${i+1}. ${r}`).join('\n');
        toast(
          `🚫 系統偵測到答題異常，本次不記錄成績：\n${reasonText}`,
          "warning",
          8000
        );
        console.warn('[Anti-Cheat] 異常成績被擋:', report);
      } else {
        record(valid, completedDaily, runId.current, isWrongBookMode);
        submitGameResult(valid, timeUsed, scopeStr, completedDaily);

        if (activeAssignment) {
          queueAssignment({
            assignmentId: activeAssignment.id,
            studentName: userName,
            score: correctCnt,
            total,
            timeMs: timeUsed
          });
        }
      }
    }
    setGameState('result');
  }, [checkpoint, settings, activeAssignment, toast, isWrongBookMode, isGuest, userName,
      record, getCheatReport, submitGameResult, queueAssignment]);

  useEffect(() => {
    if (gameState === 'playing' && restoredFinal.current) {
      restoredFinal.current = false;
      finishPractice(results, Date.now() - timerStart);
    }
  }, [gameState, results, timerStart, finishPractice]);

  const handleQuestionSubmit = useCallback((isCorrect, selectedOption, selectedOrigIdx, invalid = false, displayOrder = null, confidence = '') => {
    const currentQ = questions[currentIndex];
    if (gameState !== 'playing' || !currentQ || skipRequestRef.current || lastSubmittedIndexRef.current >= currentIndex) return;
    if (isSpeedrun && speedrunEndedRef.current) return;
    if (isSpeedrun && Date.now() - timerStart >= speedrunTimeLimitMs) {
      finishSpeedrun(false, results);
      return;
    }
    lastSubmittedIndexRef.current = currentIndex;
    if (!invalid) recordAnswerTime();
    const isSkipped = isCorrect === null;
    const newResults = [
      ...results,
      { detail: currentQ, mode:answerMode, isCorrect: isSkipped ? false : isCorrect, userAnswer: selectedOption, userSelectedIndex: selectedOrigIdx, skipped: isSkipped, invalid, displayOrder, confidence }
    ];
    setResults(newResults);

    if (!isSkipped && isCorrect) {
      const increment = isWrongBookMode ? (reviewDueAt(wrongBook[getQuestionId(currentQ)] || {}) > Date.now() ? 0 : 2) : 1;
      setCumulativeCorrect(prev => prev + increment);

      // 🆕 Combo 機制
      const newCombo = comboCount + 1;
      setComboCount(newCombo);
      if (newCombo === 3 || newCombo === 5) {
        setShowComboEffect(newCombo);
        setTimeout(() => setShowComboEffect(null), 1800);
      }
    }

    if (!isSkipped && !isCorrect) setComboCount(0); // 答錯歸零 combo

    if (isCorrect && !isSkipped && wrongBook[getQuestionId(currentQ)]) {
      addMerits({recovered:[getQuestionId(currentQ)]});
    }
    if (isWrongBookMode && !isSkipped) {
      const info = recordReviewAnswer(currentQ, isCorrect);
      if (info.early) {
        toast('提早練習不會加進度，到期再試！', 'info', 2400);
      } else if (info.removed) {
        wrongBookRemovedRef.current += 1;
        wrongBookCoinsRef.current += 6;
        toast(`🎉 已掌握！這題已從錯題本中移除！\n🪙 答對 +1 · 移除額外 +5（共 +6 金幣）  ✨ +2 經驗值`, "success", 3800);
      } else if (isCorrect) {
        wrongBookCoinsRef.current += 1;
        toast(`✅ 答對！進度 ${info.newStreak}/${CONFIG.WRONG_BOOK_MASTERY_THRESHOLD}（🪙 +1 金幣）`, "success", 2200);
      } else {
        toast(`❌ 答錯，進度歸零，繼續加油！`, "warning", 2500);
      }
    } else if (isCorrect && wrongBook[getQuestionId(currentQ)]) {
      recordReviewAnswer(currentQ, true, true);
    } else if (isCorrect === false) {
      addWrong(currentQ, confidence);
    }

    if (isSpeedrun) {
      const reachedTarget = speedrunTargetCorrect > 0 &&
        newResults.filter(result => result.isCorrect).length >= speedrunTargetCorrect;
      if (reachedTarget || currentIndex === questions.length - 1) {
        finishSpeedrun(reachedTarget, newResults);
        return;
      }
    }

    const answeredAt = Date.now();
    const advance = () => {
      if (currentIndex < questions.length - 1) {
        answerAdvanceTimerRef.current = setTimeout(() => setIndex(currentIndex + 1), 300);
      } else {
        answerAdvanceTimerRef.current = setTimeout(() => finishPractice(newResults, answeredAt - timerStart), 500);
      }
    };
    if (study && !activeAssignment && (isCorrect === false || (isCorrect !== null && (confidence === 'guess' || confidence === 'unsure')))) {
      nextStep.current = advance;
    } else {
      advance();
    }
  }, [finishPractice, addMerits, study, gameState, isSpeedrun, speedrunTimeLimitMs, speedrunTargetCorrect, finishSpeedrun, recordAnswerTime, questions, currentIndex, results, comboCount, isWrongBookMode, recordReviewAnswer, toast, userName, isGuest, refetchLeaderboard, addWrong, timerStart, settings, getCheatReport, submitGameResult, activeAssignment, queueAssignment, wrongBook, record]);

  const handleUseSkipCard = useCallback(async () => {
    if (gameState !== 'playing' || skipRequestRef.current || lastSubmittedIndexRef.current >= currentIndex) return;
    if (isSpeedrun && speedrunEndedRef.current) return;
    if (mySkipCards <= 0) return toast("你的跳題卡不足！請先去商城購買喔。", "warning", 3000);

    const request = {};
    skipRequestRef.current = request;
    setIsSkipping(true);
    try {
      const { skipCards } = await api.useSkipCard();
      if (skipRequestRef.current !== request) return;
      skipRequestRef.current = null;
      setMySkipCards(skipCards);
      handleQuestionSubmit(null, "使用跳題卡跳過", null);
    } catch (error) {
      if (skipRequestRef.current === request) {
        toast(`無法使用跳題卡：${error.message}`, "error", 4000);
      }
    } finally {
      if (skipRequestRef.current === request) skipRequestRef.current = null;
      if (!skipRequestRef.current) setIsSkipping(false);
    }
  }, [gameState, currentIndex, isSpeedrun, mySkipCards, toast, handleQuestionSubmit]);

  const handleExitWrongBook = useCallback(() => {
    clearTimeout(answerAdvanceTimerRef.current);
    lastSubmittedIndexRef.current = Infinity;
    setGameState('wrongbook');
  }, []);

  const handleQuitSession = useCallback(() => {
    clearTimeout(answerAdvanceTimerRef.current);
    speedrunEndedRef.current = true;
    const wrongCount = results.filter(r => !r.isCorrect && !r.skipped).length;
    const wasWrongBook = isWrongBookMode;

    setActiveAssignment(null);
    setIsWrongBookMode(false);
    setComboCount(0);
    setShowComboEffect(null);
    setQuestions([]);
    setResults([]);
    setIndex(0);
    skipRequestRef.current = null;
    setIsSkipping(false);
    lastSubmittedIndexRef.current = -1;
    if (leaderboardData && typeof leaderboardData.cumulativeCorrect === 'number') {
      setCumulativeCorrect(leaderboardData.cumulativeCorrect);
    }

    if (!wasWrongBook && wrongCount > 0 && !isGuest && userName && userName !== "訪客 (未登入)") {
      toast(`已返回主頁（不記錄本次成績；${wrongCount} 題答錯題目已加入錯題本）`, "info", 3800);
    } else if (wasWrongBook) {
      toast("已返回主頁（已完成題目的錯題複習進度已保留）", "info", 3000);
    } else {
      toast(isSpeedrun ? "已退出限時挑戰" : "已暫停練習，可由主頁繼續。", "info", 2800);
    }
    setGameState('start');
  }, [results, isSpeedrun, isWrongBookMode, isGuest, userName, leaderboardData, toast]);

  const startChapterDrill = useCallback((chapterTargets, count = 15) => {
    const list = Array.isArray(chapterTargets) ? chapterTargets : [];
    const validChapters = list.map(Number).filter(n => !isNaN(n));
    const validElectives = list
      .filter(t => typeof t === 'string' && /^E\d+$/i.test(t.trim()))
      .map(t => t.trim().toUpperCase());
    if (!validChapters.length && !validElectives.length) return;
    startSession(null, {
      enableCore: validChapters.length > 0,
      selectedChapters: validChapters,
      enableElective: validElectives.length > 0,
      selectedElectives: validElectives,
      count,
      showHints: settings.showHints
    });
  }, [startSession, settings.showHints]);

  const handleRestart = useCallback(() => {
    setGameState('start');
    setIsWrongBookMode(false);
  }, []);

  // 🔐 進入管理員畫面前先驗證密碼
  const requireAdmin = useCallback((targetState) => {
    if (isAdmin) { setGameState(targetState); return; }
    setAdminModal({ open: true, target: targetState, pwd: '', loading: false, error: '' });
  }, [isAdmin]);

  const handleAdminLogin = useCallback(async () => {
    setAdminModal(m => ({ ...m, loading: true, error: '' }));
    const ok = await api.verifyAdmin(adminModal.pwd);
    if (ok) {
      const target = adminModal.target;
      setIsAdminUnlocked(true);
      setAdminModal({ open: false, target: null, pwd: '', loading: false, error: '' });
      if (target) setGameState(target);
    } else {
      setAdminModal(m => ({ ...m, loading: false, error: '密碼錯誤，請重試' }));
    }
  }, [adminModal.pwd, adminModal.target]);

  const atHome = gameState === 'start' && !!userName;

  const isEmbeddedApp = gameState === 'flipped' || gameState === 'simulation' || gameState === 'reflection';
  const showAppShell  = gameState !== 'playing' && gameState !== 'pet-arena' && gameState !== 'world-boss' && gameState !== 'flashcards';
  const isSignedInReal = Boolean(userName && !isGuest && userName !== "訪客 (未登入)");

  const appTabs = [
    { id: 'start',      label: '溫習',     mobileLabel: '溫習', icon: 'fa-book-open' },
    { id: 'flipped',    label: '翻轉課堂', mobileLabel: '課堂', icon: 'fa-film' },
    { id: 'simulation', label: '互動模擬', mobileLabel: '模擬', icon: 'fa-flask' },
    { id: 'reflection', label: '課堂心得', mobileLabel: '心得', icon: 'fa-pen-to-square' },
    { id: 'pet-arena',  label: '問答對戰', mobileLabel: '對戰', icon: 'fa-bolt' }
  ];

  const isRevisionTabActive = !isEmbeddedApp && gameState !== 'pet-arena';

  return (
    <div className={`study-app ${atHome ? "bio-home" : ""} app-shell-bg min-h-[100dvh] flex flex-col transition-colors duration-300 relative ${showAppShell && !isEmbeddedApp ? 'pb-20 md:pb-6' : ''}`}>

      <NetworkStatusToast isOnline={isOnline} justReconnected={justReconnected} />
      {updateAvailable && (
        <div role="status" className="fixed bottom-20 md:bottom-4 right-3 z-[960] max-w-sm rounded-2xl border border-indigo-300 dark:border-indigo-700 bg-white/95 dark:bg-slate-800/95 shadow-xl px-4 py-3 text-xs text-slate-800 dark:text-slate-100 backdrop-blur flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="font-bold text-indigo-700 dark:text-indigo-300">發現新版本 {updateAvailable.version}</div>
            {updateAvailable.releaseNote && <div className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5">{updateAvailable.releaseNote}</div>}
          </div>
          <button type="button" onClick={() => window.__applyAppUpdate?.(updateAvailable.version)}
            className="shrink-0 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-3 py-1.5 cursor-pointer">
            立即更新
          </button>
          <button type="button" aria-label="關閉更新提示" onClick={() => setUpdateAvailable(null)}
            className="shrink-0 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 px-1 cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* 🧭 統一 App 頂部導覽列（測驗 / 對戰全螢幕專注模式時自動隱藏） */}
      {showAppShell && (
        <header className="app-topbar sticky top-0 z-[950] w-full">
          <div className="max-w-7xl mx-auto h-14 px-3 sm:px-5 flex items-center justify-between gap-2">
            {/* Brand */}
            <button
              type="button"
              onClick={() => setGameState('start')}
              className="flex items-center gap-2.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-xl pr-1"
            >
              {atHome ? <img
                src="./assets/hin-hin-icon.jpg"
                referrerPolicy="no-referrer"
                alt="軒軒老師頭像"
                className="bio-logo"
              /> : <img
                src="./assets/hin-hin-icon.jpg"
                referrerPolicy="no-referrer"
                alt="軒軒陪你溫Bio"
                className="w-8 h-8 rounded-xl object-cover shadow-sm group-hover:scale-105 transition-transform"
              />}
              <div className="text-left leading-tight">
                <span className="block text-sm sm:text-base font-extrabold tracking-tight text-gray-900 dark:text-white">
                  軒軒陪你溫Bio
                </span>
                <span className="hidden lg:block text-[10px] font-medium text-indigo-600 dark:text-indigo-300 -mt-0.5">
                  HKDSE Biology Suite
                </span>
              </div>
            </button>

            {/* Center App Switcher (Desktop / Tablet) */}
            <nav aria-label="應用程式切換" className="hidden md:flex items-center gap-1 p-1 rounded-2xl bg-gray-200/70 dark:bg-slate-800/80 border border-gray-300/50 dark:border-slate-700/70">
              {appTabs.map((tab) => {
                const active = tab.id === 'start' ? isRevisionTabActive : gameState === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setGameState(tab.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`px-3 py-1.5 rounded-xl text-xs lg:text-sm font-bold flex items-center gap-1.5 transition-all ${
                      active
                        ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-200 shadow-sm'
                        : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-slate-700/40'
                    }`}
                  >
                    <StudyIcon name={tab.id}/>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Right Utility Controls */}
            <div className="flex items-center gap-1.5">
              {gameState === 'simulation' && (
                <button
                  type="button"
                  onClick={() => {
                    const iframe = document.querySelector('iframe[title="互動模擬"]');
                    if (iframe) iframe.src = 'apps/simulation/';
                  }}
                  title="模擬器主頁"
                  className="h-9 px-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 border border-indigo-200/70 dark:border-indigo-800 text-xs font-bold flex items-center gap-1.5 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition"
                >
                  <StudyIcon name="grid"/>
                  <span className="hidden sm:inline">目錄</span>
                </button>
              )}

              {gameState === 'reflection' && (
                <a
                  href="apps/lesson-reflection/"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="另開分頁"
                  className="h-9 px-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 border border-indigo-200/70 dark:border-indigo-800 text-xs font-bold flex items-center gap-1.5 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition"
                >
                  <StudyIcon name="open"/>
                  <span className="hidden sm:inline">另開</span>
                </a>
              )}

              {isEmbeddedApp && (
                <button
                  type="button"
                  onClick={() => setGameState('start')}
                  className="md:hidden h-9 px-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center gap-1 shadow-sm"
                >
                  <StudyIcon name="back"/>
                  <span>返回</span>
                </button>
              )}

              {!isEmbeddedApp && !atHome && (
                <>
                  {isSignedInReal && (
                    <button
                      type="button"
                      onClick={() => setGameState('wrongbook')}
                      title="錯題簿"
                      aria-label="錯題簿"
                      className={`flex relative h-9 w-9 rounded-xl items-center justify-center transition ${
                        gameState === 'wrongbook'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-white/80 dark:bg-slate-800 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      <StudyIcon name="book"/>
                      {wrongBookCount > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow">
                          {wrongBookCount > 99 ? '99+' : wrongBookCount}
                        </span>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setGameState('leaderboard')}
                    title="排行榜"
                    aria-label="排行榜"
                    className={`flex h-9 w-9 rounded-xl items-center justify-center transition ${
                      gameState === 'leaderboard'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-white/80 dark:bg-slate-800 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <StudyIcon name="cup"/>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGameState('shop')}
                    title="生物補給站"
                    aria-label="生物補給站"
                    className={`flex h-9 w-9 rounded-xl items-center justify-center transition ${
                      gameState === 'shop'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-white/80 dark:bg-slate-800 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <StudyIcon name="bag"/>
                  </button>
                </>
              )}

              {gameState === 'start' && !isAdmin && (
                <button
                  type="button"
                  onClick={() => setAdminModal({ open: true, target: null, pwd: '', loading: false, error: '' })}
                  title="管理員登入"
                  aria-label="管理員登入"
                  className="h-9 w-9 rounded-xl bg-white/80 dark:bg-slate-800 border border-gray-200/80 dark:border-slate-700 text-gray-600 dark:text-gray-300 hover:bg-indigo-50 dark:hover:bg-slate-700 flex items-center justify-center transition"
                >
                  <StudyIcon name="admin"/>
                </button>
              )}

              <button
                type="button"
                aria-label={isDark ? '切換淺色模式' : '切換深色模式'}
                aria-pressed={isDark}
                title={isDark ? '切換淺色模式' : '切換深色模式'}
                onClick={() => setIsDark(!isDark)}
                className="theme-toggle h-9 w-9 rounded-xl bg-white/80 dark:bg-slate-800 border border-gray-200/80 dark:border-slate-700 text-gray-600 dark:text-yellow-400 hover:bg-indigo-50 dark:hover:bg-slate-700 flex items-center justify-center transition"
              >
                <StudyIcon name={isDark ? "sun" : "moon"}/>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* 測驗 / 閃卡專注模式下的精簡夜間模式按鈕 */}
      {(gameState === 'playing' || gameState === 'flashcards') && (
        <button
          type="button"
          aria-label={isDark ? '切換淺色模式' : '切換深色模式'}
          aria-pressed={isDark}
          title={isDark ? '切換淺色模式' : '切換深色模式'}
          onClick={() => setIsDark(!isDark)}
          className="theme-toggle fixed top-3 right-3 z-[999] w-10 h-10 rounded-full bg-white/90 dark:bg-gray-800/90 backdrop-blur shadow-md border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-yellow-400 flex items-center justify-center transition hover:scale-105"
        >
          <StudyIcon name={isDark ? 'sun' : 'moon'}/>
        </button>
      )}

      {/* 📱 整合式子應用畫布（首次開啟後保留 iframe 實例，避免切換分頁失去進度） */}
      {[
        { id: 'flipped', src: 'apps/flipped-classroom/', title: '翻轉課堂', allow: 'autoplay; fullscreen' },
        { id: 'simulation', src: 'apps/simulation/', title: '互動模擬', allow: 'autoplay; fullscreen' },
        { id: 'reflection', src: 'apps/lesson-reflection/', title: '課堂學習心得', allow: 'fullscreen' }
      ].map((app) => (openedApps[app.id] || gameState === app.id) && (
        <div
          key={app.id}
          className={gameState === app.id
            ? "flex-1 flex flex-col w-full h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-3.5rem)] bg-white dark:bg-gray-900"
            : "hidden"}
        >
          <iframe
            src={app.src}
            data-embedded-app="true"
            onLoad={(e) => syncEmbeddedTheme(e.currentTarget)}
            className="flex-1 w-full h-full min-h-[calc(100dvh-7.5rem)] md:min-h-[calc(100dvh-3.5rem)] block border-0"
            allow={app.allow}
            title={app.title}
          />
        </div>
      ))}

      <main className={isEmbeddedApp ? 'hidden' : 'flex-1 w-full flex flex-col items-center justify-start sm:justify-center px-2.5 sm:px-4 py-3 sm:py-5'}>
      {villagePreview && villageOpen !== null && <VillagePortal key={userName+"-"+isGuest} open={villageOpen} setOpen={setVillageOpen}
        openRaid={() => setGameState('world-boss')}
        {...{gameState,learning,questionPool,results,userName,isGuest,startSession,handleRestart,currentRunScore,currentRunSubmittedAt}}/>}
      <LazyChunkErrorBoundary key={gameState} onReset={() => setGameState('start')}>
      <React.Suspense fallback={<LazyScreenFallback />}>
      <AnimatePresence mode="wait">
        {['knowledge','guide'].includes(gameState) && (
          <motion.div key="knowledge" className="w-full max-w-5xl">
            <KnowledgeMap pool={questionPool} history={learning.history} book={wrongBook}
              learned={learning.learned} initialGuide={gameState === 'guide'}
              start={qs=>startSession(null,null,qs,true)} onBack={()=>setGameState('start')}/>
          </motion.div>
        )}
        {gameState === 'start' && (
          <motion.div key="start" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="w-full flex justify-center">
            <StartScreen questionById={byId}
              villageEntry={(villageRelease || villagePreview) && <VillageEntry {...{userName,isGuest,toast,learning}} xp={currentUser?.totalQuestions} onEnter={() => setVillageOpen(true)}/>}
              studySets={villagePreview && <VillageEntry {...{userName,isGuest,toast,learning}} practice={{byId,learning,startSession}}/>}
              learning={learning} decorate={decorate} addMerits={addMerits}
              onMap={()=>setGameState('knowledge')} openGuide={()=>setGameState('guide')}
              petChallenge={plan?.challenge?.length ? <button type="button" className="w-full rounded-xl p-3 bg-amber-100 text-amber-950 text-sm font-bold"
                onClick={() => startSession(null, null, plan.challenge, true)}>
                🎯 弱項特訓 · {plan.challenge[0].category} 特訓 {plan.challenge.length} 題
              </button> : null}
              campaignCard={<CampaignCard progress={learning.campaign} open={n=>{setCampaignStart(n);setGameState('campaign');}}/>}
              dailyCard={<DailyLearningCard key={userName + getHKDateString()} plan={plan} resume={resumePractice}
                challenge={leaderboardData?.dailyChallenge} refresh={refetchLeaderboard} claimExtra={async (questId) => {
                  const result = await api.claimQuestReward({ questId: questId || 'quest_60q' });
                  refetchLeaderboard({fresh:true});
                  return result;
                }}
                rewardStatus={leaderboardData?.dailyChallenge?.day === getHKDateString() && leaderboardData.dailyRewardPaid
                  ? 'already-paid' : scoreQueue.pending.some(p => p.dailyPlan) ? 'pending'
                  : dailyReward?.run === runId.current ? dailyReward.status : null}
                discard={() => { if (window.confirm('放棄未完成嘅練習？')) checkpoint(null); }} signedIn={!isGuest && !!userName}
                start={qs => startSession(null, null, qs)} study={study}
                toggle={enabled => { setStudy(enabled); try {localStorage.setItem('bio_study', JSON.stringify({enabled}));} catch {} }} />}
              onStart={() => startSession()}
              onQuickStart={startQuickSession}
              onShowFlashcards={(opts = {}) => {
                setFlashcardLaunchConfig({
                  direction: opts.direction || 'term-to-def',
                  autoStart: Boolean(opts.autoStart)
                });
                setGameState('flashcards');
              }}
              lastSavedScopeLabel={lastSavedScopeLabel}
              leaderboardData={leaderboardData}
              profileLoading={loadingRank}
              profileError={leaderboardError}
              onRetryProfile={refetchLeaderboard}
              userName={userName} setUserName={setUserName}
              isGuest={isGuest} setIsGuest={setIsGuest}
              onShowPetArena={() => setGameState('world-boss')}
              onShowShop={() => setGameState('shop')}
              onShowLeaderboard={() => setGameState('leaderboard')}
              onShowCalendar={() => setGameState('calendar')}
              onShowStats={() => setGameState('stats')}
              onShowTeacherStats={() => requireAdmin('teacher_stats')}
              onShowAssignmentAdmin={() => requireAdmin('assignment_admin')}
              isAdminUnlocked={isAdmin}
              onShowFlipped={() => setGameState('flipped')}
              onShowSimulation={() => setGameState('simulation')}
              onShowReflection={() => setGameState('reflection')}
              onShowWrongBook={() => setGameState('wrongbook')}
              wrongBookCount={wrongBookCount}
              settings={settings} setSettings={setSettings}
              mcqCount={questionPool.length}
              allScopedCount={scopedCounts.allCount}
              dseScopedCount={scopedCounts.dseCount}
              questionLoadError={questionError}
              onReloadQuestions={reloadQuestions}
              myAssignments={myAssignments}
              onStartAssignment={(a) => startSession(a)}
            />
          </motion.div>
        )}

        {gameState === 'campaign' && <Campaign key={userName} initial={campaignStart}
          progress={learning.campaign} teacher={isTeacherUser} account={isSignedInReal?userName:''}
          pool={questionPool} history={learning.history||[]} book={wrongBook} saveCampaign={saveCampaign}
          onExit={()=>setGameState('start')} refreshWallet={refetchLeaderboard}
          onAnswer={(detail,isCorrect)=>{
            record([{detail,isCorrect}],false,'campaign-'+crypto.randomUUID());
            if (!isCorrect) addWrong(detail);
            else if (wrongBook[getQuestionId(detail)]) recordReviewAnswer(detail,true,true);
          }}/>}
        {(gameState === 'pet-arena' || gameState === 'world-boss') && (
          <PetArena
            questions={byId} onProgress={recordRaid} learning={learning}
            titles={titleCollection(learning.merits,currentUser?.totalQuestions || 0,getLevelInfo(currentUser?.totalQuestions || 0).level,learning.room?.badge?.value)}
            key="pet-arena" startRaid={gameState==='world-boss'}
            signedIn={Boolean(userName && !isGuest && userName !== "訪客 (未登入)")}
            userName={userName}
            initialCoins={currentUser?.coins}
            onWalletChange={refetchLeaderboard}
            onBack={() => setGameState('start')}
          />
        )}

        {gameState === 'flashcards' && (
          <motion.div key="flashcards" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} className="w-full flex justify-center">
            <FlashcardDeckScreen
              userName={userName}
              isGuest={isGuest || userName === "訪客 (未登入)"}
              isOnline={isOnline}
              initialSettings={flashcardLaunchConfig.scope || settings}
              initialDirection={flashcardLaunchConfig.direction}
              autoStart={flashcardLaunchConfig.autoStart}
              onBack={() => setGameState('start')}
              onWalletChange={refetchLeaderboard}
            />
          </motion.div>
        )}

        {gameState === 'leaderboard' && (
          <motion.div key="leaderboard" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} className="w-full flex justify-center">
            <LeaderboardScreen
              onBack={() => setGameState('start')}
              leaderboardData={leaderboardData}
              userName={userName}
              loadingRank={loadingRank}
            />
          </motion.div>
        )}

        {gameState === 'calendar' && (
          <motion.div key="calendar" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="w-full max-w-3xl">
            <PersonalCalendar key={userName} userName={userName} data={leaderboardData}
              error={leaderboardError} retry={refetchLeaderboard} book={wrongBook} follow={follow} learning={learning}
              onBack={() => setGameState('start')} onStats={() => setGameState('stats')} />
          </motion.div>
        )}

        {gameState === 'stats' && (
          <motion.div key="stats" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} className="w-full flex justify-center">
            <StatsScreen
              follow={follow}
              learning={learning}
              onBack={() => setGameState('start')}
              userName={userName}
              leaderboardData={leaderboardData}
              wrongBookCount={wrongBookCount}
              wrongBook={wrongBook}
              questionPool={questionPool}
              onPracticeChapters={startChapterDrill}
              onShowWrongBook={() => setGameState('wrongbook')}
            />
          </motion.div>
        )}

        {gameState === 'teacher_stats' && (
          <motion.div key="teacher_stats" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} className="w-full flex justify-center">
            {isAdmin ? (
              <TeacherStatsScreen
                onBack={() => setGameState('start')}
                leaderboardData={leaderboardData}
                currentUserName={userName}
                questionPool={questionPool}
              />
            ) : (
              <div className="glass-panel p-8 rounded-2xl shadow-xl text-center max-w-md">
                <i className="fas fa-lock text-4xl text-red-500 mb-4"></i>
                <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-2">權限不足</h2>
                <p className="text-gray-500 dark:text-gray-400 mb-4">此頁面僅限教師使用。</p>
                <button onClick={() => setGameState('start')} className="bg-slate-500 hover:bg-slate-600 text-white px-6 py-2 rounded-lg">
                  返回主頁
                </button>
              </div>
            )}
          </motion.div>
        )}

        {gameState === 'wrongbook' && (
          <motion.div key="wrongbook" initial={{ opacity: 0, x: -50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 50 }} className="w-full flex justify-center">
            <WrongBookScreen
              onBack={() => setGameState('start')}
              onStartReview={startWrongBookSession}
              wrongBook={wrongBook}
              onUpdateNote={updateNote}
              onRemove={removeFromBook}
              questionPool={questionPool}
            />
          </motion.div>
        )}
          
          

        {gameState === 'shop' && (
          <motion.div key="shop" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="w-full flex justify-center">
            <ShopScreen
              onBack={() => setGameState('start')}
              userName={userName}
              leaderboardData={leaderboardData}
              fetchLeaderboard={refetchLeaderboard}
              isOnline={isOnline}
            />
          </motion.div>
        )}

        {gameState === 'assignment_admin' && (
          <motion.div key="aadmin" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} className="w-full flex justify-center">
            {isAdmin ? (
              <AssignmentAdminScreen
                onBack={() => setGameState('start')}
                leaderboardData={leaderboardData}
                currentUserName={userName}
                onViewReport={(a) => { setViewingAssignment(a); setGameState('assignment_report'); }}
                onRefresh={refetchLeaderboard}
              />
            ) : (
              <div className="glass-panel p-8 rounded-2xl shadow-xl text-center max-w-md">
                <i className="fas fa-lock text-4xl text-red-500 mb-4"></i>
                <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-2">權限不足</h2>
                <p className="text-gray-500 dark:text-gray-400 mb-4">此頁面僅限教師使用。</p>
                <button onClick={() => setGameState('start')} className="bg-slate-500 hover:bg-slate-600 text-white px-6 py-2 rounded-lg">返回主頁</button>
              </div>
            )}
          </motion.div>
        )}

        {gameState === 'assignment_report' && viewingAssignment && (
          <motion.div key="areport" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} className="w-full flex justify-center">
            <AssignmentReportScreen
              assignment={viewingAssignment}
              onBack={() => setGameState('assignment_admin')}
              leaderboardData={leaderboardData}
            />
          </motion.div>
        )}

        {gameState === 'playing' && questions.length > 0 && (
          <motion.div key="playing" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} className="w-full max-w-2xl md:max-w-3xl md:landscape:max-w-6xl">
            <FlashCard
              key={currentIndex}
              sessionId={runId.current} mode={answerMode}
              reviewAttempt={isWrongBookMode || (!activeAssignment && !!wrongBook[getQuestionId(questions[currentIndex])])}
              data={questions[currentIndex]}
              study={study && !activeAssignment}
              onNext={() => { const advance = nextStep.current; nextStep.current = null; advance?.(); }}
              onSubmit={handleQuestionSubmit}
              onQuit={handleQuitSession}
              isGuest={isGuest || userName === "訪客 (未登入)"}
              currentIndex={currentIndex}
              totalCount={questions.length}
              startTime={timerStart}
              mySkipCards={mySkipCards}
              onUseSkipCard={handleUseSkipCard}
              isSkipping={isSkipping}
              isWrongBookMode={isWrongBookMode}
              wrongBookStreak={currentWrongStreak}
              onExitWrongBook={handleExitWrongBook}
              isSpeedrun={isSpeedrun}
              speedrunRemainingMs={speedrunRemainingMs}
              speedrunTargetCorrect={speedrunTargetCorrect}
              speedrunCurrentCorrect={currentCorrectCount}
              activeAssignmentTitle={activeAssignment ? activeAssignment.title : ''}
              comboCount={comboCount}
              showComboEffect={showComboEffect}
              results={results}
            />
          </motion.div>
        )}

        {gameState === 'result' && (
          <motion.div key="result" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="w-full flex justify-center">
            <ResultScreen
              pool={questionPool} onSimilar={qs => startSession(null, null, qs, true)}
              onCards={category => {
                setFlashcardLaunchConfig({direction:'term-to-def', scope:chapterSettings(category), autoStart:true});
                setGameState('flashcards');
              }}
              results={gradeRun(results).valid} invalidCount={results.filter(r => r.invalid).length}
              onRestart={handleRestart}
              totalTime={timerMs}
              leaderboardData={leaderboardData}
              userName={userName}
              loadingRank={loadingRank}
              debugInfo={debugInfo}
              cheatReport={debugInfo?.cheatReport}
              isGuest={isGuest}
              pendingSubmitCount={pendingSubmitCount}
              scope={lastScope}
              isWrongBookMode={isWrongBookMode}
              wrongBookRemovedCount={wrongBookRemovedRef.current}
              wrongBookCoinsEarned={wrongBookCoinsRef.current}
              currentRunSubmittedAt={currentRunSubmittedAt}
              isDailyPlan={dailyRun.current}
              dailyRewardStatus={dailyRun.current && !isGuest && userName && userName !== '訪客 (未登入)'
                ? dailyReward?.run === runId.current ? dailyReward.status
                : currentRunScore.current?.dailyPlan ? 'pending' : 'ineligible' : null}
            />
          </motion.div>
        )}
      </AnimatePresence>
      </React.Suspense>
      </LazyChunkErrorBoundary>
      {gameState === 'start' && <small className="mt-4 text-[10px] text-slate-500 dark:text-slate-400">版本 {__APP_VERSION__}</small>}
      </main>

      {/* 📱 手機底部原生 App 導覽列（桌面版自動隱藏，改由頂部列切換） */}
      {showAppShell && (
        <nav
          aria-label="手機底部導覽列"
          className="app-bottom-dock md:hidden fixed bottom-0 inset-x-0 z-[950] px-2 pt-1.5"
        >
          <div className="max-w-md mx-auto grid grid-cols-5 gap-1">
            {appTabs.map((tab) => {
              const active = tab.id === 'start' ? isRevisionTabActive : gameState === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGameState(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center py-1.5 rounded-2xl transition-all active:scale-95 ${
                    active
                      ? 'text-indigo-600 dark:text-indigo-300 bg-indigo-50/90 dark:bg-indigo-950/60 font-bold'
                      : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  <StudyIcon name={tab.id}/>
                  <span className="text-[10px] leading-none">{tab.mobileLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* 🔐 管理員登入 Modal */}
      {adminModal.open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-modal-title"
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setAdminModal({ open: false, target: null, pwd: '', loading: false, error: '' });
          }}
          onClick={() => setAdminModal({ open: false, target: null, pwd: '', loading: false, error: '' })}>
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 w-full max-w-sm"
               onClick={(e) => e.stopPropagation()}>
            <h2 id="admin-modal-title" className="text-lg font-bold text-gray-800 dark:text-gray-100 mb-1">
              <i className="fas fa-lock text-indigo-500 mr-2"></i>管理員驗證
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">請輸入管理員密碼以進入教師功能</p>
            <input
              type="password"
              autoFocus
              value={adminModal.pwd}
              onChange={(e) => setAdminModal(m => ({ ...m, pwd: e.target.value, error: '' }))}
              onKeyDown={(e) => { if (e.key === 'Enter' && !adminModal.loading) handleAdminLogin(); }}
              placeholder="管理員密碼"
              className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-indigo-500 outline-none"
            />
            {adminModal.error && (
              <p className="text-sm text-red-500 mt-2">{adminModal.error}</p>
            )}
            <div className="flex gap-2 mt-4">
              <button
                onClick={() => setAdminModal({ open: false, target: null, pwd: '', loading: false, error: '' })}
                className="flex-1 py-2 rounded-lg bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-200 font-bold hover:bg-gray-300 dark:hover:bg-gray-500 transition">
                取消
              </button>
              <button
                onClick={handleAdminLogin}
                disabled={adminModal.loading || !adminModal.pwd}
                className="flex-1 py-2 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 transition disabled:opacity-50">
                {adminModal.loading ? '驗證中…' : '登入'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
function Root() {
  return (
    <ToastProvider>
      <BiologyFlashcardApp />
    </ToastProvider>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<Root />);

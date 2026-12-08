const TeacherStatsScreen = React.lazy(() => import('virtual:hinhin-teacher'));
const AssignmentAdminScreen = React.lazy(() =>
  import('virtual:hinhin-assignments').then((m) => ({ default: m.AssignmentAdminScreen }))
);
const AssignmentReportScreen = React.lazy(() =>
  import('virtual:hinhin-assignments').then((m) => ({ default: m.AssignmentReportScreen }))
);
const PetArena = React.lazy(() => import('virtual:hinhin-arena'));
const FlashcardDeckScreen = React.lazy(() => import('virtual:hinhin-flashcards'));

function LazyScreenFallback() {
  return (
    <div className="glass-panel p-8 rounded-3xl shadow-lg text-center max-w-sm w-full">
      <i className="fas fa-spinner fa-spin text-2xl text-indigo-600 dark:text-indigo-300 mb-3"></i>
      <p className="text-sm font-bold text-gray-700 dark:text-gray-200">正在載入模組...</p>
    </div>
  );
}

function BiologyFlashcardApp() {

  const toast = useToast();
  const [gameState, setGameState] = useState('start');
  const [flashcardLaunchConfig, setFlashcardLaunchConfig] = useState({ direction: 'term-to-def', autoStart: false });
  const [userName, setUserName]   = usePersistedUser();
  const [isGuest, setIsGuest]     = useState(false);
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

  const { pool: questionPool, error: questionError, reload: reloadQuestions } = useQuestionPool();
  const { data: leaderboardData, loading: loadingRank, error: leaderboardError, refetch: refetchLeaderboard } = useLeaderboard(userName);

  const { wrongBook, count: wrongBookCount, addWrong, recordReviewAnswer, removeFromBook, updateNote } =
    useWrongBook(userName, leaderboardData, isOnline, refetchLeaderboard);
  const [debugInfo, setDebugInfo] = useState({ error: null });

  const scoreQueue = useMemo(() => {
    const key = userName && !isGuest && userName !== "訪客 (未登入)"
      ? 'bio_pending_scores:' + userName
      : null;
    let pending = [];
    if (key) {
      try {
        const saved = JSON.parse(localStorage.getItem(key));
        if (Array.isArray(saved)) pending = saved;
      } catch (error) {
        console.warn('Could not load pending scores', error);
      }
    }
    return { key, pending, sending: false };
  }, [userName, isGuest]);
  const activeScoreQueue = useRef(scoreQueue);
  const [scoreQueueState, setScoreQueueState] = useState(null);
  const pendingSubmitCount = scoreQueueState?.queue === scoreQueue
    ? scoreQueueState.count
    : scoreQueue.pending.length;

  useEffect(() => {
    activeScoreQueue.current = scoreQueue;
  }, [scoreQueue]);

  const saveScoreQueue = useCallback(() => {
    if (activeScoreQueue.current === scoreQueue) {
      setScoreQueueState({ queue: scoreQueue, count: scoreQueue.pending.length });
    }
    try {
      localStorage.setItem(scoreQueue.key, JSON.stringify(scoreQueue.pending));
      return true;
    } catch (error) {
      console.warn('Could not save pending scores', error);
      return false;
    }
  }, [scoreQueue]);

  useImagePreload(questions, currentIndex, CONFIG.PRELOAD_AHEAD);

  // 🆕 [C1 修復] 把 pendingSubmitCount 暴露給版本檢查系統
  useEffect(() => {
    window.__APP_PENDING_SUBMITS__ = pendingSubmitCount;
  }, [pendingSubmitCount]);

  const { tabSwitchCount, recordAnswerTime, resetAntiCheat, getCheatReport } =
    useAntiCheat(gameState, currentIndex, isWrongBookMode);

  /* 🆕 memoize 當前使用者，避免多處重複查找 */
  const currentUser = useMemo(() => findUser(leaderboardData, userName), [leaderboardData, userName]);

  // 🆕 老師身份自動視為管理員
  const isTeacherUser = useMemo(() => isTeacher(userName), [userName]);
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

    const correctCnt = finalResults.filter(r => r.isCorrect).length;

    const parts = [];
    if (settings.enableCore && settings.selectedChapters.length > 0) {
      parts.push(settings.selectedChapters.map(c => `Ch.${c}`).join(', '));
    }
    if (settings.enableElective && settings.selectedElectives.length > 0) {
      parts.push(settings.selectedElectives.join(', '));
    }
    const scopeStr = activeAssignment ? activeAssignment.scope : parts.join(' | ');
    setLastScope(scopeStr);

    if (success) {
      toast(`🏆 達標！在時限內答對 ${correctCnt} 題！`, "success", 4000);
    } else {
      toast(`⏱️ 挑戰結束！本次答對 ${correctCnt}/${speedrunTargetCorrect} 題`,
            correctCnt >= speedrunTargetCorrect ? "success" : "warning", 4000);
    }

    if (userName && !isGuest && userName !== "訪客 (未登入)" && activeAssignment) {
      api.submitAssignment({
        assignmentId: activeAssignment.id,
        studentName: userName,
        score: correctCnt,
        total: finalResults.length,
        timeMs: timeUsed
      }).then(() => {
        setTimeout(refetchLeaderboard, 1500);
      }).catch(error => {
        toast(`限時任務提交失敗：${error.message}`, "error", 4000);
      });
    }

    setGameState('result');
  }, [timerStart, settings, activeAssignment, userName, isGuest,
      speedrunTargetCorrect, toast, refetchLeaderboard]);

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

  const uploadPendingScores = useCallback(async () => {
    if (!scoreQueue.key || !isOnline || scoreQueue.sending || !scoreQueue.pending.length) return;
    scoreQueue.sending = true;
    let uploaded = false;
    try {
      while (scoreQueue.pending.length && activeScoreQueue.current === scoreQueue) {
        const credential = getGoogleCredential_();
        const profile = credential && decodeJwtResponse(credential);
        if (profile?.name !== userName) break;
        const payload = scoreQueue.pending[0];
        try {
          await api.submitGame(payload);
          uploaded = true;
          if (currentRunScore.current === payload) setCurrentRunSubmittedAt(Date.now());
        } catch (error) {
          if (!error.serverRejected) break;
          toast(`成績未獲接受：${error.message}`, "error", 5000);
        }
        scoreQueue.pending.shift();
        saveScoreQueue();
      }
    } catch (error) {
      console.warn('Could not upload pending scores', error);
    } finally {
      scoreQueue.sending = false;
      if (uploaded && activeScoreQueue.current === scoreQueue) {
        refetchLeaderboard();
      }
    }
  }, [scoreQueue, isOnline, userName, toast, refetchLeaderboard, saveScoreQueue]);

  useEffect(() => {
    if (!isOnline || !scoreQueue.key) return;
    uploadPendingScores();
    const retry = setInterval(uploadPendingScores, 15000);
    window.addEventListener('google-authenticated', uploadPendingScores);
    return () => {
      clearInterval(retry);
      window.removeEventListener('google-authenticated', uploadPendingScores);
    };
  }, [isOnline, scoreQueue, uploadPendingScores]);

  const filterPoolFor = useCallback((cfg) => {
    const out = [];
    for (let i = 0; i < questionPool.length; i++) {
      const q = questionPool[i];
      if (cfg.dseOnly && !isDseQuestion(q)) continue;
      const cat = q.category || "";
      const isElective = cat.toUpperCase().startsWith("E");
      if (isElective) {
        if (!cfg.enableElective) continue;
        const code = cat.split(' ')[0].toUpperCase();
        if (cfg.selectedElectives.includes(code)) out.push(q);
        continue;
      }
      const m = cat.match(/Ch\.(\d+)/);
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

  const startSession = useCallback((assignment = null, overrideSettings = null) => {
    if (!questionPool || questionPool.length === 0) {
      return toast("題庫是空的或還在載入！請稍等或檢查網路連線。", "warning", 4000);
    }

    const activeCfg = overrideSettings || settings;
    if (!assignment && !overrideSettings) {
      try { localStorage.setItem('bio_last_scope_v1', JSON.stringify(activeCfg)); } catch (_) {}
    }

    let selected;
    let count;

    if (assignment) {
      const tokens = assignment.scope.split('|')
        .flatMap(p => p.split(',').map(s => s.trim().toUpperCase()))
        .filter(Boolean);
      const filtered = deduplicateQuestions(questionPool.filter(q => {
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
      selected = shuffleArray(filtered).slice(0, count);
      setActiveAssignment(null);

      // 🆕 間隔重複：暗中植入錯題簿題目（最多 2~3 題），同時比對 ID 與題目內容指紋避免重複
      const selectedIds = new Set(selected.map(q => String(getQuestionId(q))));
      const selectedFps = new Set(selected.map(getQuestionFingerprint).filter(Boolean));
      const scopedQuestions = new Map(filtered.map(q => [String(getQuestionId(q)), q]));
      const wrongEntries = Object.entries(wrongBook)
        .filter(([id]) => {
          if (!scopedQuestions.has(id) || selectedIds.has(id)) return false;
          const fp = getQuestionFingerprint(scopedQuestions.get(id));
          return !fp || !selectedFps.has(fp);
        })
        .map(([id, entry]) => ({ ...entry, question: scopedQuestions.get(id) }));
      if (wrongEntries.length > 0) {
        // 優先選 correctStreak 較低（尚未掌握）的錯題
        const sortedWrong = wrongEntries
          .slice()
          .sort((a, b) => (a.correctStreak || 0) - (b.correctStreak || 0));

        const maxInject = Math.min(3, Math.floor(count / 5), sortedWrong.length);
        // 每 5 題最多插 1 題，上限 3 題，且不超過錯題簿數量
        const injectCount = maxInject >= 1
          ? Math.max(1, maxInject)
          : 0;

        if (injectCount > 0) {
          // 取優先度最高的 injectCount 題
          const toInject = sortedWrong
            .slice(0, injectCount)
            .map(e => e.question);

          // 從 selected 尾端移除同等數量，避免總題數超標
          const trimmed = selected.slice(0, count - injectCount);

          // 打散插入位置（不集中在最後）
          const combined = trimmed.slice();
          toInject.forEach(q => {
            const pos = Math.floor(Math.random() * (combined.length + 1));
            combined.splice(pos, 0, q);
          });
          selected = combined;
        }
      }
    }

    selected = deduplicateQuestions(selected);
    setQuestions(selected);
    setIndex(0);
    setResults([]);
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
  }, [questionPool, filterPoolFor, settings, wrongBook, currentUser, toast, resetAntiCheat]);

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
    const qs = shuffleArray(rawQuestions);
    setQuestions(qs);
    setIndex(0);
    setResults([]);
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
        ? `${modeLabel}（共 ${qs.length} 題），連續答對 ${CONFIG.WRONG_BOOK_MASTERY_THRESHOLD} 次即可消滅！`
        : `開始複習 ${qs.length} 題錯題！連續答對 ${CONFIG.WRONG_BOOK_MASTERY_THRESHOLD} 次即可消滅。`,
      "info", 4000
    );
  }, [questionPool, wrongBook, toast]);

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

  const submitGameResult = useCallback(async (finalResults, timeUsed, scopeStr) => {
    if (isGuest || userName === "訪客 (未登入)") return;
    if (isWrongBookMode) return;

    const hasDoubleXP = currentUser ? currentUser.doubleXP > 0 : false;

    let correct = 0;
    for (let i = 0; i < finalResults.length; i++) if (finalResults[i].isCorrect) correct++;

    const payload = {
      name: getCanonicalName(userName),
      score: correct,
      total: finalResults.length,
      time: timeUsed,
      doubleXPActive: hasDoubleXP,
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

  const handleQuestionSubmit = useCallback((isCorrect, selectedOption, selectedOrigIdx) => {
    const currentQ = questions[currentIndex];
    if (gameState !== 'playing' || !currentQ || skipRequestRef.current || lastSubmittedIndexRef.current >= currentIndex) return;
    if (isSpeedrun && speedrunEndedRef.current) return;
    if (isSpeedrun && Date.now() - timerStart >= speedrunTimeLimitMs) {
      finishSpeedrun(false, results);
      return;
    }
    lastSubmittedIndexRef.current = currentIndex;
    recordAnswerTime();
    const isSkipped = isCorrect === null;
    const newResults = [
      ...results,
      { detail: currentQ, isCorrect: isSkipped ? false : isCorrect, userAnswer: selectedOption, userSelectedIndex: selectedOrigIdx, skipped: isSkipped }
    ];
    setResults(newResults);

    if (!isSkipped && isCorrect) {
      const increment = isWrongBookMode ? 2 : 1;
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

    if (isWrongBookMode && !isSkipped) {
      const info = recordReviewAnswer(currentQ, isCorrect);
      if (info.removed) {
        wrongBookRemovedRef.current += 1;
        wrongBookCoinsRef.current += 6;
        toast(`🎉 已掌握！這題已從錯題本中移除！\n🪙 答對 +1 · 移除額外 +5（共 +6 金幣）  ✨ +2 經驗值`, "success", 3800);
      } else if (isCorrect) {
        wrongBookCoinsRef.current += 1;
        toast(`✅ 答對！進度 ${info.newStreak}/${CONFIG.WRONG_BOOK_MASTERY_THRESHOLD}（🪙 +1 金幣）`, "success", 2200);
      } else {
        toast(`❌ 答錯，進度歸零，繼續加油！`, "warning", 2500);
      }
    } else if (isCorrect === false) {
      addWrong(currentQ);
    }

    if (isSpeedrun) {
      const reachedTarget = speedrunTargetCorrect > 0 &&
        newResults.filter(result => result.isCorrect).length >= speedrunTargetCorrect;
      if (reachedTarget || currentIndex === questions.length - 1) {
        finishSpeedrun(reachedTarget, newResults);
        return;
      }
    }

    if (currentIndex < questions.length - 1) {
      answerAdvanceTimerRef.current = setTimeout(() => setIndex(currentIndex + 1), 300);
    } else {
      answerAdvanceTimerRef.current = setTimeout(() => {
        const timeUsed = Date.now() - timerStart;
        setTimerMs(timeUsed);

        const parts = [];
        if (settings.enableCore && settings.selectedChapters.length > 0) {
          parts.push(settings.selectedChapters.map(c => `Ch.${c}`).join(', '));
        }
        if (settings.enableElective && settings.selectedElectives.length > 0) {
          parts.push(settings.selectedElectives.join(', '));
        }
        const scopeStr = activeAssignment ? activeAssignment.scope : parts.join(' | ');
        setLastScope(scopeStr);

        let correctCnt = 0;
        for (let i = 0; i < newResults.length; i++) if (newResults[i].isCorrect) correctCnt++;
        const acc = correctCnt / newResults.length;

        if (!isWrongBookMode && userName && !isGuest && userName !== "訪客 (未登入)") {
          const report = getCheatReport(timeUsed, acc, newResults.length);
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
            submitGameResult(newResults, timeUsed, scopeStr);

            if (activeAssignment) {
              api.submitAssignment({
                assignmentId: activeAssignment.id,
                studentName: userName,
                score: correctCnt,
                total: newResults.length,
                timeMs: timeUsed
              }).then(() => {
                toast(`✅ 已提交任務「${activeAssignment.title}」`, "success", 3000);
                setTimeout(refetchLeaderboard, 1500);
              }).catch(err => {
                console.error('提交任務失敗:', err);
                toast(`任務成績提交失敗：${err.message}`, 'error', 4000);
              });
            }
          }
        }
        setGameState('result');
      }, 500);
    }
  }, [gameState, isSpeedrun, speedrunTimeLimitMs, speedrunTargetCorrect, finishSpeedrun, recordAnswerTime, questions, currentIndex, results, comboCount, isWrongBookMode, recordReviewAnswer, toast, userName, isGuest, refetchLeaderboard, addWrong, timerStart, settings, getCheatReport, submitGameResult, activeAssignment]);

  const handleUseSkipCard = useCallback(async () => {
    if (gameState !== 'playing' || skipRequestRef.current || lastSubmittedIndexRef.current >= currentIndex) return;
    if (isSpeedrun && speedrunEndedRef.current) return;
    if (mySkipCards <= 0) return toast("你的跳題卡不足！請先去商城購買喔。", "warning", 3000);

    const request = {};
    skipRequestRef.current = request;
    setIsSkipping(true);
    try {
      const { skipCards } = await api.syncUser();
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
      toast("已退出練習（本次不記錄成績）", "info", 2800);
    }
    setGameState('start');
  }, [results, isWrongBookMode, isGuest, userName, leaderboardData, toast]);

  const startChapterDrill = useCallback((chapterNumbers, count = 15) => {
    const validChapters = (chapterNumbers || []).map(Number).filter(n => !isNaN(n));
    if (!validChapters.length) return;
    startSession(null, {
      enableCore: true,
      selectedChapters: validChapters,
      enableElective: false,
      selectedElectives: [],
      count,
      showHints: settings.showHints
    });
  }, [startSession, settings.showHints]);

  const handleRestart = useCallback(() => {
    setGameState('start');
    setIsWrongBookMode(false);
    if (isGuest) { setUserName(""); setIsGuest(false); }
  }, [isGuest, setUserName]);

  const handleRemoveFromBook = useCallback((questionId) => {
    removeFromBook(questionId);
    toast(`🗑️ 已手動移除！\n🪙 +5 金幣  ✨ +2 經驗值`, "success", 3000);
    if (userName && userName !== "訪客 (未登入)" && !isGuest) {
      api.wrongBookReward({ questionId })
        .then(() => setTimeout(refetchLeaderboard, 2000))
        .catch(() => {});
    }
  }, [removeFromBook, userName, isGuest, toast, refetchLeaderboard]);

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

  const canShowWrongBookBtn = gameState === 'start' && userName && userName !== "訪客 (未登入)";

  const isEmbeddedApp = gameState === 'flipped' || gameState === 'simulation' || gameState === 'reflection';
  const showAppShell  = gameState !== 'playing' && gameState !== 'pet-arena' && gameState !== 'flashcards';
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
    <div className={`study-app app-shell-bg min-h-[100dvh] flex flex-col transition-colors duration-300 relative ${showAppShell && !isEmbeddedApp ? 'pb-20 md:pb-6' : ''}`}>

      <NetworkStatusToast isOnline={isOnline} justReconnected={justReconnected} />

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
              <img
                src="https://i.imgur.com/wZLVI47.jpeg"
                referrerPolicy="no-referrer"
                alt="軒軒陪你溫Bio"
                className="w-8 h-8 rounded-xl object-cover shadow-sm group-hover:scale-105 transition-transform"
              />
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
                    <i className={`fas ${tab.icon} text-xs`}></i>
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
                  <i className="fas fa-grid-2"></i>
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
                  <i className="fas fa-arrow-up-right-from-square"></i>
                  <span className="hidden sm:inline">另開</span>
                </a>
              )}

              {isEmbeddedApp && (
                <button
                  type="button"
                  onClick={() => setGameState('start')}
                  className="md:hidden h-9 px-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center gap-1 shadow-sm"
                >
                  <i className="fas fa-arrow-left"></i>
                  <span>返回</span>
                </button>
              )}

              {!isEmbeddedApp && (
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
                      <i className="fas fa-book-bookmark text-sm"></i>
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
                    <i className="fas fa-trophy text-sm"></i>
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
                    <i className="fas fa-store text-sm"></i>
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
                  <i className="fas fa-user-shield text-sm"></i>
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
                {isDark ? <i className="fas fa-sun text-sm"></i> : <i className="fas fa-moon text-sm"></i>}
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
          {isDark ? <i className="fas fa-sun text-base"></i> : <i className="fas fa-moon text-base"></i>}
        </button>
      )}

      {/* 📱 整合式子應用畫布（桌面貼齊頂部列；手機自動預留底部導覽列高度） */}
      {gameState === 'flipped' && (
        <motion.div key="flipped" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="flex-1 flex flex-col w-full h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-3.5rem)] bg-white dark:bg-gray-900">
          <iframe
            src="apps/flipped-classroom/"
            data-embedded-app="true"
            onLoad={(e) => syncEmbeddedTheme(e.currentTarget)}
            className="flex-1 w-full h-full min-h-[calc(100dvh-7.5rem)] md:min-h-[calc(100dvh-3.5rem)] block border-0"
            allow="autoplay; fullscreen"
            title="翻轉課堂"
          />
        </motion.div>
      )}
      {gameState === 'simulation' && (
        <motion.div key="simulation" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="flex-1 flex flex-col w-full h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-3.5rem)] bg-white dark:bg-gray-900">
          <iframe
            src="apps/simulation/"
            data-embedded-app="true"
            onLoad={(e) => syncEmbeddedTheme(e.currentTarget)}
            className="flex-1 w-full h-full min-h-[calc(100dvh-7.5rem)] md:min-h-[calc(100dvh-3.5rem)] block border-0"
            allow="autoplay; fullscreen"
            title="互動模擬"
          />
        </motion.div>
      )}
      {gameState === 'reflection' && (
        <motion.div key="reflection" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="flex-1 flex flex-col w-full h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-3.5rem)] bg-white dark:bg-gray-900">
          <iframe
            src="apps/lesson-reflection/"
            data-embedded-app="true"
            onLoad={(e) => syncEmbeddedTheme(e.currentTarget)}
            className="flex-1 w-full h-full min-h-[calc(100dvh-7.5rem)] md:min-h-[calc(100dvh-3.5rem)] block border-0"
            title="課堂學習心得"
            allow="fullscreen"
          />
        </motion.div>
      )}

      <main className={isEmbeddedApp ? 'hidden' : 'flex-1 w-full flex flex-col items-center justify-start sm:justify-center px-2.5 sm:px-4 py-3 sm:py-5'}>
      <React.Suspense fallback={<LazyScreenFallback />}>
      <AnimatePresence mode="wait">
        {gameState === 'start' && (
          <motion.div key="start" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="w-full flex justify-center">
            <StartScreen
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
              onShowPetArena={() => setGameState('pet-arena')}
              onShowShop={() => setGameState('shop')}
              onShowLeaderboard={() => setGameState('leaderboard')}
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

        {gameState === 'pet-arena' && (
          <PetArena
            key="pet-arena"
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
              initialSettings={settings}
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

        {gameState === 'stats' && (
          <motion.div key="stats" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} className="w-full flex justify-center">
            <StatsScreen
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
              data={questions[currentIndex]}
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
              results={results}
              onRestart={handleRestart}
              totalTime={timerMs}
              leaderboardData={leaderboardData}
              userName={userName}
              loadingRank={loadingRank}
              debugInfo={debugInfo}
              isGuest={isGuest}
              pendingSubmitCount={pendingSubmitCount}
              scope={lastScope}
              isWrongBookMode={isWrongBookMode}
              wrongBookRemovedCount={wrongBookRemovedRef.current}
              wrongBookCoinsEarned={wrongBookCoinsRef.current}
              currentRunSubmittedAt={currentRunSubmittedAt}
            />
          </motion.div>
        )}
      </AnimatePresence>
      </React.Suspense>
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
                  <i className={`fas ${tab.icon} text-base leading-none mb-1`}></i>
                  <span className="text-[10px] leading-none">{tab.mobileLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* 🔐 管理員登入 Modal */}
      {adminModal.open && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4"
             onClick={() => setAdminModal({ open: false, target: null, pwd: '', loading: false, error: '' })}>
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 w-full max-w-sm"
               onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100 mb-1">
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

/* ============================================================================
 * 【區塊 5】CUSTOM HOOKS
 * ============================================================================ */

function useDarkMode() {
  const [isDark, setIsDark] = useState(() => {
    try { return localStorage.getItem(CONFIG.STORAGE.darkMode) === 'true'; }
    catch (e) { return false; }
  });
  useEffect(() => {
    try {
      document.documentElement.classList.toggle('dark', isDark);
      localStorage.setItem(CONFIG.STORAGE.darkMode, isDark ? 'true' : 'false');
    } catch (e) {}
  }, [isDark]);
  useEffect(() => {
    const sync = (event) => {
      if (event.key === CONFIG.STORAGE.darkMode) setIsDark(event.newValue === 'true');
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  return [isDark, setIsDark];
}

/* 🆕 共用 Hook：偵測 <html> 上的 dark class 變化，供圖表元件使用 */
function useDarkModeClass() {
  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark')
  );
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    const sync = () => setIsDark(html.classList.contains('dark'));
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(html, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, []);
  return isDark;
}

function usePersistedUser() {
  const [userName, setUserName] = useState(() => {
    try {
      return localStorage.getItem(CONFIG.STORAGE.username) || getAppSession_()?.name || "";
    } catch (e) { return ""; }
  });

  const setAndPersist = useCallback((name) => {
    const finalName = name || "";
    setUserName(finalName);
    try {
      if (finalName && finalName !== "訪客 (未登入)") {
        localStorage.setItem(CONFIG.STORAGE.username, finalName);
      } else {
        localStorage.removeItem(CONFIG.STORAGE.username);
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    const syncAccount = event => {
      if (event.key === CONFIG.STORAGE.username || event.key === null) {
        setUserName(event.newValue || "");
      }
    };
    window.addEventListener("storage", syncAccount);
    return () => window.removeEventListener("storage", syncAccount);
  }, []);

  useEffect(() => {
    if (userName && userName !== "訪客 (未登入)") document.body.classList.add('logged-in');
    else document.body.classList.remove('logged-in');
  }, [userName]);

  useEffect(() => {
    if (userName || !getAppSession_()) return;
    let cancelled = false;
    restoreSessionOwner_().then(owner => {
      if (!cancelled && owner?.name && owner.token === getAppSession_()?.token) setAndPersist(owner.name);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [userName, setAndPersist]);

  return [userName, setAndPersist];
}

function useWrongBook(userName, leaderboardData, isOnline, refetchLeaderboard) {
  const storageKey = userName && userName !== "訪客 (未登入)"
    ? CONFIG.STORAGE.wrongBookPrefix + userName
    : 'bio_campaign_guest_wrong_v1';
  const localOnly=!userName || userName==='訪客 (未登入)';
  const store = useMemo(() => {
    const state = { book: {}, pending: [], syncing: false };
    if (!storageKey) return state;
    try {
      const raw = localStorage.getItem(storageKey + ':sync');
      if (raw) {
        const saved = JSON.parse(raw);
        state.book = saved.book || {};
        state.pending = Array.isArray(saved.pending) ? saved.pending : [];
        return state;
      }
      state.book = JSON.parse(localStorage.getItem(storageKey)) || {};
    } catch (error) {
      console.warn("無法載入本機錯題簿:", error);
    }
    return state;
  }, [storageKey]);
  const activeStoreRef = useRef(store);
  const [snapshot, setSnapshot] = useState(() => ({ store, book: store.book }));
  const wrongBook = snapshot.store === store ? snapshot.book : store.book;

  useEffect(() => {
    activeStoreRef.current = store;
  }, [store]);

  const save = useCallback(() => {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey + ':sync', JSON.stringify({
        book: store.book,
        pending: store.pending
      }));
    } catch (error) {
      console.warn("無法儲存本機錯題簿:", error);
    }
  }, [storageKey, store]);

  const publish = useCallback(book => {
    store.book = book;
    if (localOnly) store.pending=[];
    save();
    setSnapshot({ store, book });
  }, [store, save]);

  useEffect(() => {
    if (localOnly || !storageKey || leaderboardData?.wrongBook === undefined || store.pending.length) return;
    const legacyNotes = [];
    const merged = Object.fromEntries(Object.entries(leaderboardData.wrongBook || {}).map(([id, entry]) => {
      const local = Object.prototype.hasOwnProperty.call(store.book, id) ? store.book[id] : {};
      if (entry.note === undefined && (local.note || local.tags?.length)) {
        legacyNotes.push({action:'wrongbook_note', questionId:id, note:local.note, tags:local.tags});
      }
      return [id, { ...entry, note: entry.note ?? local.note, tags: entry.tags ?? local.tags }];
    }));
    store.pending.push(...legacyNotes);
    publish(merged);
  }, [storageKey, leaderboardData, store, publish]);

  const sync = useCallback(async () => {
    if (localOnly || !storageKey || !isOnline || store.syncing || !store.pending.length) return;
    store.syncing = true;
    try {
      while (activeStoreRef.current === store && store.pending.length) {
        if (!accountCredential_(userName)) return;
        const response = await postMainApi_(store.pending[0]);
        const result = await response.json();
        if (!response.ok || result?.result !== 'success') {
          throw new Error(result?.message || '錯題簿同步失敗');
        }
        store.pending.shift();
        save();
      }
      if (activeStoreRef.current === store) refetchLeaderboard({ fresh: true });
    } catch (error) {
      console.warn("錯題簿同步失敗，將重試:", error);
    } finally {
      store.syncing = false;
    }
  }, [storageKey, isOnline, store, save, userName, refetchLeaderboard]);

  useEffect(() => {
    if (!storageKey || !isOnline) return;
    sync();
    const timer = setInterval(sync, 15000);
    window.addEventListener('google-authenticated', sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener('google-authenticated', sync);
    };
  }, [storageKey, isOnline, sync]);

  const addWrong = useCallback((question, confidence = '') => {
    const questionId = getQuestionId(question);
    if (!storageKey || !questionId) return;
    const entry = Object.prototype.hasOwnProperty.call(store.book, questionId) ? store.book[questionId] : {};
    const now = Date.now();
    const existingTags = Array.isArray(entry.tags) ? entry.tags : [];
    const nextTags = confidence === 'sure' && !existingTags.includes('sure_wrong')
      ? [...existingTags, 'sure_wrong']
      : existingTags;
    store.pending.push({ action: 'wrongbook_add', questionId });
    if (confidence === 'sure' && !existingTags.includes('sure_wrong')) {
      store.pending.push({ action: 'wrongbook_note', questionId, note: entry.note || '', tags: nextTags });
    }
    publish({
      ...store.book,
      [questionId]: {
        ...entry,
        tags: nextTags,
        correctStreak: 0,
        wrongCount: (Number(entry.wrongCount) || 0) + 1,
        addedAt: entry.addedAt || now,
        lastWrongAt: now
      }
    });
    sync();
  }, [storageKey, store, publish, sync]);

  const recordReviewAnswer = useCallback((question, isCorrect, embedded = false) => {
    const questionId = getQuestionId(question);
    const unchanged = { removed: false, newStreak: 0 };
    if (!storageKey || !questionId || typeof isCorrect !== 'boolean') return unchanged;

    const exists = Object.prototype.hasOwnProperty.call(store.book, questionId);
    if (!exists) {
      if (!isCorrect) addWrong(question);
      return unchanged;
    }

    const { [questionId]: entry, ...remaining } = store.book;
    if (isCorrect && reviewDueAt(entry) > Date.now()) {
      return {removed:false, early:true, newStreak:entry.correctStreak};
    }
    const newStreak = isCorrect ? (Number(entry.correctStreak) || 0) + 1 : 0;
    const removed = newStreak >= CONFIG.WRONG_BOOK_MASTERY_THRESHOLD;
    const now = Date.now();
    const updated = {
      ...entry,
      correctStreak: newStreak,
      lastReviewAt: now
    };
    if (!isCorrect) {
      updated.wrongCount = (Number(entry.wrongCount) || 0) + 1;
      updated.lastWrongAt = now;
    }
    store.pending.push({
      action: 'wrongbook_review', embedded,
      questionId,
      isCorrect,
      threshold: CONFIG.WRONG_BOOK_MASTERY_THRESHOLD
    });
    publish(removed ? remaining : { ...remaining, [questionId]: updated });
    sync();
    return { removed, newStreak };
  }, [storageKey, store, addWrong, publish, sync]);

  const removeFromBook = useCallback(questionId => {
    if (!storageKey || !Object.prototype.hasOwnProperty.call(store.book, questionId)) return;
    const { [questionId]: entry, ...remaining } = store.book;
    store.pending.push({ action: 'wrongbook_remove', questionId });
    publish(remaining);
    sync();
  }, [storageKey, store, publish, sync]);

  const updateNote = useCallback((questionId, note, tags) => {
    if (!Object.prototype.hasOwnProperty.call(store.book, questionId)) return;
    const entry = store.book[questionId];
    store.pending.push({action:'wrongbook_note', questionId, note, tags});
    publish({ ...store.book, [questionId]: { ...entry, note, tags } });
    sync();
  }, [store, publish, sync]);

  const count = Object.keys(wrongBook).length;
  return { wrongBook, count, addWrong, recordReviewAnswer, removeFromBook, updateNote };
}

function useLeaderboard(userName) {
  const [snapshot, setSnapshot] = useState(null);
  const requestRef = useRef(null);
  const retryCount = useRef(0);
  const current = snapshot?.userName === userName ? snapshot : null;

  const refetch = useCallback(({ fresh = false } = {}) => {
    if (!userName || userName === "訪客 (未登入)") {
      requestRef.current = null;
      setSnapshot(null);
      return;
    }
    const session = getAppSession_();
    if (session && !session.name) {
      const request = {restoring: session.token};
      requestRef.current = request;
      request.promise = restoreSessionOwner_().then(owner => {
        if (requestRef.current === request) refetch({fresh:true});
      }).catch(error => {
        if (requestRef.current === request) {
          requestRef.current = null;
          setSnapshot({userName, data:null, error, loading:false});
        }
      });
      return request.promise;
    }
    const credential = accountCredential_(userName);
    if (!credential) {
      requestRef.current = null;
      setSnapshot({ userName, data: null, error: googleSignInRequired_(), loading: false });
      return;
    }
    if (!fresh && requestRef.current?.credential === credential) return requestRef.current.promise;
    const request = { credential };
    requestRef.current = request;
    setSnapshot(previous => ({
      userName,
      data: previous?.userName === userName ? previous.data : null,
      error: null,
      loading: true
    }));
    request.promise = api.fetchLeaderboard().then(data => {
      if (requestRef.current !== request) return;
      retryCount.current = 0;
      setSnapshot({ userName, data, error: null, loading: false });
    }).catch(error => {
      if (requestRef.current !== request) return;
      console.warn("進度載入失敗:", error);
      setSnapshot(previous => ({
        userName,
        data: !error.authRequired && previous?.userName === userName ? previous.data : null,
        error,
        loading: false
      }));
    }).finally(() => {
      if (requestRef.current === request) requestRef.current = null;
    });
    return request.promise;
  }, [userName]);

  useEffect(() => {
    retryCount.current = 0;
    refetch();
    window.addEventListener("google-authenticated", refetch);
    window.addEventListener("google-auth-cleared", refetch);
    window.addEventListener("online", refetch);
    return () => {
      requestRef.current = null;
      window.removeEventListener("google-authenticated", refetch);
      window.removeEventListener("google-auth-cleared", refetch);
      window.removeEventListener("online", refetch);
    };
  }, [refetch]);

  const error = current?.error;
  useEffect(() => {
    if (!error || error.authRequired || retryCount.current >= 2 || navigator.onLine === false) return;
    const timer = setTimeout(() => {
      retryCount.current += 1;
      refetch();
    }, retryCount.current === 0 ? 3000 : 10000);
    return () => clearTimeout(timer);
  }, [error, refetch]);

  return { data: current?.data ?? null, loading: current?.loading ?? false, error: error ?? null, refetch };
}

function useQuestionPool() {
  const [source, setSource] = useState("loading");
  const [pool, setPool] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const generation=useRef(0);
  const reload = useCallback((force = true) => {
    const id=++generation.current;
    setLoading(true);
    setError(null);
    let settled=false;
    api.fetchQuestions({
      force: force !== false,
      onBaseReady(rows) {
        if (settled || id !== generation.current || !Array.isArray(rows) || !rows.some(isQuestionComplete)) return;
        setPool(rows);
        setSource(rows.source || 'papers');
        setLoading(false);
      }
    })
      .then(data => {
        if (id!==generation.current) return;
        settled=true;
        if (!Array.isArray(data)) throw new Error("題庫格式異常");
        setPool(data);
        setSource(data.source || "live");
      })
      .catch(err => {
        if (id!==generation.current) return;
        console.error("載入題庫失敗:", err);
        setError(err.message || String(err));
      })
      .finally(() => { if (id===generation.current) setLoading(false); });
  }, []);

  useEffect(() => { reload(false); }, [reload]);
  useEffect(() => {
    if (source === 'live') return;
    const syncOnline = () => reload(false);
    window.addEventListener('online', syncOnline);
    return () => window.removeEventListener('online', syncOnline);
  }, [source, reload]);
  return { pool, loading, error, reload, source };
}

const autoSignInAttempted = new Set();

function useGoogleSignIn(userName, onSignIn, needsLogin) {
  const toast = useToast();
  useEffect(() => {
    if (userName && !needsLogin) return;
    let attempts = 0;
    const tryInit = () => {
      const identity = window.google?.accounts?.id;
      const button = document.getElementById("googleSignInDiv");
      if (!identity || !button) {
        if (++attempts >= CONFIG.GOOGLE_SIGNIN_MAX_ATTEMPTS) clearInterval(timer);
        return;
      }
      clearInterval(timer);
      identity.initialize({
        client_id: CONFIG.GOOGLE_CLIENT_ID,
        hd: CONFIG.ALLOWED_EMAIL_DOMAIN.replace('@', ''),
        auto_select: true,
        callback: (response) => {
          const { credential } = response;
          if (!credential) return;
          const profile = decodeJwtResponse(credential);
          const email = String(profile.email || '').toLowerCase();
          if (!profile.name || !email.endsWith(CONFIG.ALLOWED_EMAIL_DOMAIN.toLowerCase())) {
            toast(`請使用學校的 ${CONFIG.ALLOWED_EMAIL_DOMAIN} 帳戶登入。`, "warning", 5000);
            return;
          }
          const verifiedName = profile.name.trim();
          api.setGoogleCredential(response.credential);
          if (userName !== verifiedName) onSignIn(verifiedName);
        }
      });
      identity.renderButton(button, { theme: "outline", size: "large", text: "continue_with" });
      if (userName && needsLogin && !autoSignInAttempted.has(userName)) {
        autoSignInAttempted.add(userName);
        identity.prompt();
      }
    };
    const timer = setInterval(tryInit, 100);
    return () => {
      clearInterval(timer);
      window.google?.accounts?.id?.cancel();
    };
  }, [userName, onSignIn, needsLogin, toast]);
}

function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [justReconnected, setJustReconnected] = useState(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setJustReconnected(true);
      setTimeout(() => setJustReconnected(false), 3000);
    };
    const handleOffline = () => {
      setIsOnline(false);
      setJustReconnected(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return { isOnline, justReconnected };
}

function useImagePreload(questions, currentIndex, ahead = CONFIG.PRELOAD_AHEAD) {
  useEffect(() => {
    if (!questions || questions.length === 0) return;
    const end = Math.min(currentIndex + ahead, questions.length - 1);
    for (let i = currentIndex + 1; i <= end; i++) {
      const urls = collectImageUrls(questions[i]);
      for (let j = 0; j < urls.length; j++) preloadImage(urls[j]);
    }
  }, [questions, currentIndex, ahead]);
}

function useAntiCheat(gameState, currentIndex, isWrongBookMode) {
  const toast = useToast();
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const questionStartTimeRef = useRef(Date.now());
  const perQuestionTimesRef  = useRef([]);
  const hasWarnedRef         = useRef(false);

  const hiddenAtRef          = useRef(0);

  useEffect(() => {
    if (gameState !== 'playing' || isWrongBookMode) {
      hiddenAtRef.current = 0;
      return;
    }

    const handleVisibility = () => {
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
      } else if (hiddenAtRef.current) {
        const awayMs = Date.now() - hiddenAtRef.current;
        hiddenAtRef.current = 0;
        // Ignore transient focus blips (< 2s) such as OS notifications or split-view adjustments.
        if (awayMs < 2000) return;
        setTabSwitchCount(c => c + 1);
        if (CONFIG.ANTI_CHEAT.warnOnTabSwitch && !hasWarnedRef.current) {
          toast('⚠️ 偵測到離開頁面！請勿切換視窗或查閱外部資料，否則本次成績可能不被記錄。', 'warning', 5000);
          hasWarnedRef.current = true;
          setTimeout(() => { hasWarnedRef.current = false; }, 10000);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [gameState, isWrongBookMode, toast]);

  useEffect(() => {
    if (gameState === 'playing') {
      questionStartTimeRef.current = Date.now();
    }
  }, [currentIndex, gameState]);

  const recordAnswerTime = useCallback(() => {
    const elapsed = Date.now() - questionStartTimeRef.current;
    perQuestionTimesRef.current.push(elapsed);
    questionStartTimeRef.current = Date.now();
  }, []);

  const resetAntiCheat = useCallback((resume = {}) => {
    setTabSwitchCount(resume.switches || 0);
    perQuestionTimesRef.current = resume.times?.slice() || [];
    questionStartTimeRef.current = Date.now();
    hasWarnedRef.current = false;
  }, []);

  const getCheatReport = useCallback((timeUsed, accuracy, questionCount = CONFIG.QUESTIONS_PER_SESSION) => {
  const reasons = [];
  const AC = CONFIG.ANTI_CHEAT;
  const effectiveMinTimeMs = Math.min(AC.minTimeMs, Math.max(3000, Number(questionCount || 20) * 1500));

  // Accuracy is an outcome, never evidence of cheating.
  if (timeUsed <= effectiveMinTimeMs) {
    reasons.push(`整局時間過短（${(timeUsed/1000).toFixed(1)} 秒，低於最低 ${(effectiveMinTimeMs/1000).toFixed(1)} 秒門檻）`);
  }

  let tooFast = 0;
  const times = perQuestionTimesRef.current;
  for (let i = 0; i < times.length; i++) {
    if (times[i] < AC.minTimePerQuestionMs) tooFast++;
  }
  if (tooFast >= AC.maxTooFastQuestions) {
    reasons.push(`有 ${tooFast} 題在 ${AC.minTimePerQuestionMs}ms 內秒答`);
  }

  if (tabSwitchCount > AC.maxTabSwitches) {
    reasons.push(`遊戲期間切換頁面/視窗 ${tabSwitchCount} 次`);
  }

  return {
    isSuspicious: reasons.length > 0,
    reasons,
    stats: { tabSwitchCount, tooFastCount: tooFast, timeUsed, accuracy }
  };
}, [tabSwitchCount]);

  return { tabSwitchCount, perQuestionTimesRef, recordAnswerTime, resetAntiCheat, getCheatReport };  // 🆕 補這行
}           

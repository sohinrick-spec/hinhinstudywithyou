/* ============================================================================
 * FlashcardDeckScreen — DSE Biology 4-Section Leitner Flashcard System
 * ============================================================================ */

const FC_ROUND_SIZE = 20;
const FC_MAX_DUE_RATIO = 0.25;
const FC_RECENT_LIMIT = 60;
const FC_BOX_DAYS = { 1: 1, 2: 2, 3: 4, 4: 7, 5: 14 };
const FC_BOX_LABELS = {
  0: '新卡',
  1: 'Box 1 (每日)',
  2: 'Box 2 (每2天)',
  3: 'Box 3 (每4天)',
  4: 'Box 4 (每7天)',
  5: 'Box 5 (每14天)'
};

const FC_SECTION_THEMES = {
  cells: {
    id: 'cells',
    num: 1,
    zh: '細胞與生命分子',
    en: 'Cells & Molecules of Life',
    desc: '生物分子、細胞結構、跨膜轉運、酶、光合與呼吸作用',
    dotClass: 'bg-sky-500',
    badgeClass: 'bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-200 border-sky-200 dark:border-sky-700',
    headerBg: 'bg-gradient-to-r from-sky-500 to-cyan-600 text-white',
    cardBorder: 'border-sky-300 dark:border-sky-700',
    cardBg: 'bg-gradient-to-br from-white via-sky-50/50 to-cyan-50/70 dark:from-slate-800 dark:via-slate-800 dark:to-sky-950/50',
    pillBg: 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300',
    progressBar: 'bg-sky-500'
  },
  organisms: {
    id: 'organisms',
    num: 2,
    zh: '生物與環境',
    en: 'Organisms & Environment',
    desc: '營養、氣體交換、轉運、協調、運動、生殖與生態系',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700',
    headerBg: 'bg-gradient-to-r from-emerald-500 to-green-600 text-white',
    cardBorder: 'border-emerald-300 dark:border-emerald-700',
    cardBg: 'bg-gradient-to-br from-white via-emerald-50/50 to-green-50/70 dark:from-slate-800 dark:via-slate-800 dark:to-emerald-950/50',
    pillBg: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300',
    progressBar: 'bg-emerald-500'
  },
  genetics: {
    id: 'genetics',
    num: 3,
    zh: '遺傳與進化',
    en: 'Genetics & Evolution',
    desc: '細胞分裂、基礎與分子遺傳、生物工程、多樣性與進化',
    dotClass: 'bg-violet-500',
    badgeClass: 'bg-violet-100 dark:bg-violet-900/60 text-violet-700 dark:text-violet-200 border-violet-200 dark:border-violet-700',
    headerBg: 'bg-gradient-to-r from-violet-500 to-fuchsia-600 text-white',
    cardBorder: 'border-violet-300 dark:border-violet-700',
    cardBg: 'bg-gradient-to-br from-white via-violet-50/50 to-fuchsia-50/70 dark:from-slate-800 dark:via-slate-800 dark:to-violet-950/50',
    pillBg: 'bg-violet-50 dark:bg-violet-950/60 border-violet-200 dark:border-violet-800 text-violet-700 dark:text-violet-300',
    progressBar: 'bg-violet-500'
  },
  health: {
    id: 'health',
    num: 4,
    zh: '健康與疾病',
    en: 'Health & Diseases',
    desc: '身體防禦機制、傳染病與非傳染病',
    dotClass: 'bg-rose-500',
    badgeClass: 'bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-200 border-rose-200 dark:border-rose-700',
    headerBg: 'bg-gradient-to-r from-rose-500 to-red-600 text-white',
    cardBorder: 'border-rose-300 dark:border-rose-700',
    cardBg: 'bg-gradient-to-br from-white via-rose-50/50 to-red-50/70 dark:from-slate-800 dark:via-slate-800 dark:to-rose-950/50',
    pillBg: 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300',
    progressBar: 'bg-rose-500'
  }
};

const FC_SECTION_ORDER = ['cells', 'organisms', 'genetics', 'health'];

const FC_KIND_LABELS = {
  term: '關鍵術語',
  structure: '生物結構',
  question: '概念問答'
};

function addDaysHK(dateStr, days) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + Number(days || 0));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function previewLeitnerOutcome(prevEntry, rating) {
  const prevBox = Array.isArray(prevEntry) ? (Number(prevEntry[0]) || 0) : 0;
  let nextBox = 1;
  if (rating === 'forgot') {
    nextBox = 1;
  } else if (rating === 'fuzzy') {
    if (prevBox <= 1) nextBox = 1;
    else if (prevBox === 5) nextBox = 4;
    else nextBox = prevBox;
  } else if (rating === 'known') {
    nextBox = Math.min(5, Math.max(1, prevBox) + 1);
  }
  const days = FC_BOX_DAYS[nextBox] || 1;
  return { nextBox, days };
}

function applyLeitnerLocal(prevEntry, rating, todayStr) {
  const prevReviews = Array.isArray(prevEntry) ? (Number(prevEntry[2]) || 0) : 0;
  const prevForgot = Array.isArray(prevEntry) ? (Number(prevEntry[3]) || 0) : 0;
  const { nextBox, days } = previewLeitnerOutcome(prevEntry, rating);
  return [
    nextBox,
    addDaysHK(todayStr, days),
    prevReviews + 1,
    rating === 'forgot' ? prevForgot + 1 : prevForgot,
    todayStr
  ];
}

function filterFlashcardsByScope(cards, cfg) {
  if (!Array.isArray(cards) || !cfg) return [];
  return cards.filter((card) => {
    if (card.electiveCode) {
      return Boolean(cfg.enableElective) &&
        Array.isArray(cfg.selectedElectives) &&
        cfg.selectedElectives.includes(card.electiveCode);
    }
    return Boolean(cfg.enableCore) &&
      Array.isArray(cfg.selectedChapters) &&
      cfg.selectedChapters.includes(card.chapterNum);
  });
}

function readRecentFlashcardIds(storageKey) {
  try {
    const raw = JSON.parse(sessionStorage.getItem(`${storageKey}:recent`) || '[]');
    return Array.isArray(raw) ? raw.filter((id) => typeof id === 'string') : [];
  } catch (_) {
    return [];
  }
}

function saveRecentFlashcardIds(storageKey, ids) {
  try {
    sessionStorage.setItem(`${storageKey}:recent`, JSON.stringify(ids.slice(-FC_RECENT_LIMIT)));
  } catch (_) {}
}

function mergeProgressMaps(localMap, remoteMap) {
  const merged = { ...(localMap || {}) };
  if (!remoteMap || typeof remoteMap !== 'object') return merged;
  const keys = Object.keys(remoteMap);
  for (let i = 0; i < keys.length; i++) {
    const id = keys[i];
    const remoteEntry = remoteMap[id];
    const localEntry = merged[id];
    if (!Array.isArray(remoteEntry)) continue;
    if (!Array.isArray(localEntry)) {
      merged[id] = remoteEntry;
      continue;
    }
    const localReviews = Number(localEntry[2]) || 0;
    const remoteReviews = Number(remoteEntry[2]) || 0;
    if (remoteReviews > localReviews) {
      merged[id] = remoteEntry;
    } else if (remoteReviews === localReviews && String(remoteEntry[4] || '') > String(localEntry[4] || '')) {
      merged[id] = remoteEntry;
    }
  }
  return merged;
}

function balanceByChapter(cards) {
  const byChapter = new Map();
  shuffleArray(cards).forEach((card) => {
    const k = card.chapterKey || 'other';
    if (!byChapter.has(k)) byChapter.set(k, []);
    byChapter.get(k).push(card);
  });
  const queues = shuffleArray([...byChapter.values()]);
  const balanced = [];
  let added = true;
  while (added) {
    added = false;
    for (let i = 0; i < queues.length; i++) {
      if (queues[i].length > 0) {
        balanced.push(queues[i].shift());
        added = true;
      }
    }
  }
  return balanced;
}

function selectLeitnerRound(scopedCards, progressMap, todayStr, limit = FC_ROUND_SIZE, recentIds = []) {
  if (!scopedCards.length) return [];
  const recentSet = new Set(Array.isArray(recentIds) ? recentIds : []);
  const recentRank = new Map();
  if (Array.isArray(recentIds)) {
    recentIds.forEach((id, idx) => recentRank.set(id, idx));
  }

  const due = [];
  const unseenFresh = [];
  const unseenRecent = [];
  const upcoming = [];

  for (let i = 0; i < scopedCards.length; i++) {
    const card = scopedCards[i];
    const entry = progressMap[card.id];
    const box = Array.isArray(entry) ? (Number(entry[0]) || 0) : 0;
    const nextReview = Array.isArray(entry) ? String(entry[1] || '') : '';
    const lastReviewed = Array.isArray(entry) ? String(entry[4] || '') : '';
    const isRecent = recentSet.has(card.id);
    if (box <= 0 || !nextReview) {
      if (isRecent) unseenRecent.push(card);
      else unseenFresh.push(card);
    } else if (nextReview <= todayStr) {
      due.push({ card, box, nextReview, isRecent });
    } else {
      upcoming.push({
        card,
        box,
        nextReview,
        lastReviewed,
        isRecent,
        rank: isRecent ? (recentRank.get(card.id) ?? 0) : -1
      });
    }
  }

  const dueSorted = shuffleArray(due).sort((a, b) => {
    if (a.isRecent !== b.isRecent) return a.isRecent ? 1 : -1;
    if (a.box !== b.box) return a.box - b.box;
    return a.nextReview.localeCompare(b.nextReview);
  });

  const balancedUnseen = [
    ...balanceByChapter(unseenFresh),
    ...balanceByChapter(unseenRecent)
  ];

  // Rotate upcoming cards by least-recently-seen first so single-chapter practice doesn't repeat the same Box 1 subset
  const upcomingSorted = shuffleArray(upcoming).sort((a, b) => {
    if (a.isRecent !== b.isRecent) return a.isRecent ? 1 : -1;
    if (a.lastReviewed !== b.lastReviewed) return a.lastReviewed.localeCompare(b.lastReviewed);
    if (a.rank !== b.rank) return a.rank - b.rank;
    if (a.box !== b.box) return a.box - b.box;
    return a.nextReview.localeCompare(b.nextReview);
  });

  const picked = [];
  const deferredPriority = [];
  const deferredUpcoming = [];
  const seenIds = new Set();
  const seenTerms = new Set();
  const seenTermsEn = new Set();

  const hasOverlapInRound = (card) => {
    const t = String(card.term || '').trim().toLowerCase();
    const te = String(card.termEn || '').trim().toLowerCase();
    if (t && seenTerms.has(t)) return true;
    if (te && seenTermsEn.has(te)) return true;
    if (t.length >= 2) {
      for (let i = 0; i < picked.length; i++) {
        const p = picked[i];
        if (p.chapterKey !== card.chapterKey) continue;
        const pt = String(p.term || '').trim().toLowerCase();
        if (pt.length >= 2 && (t.includes(pt) || pt.includes(t))) return true;
      }
    }
    return false;
  };

  const tryPush = (card, allowNearOverlap, deferredList = deferredPriority) => {
    if (!card || seenIds.has(card.id) || picked.length >= limit) return false;
    if (!allowNearOverlap && hasOverlapInRound(card)) {
      deferredList.push(card);
      return false;
    }
    seenIds.add(card.id);
    const t = String(card.term || '').trim().toLowerCase();
    const te = String(card.termEn || '').trim().toLowerCase();
    if (t) seenTerms.add(t);
    if (te) seenTermsEn.add(te);
    picked.push(card);
    return true;
  };

  // Cap repeating due cards to <= 25% of round while unseen cards remain
  const maxInitialDue = balancedUnseen.length > 0
    ? Math.min(dueSorted.length, Math.max(1, Math.floor(limit * FC_MAX_DUE_RATIO)))
    : dueSorted.length;

  let duePicked = 0;
  let dueCursor = 0;
  for (; dueCursor < dueSorted.length && duePicked < maxInitialDue && picked.length < limit; dueCursor++) {
    if (tryPush(dueSorted[dueCursor].card, false, deferredPriority)) duePicked++;
  }

  for (let i = 0; i < balancedUnseen.length && picked.length < limit; i++) {
    tryPush(balancedUnseen[i], false, deferredPriority);
  }
  for (; dueCursor < dueSorted.length && picked.length < limit; dueCursor++) {
    tryPush(dueSorted[dueCursor].card, false, deferredPriority);
  }
  for (let i = 0; i < deferredPriority.length && picked.length < limit; i++) {
    tryPush(deferredPriority[i], true, deferredPriority);
  }
  for (let i = 0; i < upcomingSorted.length && picked.length < limit; i++) {
    tryPush(upcomingSorted[i].card, false, deferredUpcoming);
  }
  for (let i = 0; i < deferredUpcoming.length && picked.length < limit; i++) {
    tryPush(deferredUpcoming[i], true, deferredUpcoming);
  }

  // Mix due review cards naturally among new cards instead of putting all repeats at the start
  return shuffleArray(picked);
}

function readLocalFlashcardState(storageKey) {
  let cards = {};
  let pending = [];
  let stats = { totalReviewed: 0, masteredCount: 0, sessionCount: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (saved && typeof saved === 'object') {
      if (saved.cards && typeof saved.cards === 'object') cards = saved.cards;
      if (Array.isArray(saved.pending)) pending = saved.pending;
      if (saved.stats && typeof saved.stats === 'object') stats = saved.stats;
    }
  } catch (_) {}
  return { cards, pending, stats };
}

function FlashcardDeckScreen({
  userName,
  isGuest,
  isOnline,
  initialSettings,
  initialDirection = '',
  autoStart = false,
  onBack,
  onWalletChange
}) {
  const toast = useToast();
  const [phase, setPhase] = useState('setup'); // 'setup' | 'playing' | 'summary'
  const [deck, setDeck] = useState(null);
  const [deckError, setDeckError] = useState('');
  const [loadingDeck, setLoadingDeck] = useState(true);
  const autoStartedRef = useRef(false);

  const [fcSettings, setFcSettings] = useState(() => ({
    enableCore: initialSettings?.enableCore !== undefined ? Boolean(initialSettings.enableCore) : true,
    selectedChapters: Array.isArray(initialSettings?.selectedChapters) && initialSettings.selectedChapters.length
      ? initialSettings.selectedChapters
      : [...ALL_CHAPTERS],
    enableElective: Boolean(initialSettings?.enableElective),
    selectedElectives: Array.isArray(initialSettings?.selectedElectives) ? initialSettings.selectedElectives : []
  }));

  const [flipDirection, setFlipDirection] = useState(() => {
    if (initialDirection) return initialDirection;
    try {
      return localStorage.getItem('bio_flashcard_dir_v1') || 'term-to-def';
    } catch (_) {
      return 'term-to-def';
    }
  });

  const storageKey = useMemo(() => {
    const tag = userName && !isGuest && userName !== '訪客 (未登入)' ? userName : 'guest';
    return `bio_flashcards_v1:${tag}`;
  }, [userName, isGuest]);

  const [progressMap, setProgressMap] = useState(() => readLocalFlashcardState(storageKey).cards);
  const [pendingQueue, setPendingQueue] = useState(() => readLocalFlashcardState(storageKey).pending);
  const [cloudStats, setCloudStats] = useState(() => readLocalFlashcardState(storageKey).stats);
  const [syncStatus, setSyncStatus] = useState(isGuest ? 'guest' : 'idle'); // 'guest' | 'idle' | 'syncing' | 'synced' | 'local-only'
  const [initialSyncDone, setInitialSyncDone] = useState(() => (
    isGuest || !userName || userName === '訪客 (未登入)' || !isOnline ||
    Object.keys(readLocalFlashcardState(storageKey).cards).length > 0
  ));
  const recentIdsRef = useRef(readRecentFlashcardIds(storageKey));

  useEffect(() => {
    recentIdsRef.current = readRecentFlashcardIds(storageKey);
  }, [storageKey]);

  // Active round states
  const [roundCards, setRoundCards] = useState([]);
  const [roundDirections, setRoundDirections] = useState([]);
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [roundStartMs, setRoundStartMs] = useState(0);
  const [roundDurationMs, setRoundDurationMs] = useState(0);
  const [roundRatings, setRoundRatings] = useState([]); // [{ card, rating, prevBox, nextBox, days }]
  const [roundReward, setRoundReward] = useState(null);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try { return localStorage.getItem('bio_sound_fx') !== 'false'; } catch (_) { return true; }
  });

  const pendingRef = useRef(pendingQueue);
  pendingRef.current = pendingQueue;

  const persistLocal = useCallback((nextCards, nextPending, nextStats) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        cards: nextCards,
        pending: nextPending,
        stats: nextStats
      }));
    } catch (_) {}
  }, [storageKey]);

  // Persist flip direction preference
  const updateDirection = useCallback((dir) => {
    setFlipDirection(dir);
    try { localStorage.setItem('bio_flashcard_dir_v1', dir); } catch (_) {}
    if (phase === 'playing') {
      setIsFlipped(false);
      setRoundDirections((prev) => prev.map((orig, idx) => {
        if (dir === 'term-to-def') return 'term-to-def';
        if (dir === 'def-to-term') return 'def-to-term';
        return idx % 2 === 0 ? 'term-to-def' : 'def-to-term';
      }));
    }
  }, [phase]);

  // Load deck.json
  const loadDeck = useCallback(() => {
    setLoadingDeck(true);
    setDeckError('');
    api.fetchFlashcards()
      .then((data) => {
        setDeck(data);
        setLoadingDeck(false);
      })
      .catch((err) => {
        setDeckError(err?.message || '閃卡載入失敗');
        setLoadingDeck(false);
      });
  }, []);

  useEffect(() => {
    loadDeck();
  }, [loadDeck]);

  // Load local Leitner progress and sync with GAS backend
  useEffect(() => {
    let localCards = {};
    let localPending = [];
    let localStats = { totalReviewed: 0, masteredCount: 0, sessionCount: 0 };
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (saved && typeof saved === 'object') {
        if (saved.cards && typeof saved.cards === 'object') localCards = saved.cards;
        if (Array.isArray(saved.pending)) localPending = saved.pending;
        if (saved.stats && typeof saved.stats === 'object') localStats = saved.stats;
      }
    } catch (_) {}
    setProgressMap(localCards);
    setPendingQueue(localPending);
    setCloudStats(localStats);

    if (isGuest || !userName || userName === '訪客 (未登入)') {
      setSyncStatus('guest');
      setInitialSyncDone(true);
      return;
    }
    if (!isOnline) {
      setSyncStatus('local-only');
      setInitialSyncDone(true);
      return;
    }

    let cancelled = false;
    setSyncStatus('syncing');
    const syncTimeout = setTimeout(() => {
      if (!cancelled) setInitialSyncDone(true);
    }, 1200);

    const syncInitial = async () => {
      try {
        if (localPending.length > 0) {
          const res = await api.syncFlashcardReviews({
            reviews: localPending.slice(0, 50),
            completeRound: false
          });
          if (cancelled) return;
          setProgressMap((prev) => {
            const merged = mergeProgressMaps(prev, res.cards);
            persistLocal(merged, [], res.stats || localStats);
            return merged;
          });
          setPendingQueue([]);
          if (res.stats) setCloudStats(res.stats);
          setSyncStatus('synced');
          return;
        }
        const res = await api.getFlashcardProgress();
        if (cancelled) return;
        setProgressMap((prev) => {
          const merged = mergeProgressMaps(prev, res.cards);
          persistLocal(merged, localPending, res.stats || localStats);
          return merged;
        });
        if (res.stats) setCloudStats(res.stats);
        setSyncStatus('synced');
      } catch (err) {
        if (!cancelled) {
          setSyncStatus('local-only');
        }
      } finally {
        clearTimeout(syncTimeout);
        if (!cancelled) setInitialSyncDone(true);
      }
    };
    syncInitial();
    return () => {
      cancelled = true;
      clearTimeout(syncTimeout);
    };
  }, [storageKey, userName, isGuest, isOnline, persistLocal]);

  const todayStr = getHKDateString();

  const scopedCards = useMemo(
    () => filterFlashcardsByScope(deck?.cards || [], fcSettings),
    [deck, fcSettings]
  );

  const scopeAnalytics = useMemo(() => {
    const boxes = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const sectionCounts = { cells: 0, organisms: 0, genetics: 0, health: 0 };
    let dueCount = 0;

    for (let i = 0; i < scopedCards.length; i++) {
      const card = scopedCards[i];
      if (sectionCounts[card.section] !== undefined) sectionCounts[card.section]++;
      const entry = progressMap[card.id];
      const box = Array.isArray(entry) ? (Number(entry[0]) || 0) : 0;
      const nextReview = Array.isArray(entry) ? String(entry[1] || '') : '';
      boxes[box] = (boxes[box] || 0) + 1;
      if (box >= 1 && nextReview && nextReview <= todayStr) {
        dueCount++;
      }
    }
    return { boxes, sectionCounts, dueCount, total: scopedCards.length };
  }, [scopedCards, progressMap, todayStr]);

  const scopeLabel = useMemo(() => {
    const parts = [];
    if (fcSettings.enableCore && fcSettings.selectedChapters.length > 0) {
      parts.push(
        fcSettings.selectedChapters.length === ALL_CHAPTERS.length
          ? '全核心'
          : fcSettings.selectedChapters.slice(0, 3).map((c) => `Ch.${c}`).join(', ') +
            (fcSettings.selectedChapters.length > 3 ? ` 等${fcSettings.selectedChapters.length}課` : '')
      );
    }
    if (fcSettings.enableElective && fcSettings.selectedElectives.length > 0) {
      parts.push(fcSettings.selectedElectives.join(', '));
    }
    return parts.join(' + ') || '自訂範圍';
  }, [fcSettings]);

  const isCoreValid = !fcSettings.enableCore || fcSettings.selectedChapters.length >= 1;
  const isElectiveValid = !fcSettings.enableElective || fcSettings.selectedElectives.length >= 1;
  const isAnyMode = fcSettings.enableCore || fcSettings.enableElective;
  const canStartRound = Boolean(deck) && isAnyMode && isCoreValid && isElectiveValid && scopedCards.length > 0;

  const startRoundWithCards = useCallback((cardsList) => {
    if (!cardsList || !cardsList.length) {
      toast('找不到符合條件的閃卡，請調整範圍。', 'warning', 3000);
      return;
    }
    const dirs = cardsList.map((_, idx) => {
      if (flipDirection === 'def-to-term') return 'def-to-term';
      if (flipDirection === 'mixed') return idx % 2 === 0 ? 'term-to-def' : 'def-to-term';
      return 'term-to-def';
    });
    setRoundCards(cardsList);
    setRoundDirections(dirs);
    setCardIndex(0);
    setIsFlipped(false);
    setRoundRatings([]);
    setRoundReward(null);
    setRoundDurationMs(0);
    setRoundStartMs(Date.now());
    setPhase('playing');

    const pickedSet = new Set(cardsList.map((c) => c.id));
    const nextRecent = [
      ...recentIdsRef.current.filter((id) => !pickedSet.has(id)),
      ...cardsList.map((c) => c.id)
    ].slice(-FC_RECENT_LIMIT);
    recentIdsRef.current = nextRecent;
    saveRecentFlashcardIds(storageKey, nextRecent);

    // Preload first 3 diagrams
    for (let i = 0; i < Math.min(3, cardsList.length); i++) {
      if (cardsList[i].image) preloadImage(cardsList[i].image);
    }
  }, [flipDirection, toast, storageKey]);

  const handleStartRound = useCallback(() => {
    const picked = selectLeitnerRound(scopedCards, progressMap, todayStr, FC_ROUND_SIZE, recentIdsRef.current);
    startRoundWithCards(picked);
  }, [scopedCards, progressMap, todayStr, startRoundWithCards]);

  // Auto-start round immediately when scope was already chosen on the homepage
  useEffect(() => {
    if (!autoStart || autoStartedRef.current || loadingDeck || !deck || !initialSyncDone) return;
    autoStartedRef.current = true;
    const picked = selectLeitnerRound(scopedCards, progressMap, todayStr, FC_ROUND_SIZE, recentIdsRef.current);
    if (picked.length > 0) {
      startRoundWithCards(picked);
    } else {
      toast('找不到符合條件的閃卡，請調整範圍。', 'warning', 3000);
    }
  }, [autoStart, loadingDeck, deck, initialSyncDone, scopedCards, progressMap, todayStr, startRoundWithCards, toast]);

  // Preload upcoming diagram images as student advances
  useEffect(() => {
    if (phase !== 'playing') return;
    const end = Math.min(roundCards.length, cardIndex + 1 + CONFIG.PRELOAD_AHEAD);
    for (let i = cardIndex; i < end; i++) {
      if (roundCards[i]?.image) preloadImage(roundCards[i].image);
    }
  }, [phase, cardIndex, roundCards]);

  const flushToBackend = useCallback(async (reviewsToSync, completeRound, durationMs) => {
    if (isGuest || !userName || userName === '訪客 (未登入)' || !isOnline || !reviewsToSync.length) {
      return null;
    }
    setSyncStatus('syncing');
    try {
      const res = await api.syncFlashcardReviews({
        reviews: reviewsToSync.slice(0, 50),
        completeRound,
        scope: scopeLabel,
        durationMs
      });
      setProgressMap((prev) => {
        const merged = { ...prev, ...(res.cards || {}) };
        persistLocal(merged, [], res.stats || cloudStats);
        return merged;
      });
      setPendingQueue([]);
      if (res.stats) setCloudStats(res.stats);
      setSyncStatus('synced');
      if (res.reward && (res.reward.coins > 0 || res.reward.xp > 0)) {
        onWalletChange?.();
      }
      return res;
    } catch (_) {
      setSyncStatus('local-only');
      return null;
    }
  }, [isGuest, userName, isOnline, scopeLabel, cloudStats, persistLocal, onWalletChange]);

  const handleRateCard = useCallback((rating) => {
    if (phase !== 'playing' || !isFlipped) return;
    const card = roundCards[cardIndex];
    if (!card) return;

    if (soundEnabled) {
      playQuizSound(rating === 'forgot' ? 'wrong' : 'correct');
    }

    const prevEntry = progressMap[card.id];
    const prevBox = Array.isArray(prevEntry) ? (Number(prevEntry[0]) || 0) : 0;
    const { nextBox, days } = previewLeitnerOutcome(prevEntry, rating);
    const updatedEntry = applyLeitnerLocal(prevEntry, rating, todayStr);

    const nextMap = { ...progressMap, [card.id]: updatedEntry };
    const nextPending = [...pendingRef.current, { cardId: card.id, rating }];
    const nextStats = {
      totalReviewed: (cloudStats.totalReviewed || 0) + 1,
      masteredCount: Object.values(nextMap).filter((e) => Array.isArray(e) && Number(e[0]) >= 4).length,
      sessionCount: cloudStats.sessionCount || 0
    };

    setProgressMap(nextMap);
    setPendingQueue(nextPending);
    setCloudStats(nextStats);
    persistLocal(nextMap, nextPending, nextStats);

    const nextRatings = [...roundRatings, { card, rating, prevBox, nextBox, days }];
    setRoundRatings(nextRatings);

    if (cardIndex < roundCards.length - 1) {
      setIsFlipped(false);
      setTimeout(() => setCardIndex((i) => i + 1), 140);
    } else {
      const durationMs = Math.max(1000, Date.now() - roundStartMs);
      setRoundDurationMs(durationMs);
      setPhase('summary');
      const finalStats = { ...nextStats, sessionCount: (nextStats.sessionCount || 0) + 1 };
      setCloudStats(finalStats);
      persistLocal(nextMap, nextPending, finalStats);

      void flushToBackend(nextPending, true, durationMs).then((res) => {
        if (res?.reward) setRoundReward(res.reward);
      });
    }
  }, [
    phase, isFlipped, roundCards, cardIndex, soundEnabled, progressMap,
    todayStr, cloudStats, persistLocal, roundRatings, roundStartMs, flushToBackend
  ]);

  const handleQuitRound = useCallback(() => {
    if (pendingRef.current.length > 0 && !isGuest && isOnline) {
      void flushToBackend(pendingRef.current, false, Date.now() - roundStartMs);
    }
    setIsFlipped(false);
    if (autoStart) {
      onBack?.();
    } else {
      setPhase('setup');
    }
  }, [isGuest, isOnline, flushToBackend, roundStartMs, autoStart, onBack]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try { localStorage.setItem('bio_sound_fx', next ? 'true' : 'false'); } catch (_) {}
      return next;
    });
  }, []);

  // Keyboard shortcuts during play
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKeyDown = (e) => {
      if (lightboxImage) {
        if (e.key === 'Escape') setLightboxImage(null);
        return;
      }
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (isFlipped && e.key === '1') {
        e.preventDefault();
        handleRateCard('forgot');
      } else if (isFlipped && e.key === '2') {
        e.preventDefault();
        handleRateCard('fuzzy');
      } else if (isFlipped && e.key === '3') {
        e.preventDefault();
        handleRateCard('known');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, lightboxImage, isFlipped, handleRateCard]);

  const syncBadge = useMemo(() => {
    if (syncStatus === 'guest') {
      return { text: '訪客本機模式（不作雲端同步）', cls: 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-slate-700', icon: 'fa-user-secret' };
    }
    if (syncStatus === 'syncing') {
      return { text: '正在同步進度...', cls: 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800', icon: 'fa-spinner fa-spin' };
    }
    if (syncStatus === 'synced') {
      return { text: '雲端已同步 (Leitner)', cls: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800', icon: 'fa-cloud-check' };
    }
    return { text: '本機記憶模式（後端更新後自動同步）', cls: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800', icon: 'fa-hard-drive' };
  }, [syncStatus]);

  /* ---------------- RENDER: SETUP PHASE ---------------- */
  if (phase === 'setup') {
    if (autoStart && !autoStartedRef.current && !deckError) {
      return (
        <div className="w-full max-w-md pt-6">
          <div className="glass-panel rounded-3xl p-8 shadow-xl border border-white/70 dark:border-slate-700/60 text-center space-y-3">
            <i className="fas fa-spinner fa-spin text-2xl text-sky-500"></i>
            <p className="text-sm font-bold text-gray-800 dark:text-gray-100">
              正在載入閃卡並準備 20 張溫習卡片...
            </p>
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-1.5 rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-300 text-xs font-bold"
            >
              返回主頁
            </button>
          </div>
        </div>
      );
    }
    const roundPreviewCount = Math.min(FC_ROUND_SIZE, scopedCards.length);
    return (
      <div className="w-full max-w-4xl space-y-4 pb-8 pt-2">
        <div className="glass-panel rounded-3xl p-4 sm:p-6 shadow-xl border border-white/70 dark:border-slate-700/60 space-y-5">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onBack}
                className="min-h-10 px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-200 text-xs sm:text-sm font-bold transition flex items-center gap-1.5"
              >
                <i className="fas fa-arrow-left"></i>
                <span>返回</span>
              </button>
              <div>
                <h1 className="text-lg sm:text-xl font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
                  <i className="fas fa-layer-group text-sky-500"></i>
                  <span>Flash card 關鍵字溫習</span>
                </h1>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  四色分類對應 DSE 生物四大學習範疇 · 每輪 20 張 · Leitner 間隔重複記憶法
                </p>
              </div>
            </div>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${syncBadge.cls}`}>
              <i className={`fas ${syncBadge.icon}`}></i>
              <span>{syncBadge.text}</span>
            </span>
          </div>

          {loadingDeck && (
            <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">
              <i className="fas fa-spinner fa-spin mr-2 text-sky-500"></i>正在載入生物閃卡題庫...
            </div>
          )}

          {deckError && (
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-3 text-sm text-rose-700 dark:text-rose-200">
              <span><i className="fas fa-triangle-exclamation mr-2"></i>{deckError}</span>
              <button type="button" onClick={loadDeck} className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold text-xs">
                重試
              </button>
            </div>
          )}

          {deck && (
            <>
              {/* 4 DSE Biology Section Color Legend */}
              <div>
                <div className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                  DSE 生物四大範疇閃卡色卡
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {FC_SECTION_ORDER.map((secId) => {
                    const sec = FC_SECTION_THEMES[secId];
                    const count = scopeAnalytics.sectionCounts[secId] || 0;
                    return (
                      <div key={secId} className={`rounded-2xl p-3 border ${sec.pillBg} transition-all`}>
                        <div className="flex items-center justify-between gap-1.5 mb-1">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
                            <span className={`w-2.5 h-2.5 rounded-full ${sec.dotClass}`}></span>
                            {sec.num}. {sec.zh}
                          </span>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/60">
                            {count}張
                          </span>
                        </div>
                        <p className="text-[11px] opacity-85 leading-snug">{sec.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Leitner 5-Box Overview */}
              <div className="rounded-2xl p-3.5 bg-gray-50/90 dark:bg-slate-800/70 border border-gray-200/80 dark:border-slate-700">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <div className="text-xs font-bold text-gray-700 dark:text-gray-200 flex items-center gap-1.5">
                    <i className="fas fa-boxes-stacked text-amber-500"></i>
                    <span>Leitner 記憶箱進度（目前範圍共 {scopeAnalytics.total} 張）</span>
                  </div>
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                    scopeAnalytics.dueCount > 0
                      ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200'
                      : 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                  }`}>
                    {scopeAnalytics.dueCount > 0 ? `今日到期複習：${scopeAnalytics.dueCount} 張` : '今日到期卡片已清零 ✨'}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                  {[
                    { box: 0, label: '新卡', sub: '未溫習', cls: 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-700 text-gray-700 dark:text-gray-200' },
                    { box: 1, label: 'Box 1', sub: '1天後', cls: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300' },
                    { box: 2, label: 'Box 2', sub: '2天後', cls: 'bg-orange-50 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300' },
                    { box: 3, label: 'Box 3', sub: '4天後', cls: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300' },
                    { box: 4, label: 'Box 4', sub: '7天後', cls: 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300' },
                    { box: 5, label: 'Box 5', sub: '14天後', cls: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300' }
                  ].map((item) => (
                    <div key={item.box} className={`rounded-xl py-2 px-1.5 border ${item.cls}`}>
                      <div className="text-[11px] font-bold">{item.label}</div>
                      <div className="text-base font-extrabold leading-tight my-0.5">{scopeAnalytics.boxes[item.box] || 0}</div>
                      <div className="text-[10px] opacity-75">{item.sub}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Same Scope Selector as MCQ */}
              <div>
                <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200 mb-2">
                  選擇溫習範圍（與 MCQ 練習相同）
                </h2>
                <QuestionScopeSelector settings={fcSettings} setSettings={setFcSettings} />
              </div>

              {/* Flip Direction Selector */}
              <div className="rounded-2xl p-3.5 bg-gray-50/90 dark:bg-slate-800/70 border border-gray-200/80 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <div className="text-xs font-bold text-gray-700 dark:text-gray-200">
                    <i className="fas fa-repeat mr-1.5 text-indigo-500"></i>雙向回憶模式（隨時可切換）
                  </div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400">
                    交替訓練「看術語想定義」及「看解釋想術語」
                  </div>
                </div>
                <div className="inline-flex p-1 rounded-xl bg-gray-200/80 dark:bg-slate-900 border border-gray-300/60 dark:border-slate-700 self-start sm:self-auto">
                  {[
                    { id: 'term-to-def', label: '術語 → 解釋' },
                    { id: 'def-to-term', label: '解釋 → 術語' },
                    { id: 'mixed', label: '雙向混合' }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateDirection(opt.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        flipDirection === opt.id
                          ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-200 shadow-sm'
                          : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Start Button */}
              <button
                type="button"
                disabled={!canStartRound}
                onClick={handleStartRound}
                className={`w-full min-h-12 py-3.5 px-6 rounded-2xl font-extrabold text-sm sm:text-base shadow-lg transition-all flex items-center justify-center gap-2 ${
                  canStartRound
                    ? 'bg-gradient-to-r from-sky-600 via-emerald-600 to-violet-600 hover:brightness-105 text-white hover:scale-[1.01] active:scale-[0.98]'
                    : 'bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                }`}
              >
                <i className="fas fa-play"></i>
                <span>
                  {!isAnyMode
                    ? '請至少勾選核心課題或選修單元'
                    : !isCoreValid
                      ? '核心課題需選擇至少 1 課'
                      : !isElectiveValid
                        ? '選修單元需選擇至少 1 個'
                        : `開始 Flash card 溫習（本輪 ${roundPreviewCount} 張）`}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  /* ---------------- RENDER: SUMMARY PHASE ---------------- */
  if (phase === 'summary') {
    const forgotItems = roundRatings.filter((r) => r.rating === 'forgot');
    const fuzzyItems = roundRatings.filter((r) => r.rating === 'fuzzy');
    const knownItems = roundRatings.filter((r) => r.rating === 'known');
    const weakItems = [...forgotItems, ...fuzzyItems];

    return (
      <div className="w-full max-w-3xl space-y-4 pb-8 pt-2">
        <div className="glass-panel rounded-3xl p-5 sm:p-7 shadow-xl border border-white/70 dark:border-slate-700/60 space-y-5">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-emerald-400 to-sky-500 text-white flex items-center justify-center text-3xl shadow-md">
              <i className="fas fa-award"></i>
            </div>
            <h2 className="text-2xl font-extrabold text-gray-900 dark:text-white">
              本輪 Flash card 溫習完成！
            </h2>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
              範圍：{scopeLabel} · 共 {roundRatings.length} 張 · 用時 {formatTime(roundDurationMs)}
            </p>
          </div>

          {roundReward && (roundReward.coins > 0 || roundReward.xp > 0) && (
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-amber-950/50 dark:to-yellow-950/40 border border-amber-200 dark:border-amber-700 text-center text-sm font-bold text-amber-800 dark:text-amber-200">
              🎉 完成閃卡溫習獎勵：🪙 +{roundReward.coins} 金幣 · ✨ +{roundReward.xp} 經驗值
              <span className="block text-[11px] font-medium opacity-80 mt-0.5">
                今日已領取閃卡獎勵 {roundReward.dailyRounds}/5 輪
              </span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
              <div className="text-xs font-bold text-rose-600 dark:text-rose-300">😵 完全不記得</div>
              <div className="text-2xl font-extrabold text-rose-700 dark:text-rose-200 mt-1">{forgotItems.length}</div>
              <div className="text-[11px] text-rose-500 dark:text-rose-400">Box 1 · 1天後複習</div>
            </div>
            <div className="rounded-2xl p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
              <div className="text-xs font-bold text-amber-600 dark:text-amber-300">🤔 有點印象</div>
              <div className="text-2xl font-extrabold text-amber-700 dark:text-amber-200 mt-1">{fuzzyItems.length}</div>
              <div className="text-[11px] text-amber-600 dark:text-amber-400">維持／鞏固記憶箱</div>
            </div>
            <div className="rounded-2xl p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
              <div className="text-xs font-bold text-emerald-600 dark:text-emerald-300">😎 記得很熟悉</div>
              <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-200 mt-1">{knownItems.length}</div>
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400">晉升下一級記憶箱</div>
            </div>
          </div>

          {weakItems.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-gray-600 dark:text-gray-300">
                本輪需加強卡片（{weakItems.length} 張）
              </div>
              <div className="max-h-64 overflow-y-auto pr-1 space-y-2 custom-scrollbar">
                {weakItems.map(({ card, rating, nextBox }) => {
                  const sec = FC_SECTION_THEMES[card.section] || FC_SECTION_THEMES.cells;
                  return (
                    <div key={card.id} className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${sec.dotClass}`}></span>
                          <span className="font-bold text-sm text-gray-800 dark:text-gray-100 truncate">
                            {card.term}
                            {card.termEn ? <span className="ml-1.5 text-xs font-normal text-gray-500">({card.termEn})</span> : null}
                          </span>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          rating === 'forgot'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-200'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-200'
                        }`}>
                          {rating === 'forgot' ? '完全不記得' : '有點印象'} → Box {nextBox}
                        </span>
                      </div>
                      <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed whitespace-pre-line">
                        {card.definition}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {weakItems.length > 0 && (
              <button
                type="button"
                onClick={() => startRoundWithCards(weakItems.map((x) => x.card))}
                className="sm:col-span-2 min-h-11 py-2.5 px-4 rounded-2xl bg-gradient-to-r from-rose-500 to-amber-500 text-white font-bold text-sm shadow-md hover:brightness-105 transition flex items-center justify-center gap-2"
              >
                <i className="fas fa-bullseye"></i>
                <span>立即重溫未熟悉卡片（{weakItems.length} 張）</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleStartRound}
              className="min-h-11 py-2.5 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm transition flex items-center justify-center gap-2"
            >
              <i className="fas fa-rotate"></i>
              <span>再來一輪（{Math.min(FC_ROUND_SIZE, scopedCards.length)} 張）</span>
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="min-h-11 py-2.5 px-4 rounded-2xl bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-200 font-bold text-sm transition flex items-center justify-center gap-2"
            >
              <i className="fas fa-sliders"></i>
              <span>更改範圍</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              className="sm:col-span-2 min-h-11 py-2.5 px-4 rounded-2xl border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-800 font-bold text-sm transition flex items-center justify-center gap-2"
            >
              <i className="fas fa-home"></i>
              <span>返回主頁</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------- RENDER: PLAYING PHASE ---------------- */
  const currentCard = roundCards[cardIndex];
  if (!currentCard) return null;

  const sec = FC_SECTION_THEMES[currentCard.section] || FC_SECTION_THEMES.cells;
  const activeDir = roundDirections[cardIndex] || 'term-to-def';
  const isTermToDef = activeDir === 'term-to-def';
  const prevEntry = progressMap[currentCard.id];
  const currentBox = Array.isArray(prevEntry) ? (Number(prevEntry[0]) || 0) : 0;

  const forgotOutcome = previewLeitnerOutcome(prevEntry, 'forgot');
  const fuzzyOutcome = previewLeitnerOutcome(prevEntry, 'fuzzy');
  const knownOutcome = previewLeitnerOutcome(prevEntry, 'known');

  return (
    <div className="w-full max-w-2xl space-y-3.5 pb-6 pt-1">
      {/* Top Focus Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pr-12">
        <button
          type="button"
          onClick={handleQuitRound}
          className="min-h-9 px-3 py-1.5 rounded-xl bg-white/95 dark:bg-slate-800 border border-gray-200 dark:border-slate-600 text-gray-800 dark:text-gray-100 text-xs font-bold shadow-sm hover:bg-gray-100 dark:hover:bg-slate-700 transition flex items-center gap-1.5"
        >
          <i className="fas fa-arrow-left"></i>
          <span>退出</span>
        </button>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex p-0.5 rounded-xl bg-white/95 dark:bg-slate-800 border border-gray-200 dark:border-slate-600 shadow-sm">
            {[
              { id: 'term-to-def', label: '術語→釋' },
              { id: 'def-to-term', label: '釋→術語' },
              { id: 'mixed', label: '混合' }
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateDirection(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  flipDirection === opt.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleSound}
            title={soundEnabled ? '關閉音效' : '開啟音效'}
            aria-label={soundEnabled ? '關閉音效' : '開啟音效'}
            className="w-9 h-9 rounded-xl bg-white/95 dark:bg-slate-800 border border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-slate-700 flex items-center justify-center shadow-sm transition"
          >
            <i className={`fas ${soundEnabled ? 'fa-volume-high' : 'fa-volume-xmark'} text-xs`}></i>
          </button>
        </div>
      </div>

      {/* 4-Color Section Progress Segments */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-bold text-gray-600 dark:text-gray-300 px-0.5">
          <span>第 {cardIndex + 1} / {roundCards.length} 張</span>
          <span className={`px-2 py-0.5 rounded-full text-[11px] border ${sec.badgeClass}`}>
            {FC_BOX_LABELS[currentBox]}
          </span>
        </div>
        <div className="flex gap-1 h-2">
          {roundCards.map((c, idx) => {
            const cTheme = FC_SECTION_THEMES[c.section] || FC_SECTION_THEMES.cells;
            const done = idx < cardIndex;
            const current = idx === cardIndex;
            return (
              <div
                key={c.id}
                className={`flex-1 rounded-full transition-all ${
                  done
                    ? cTheme.progressBar
                    : current
                      ? `${cTheme.progressBar} ring-2 ring-offset-1 ring-gray-400 dark:ring-slate-500 opacity-95`
                      : 'bg-gray-200 dark:bg-slate-700 opacity-60'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* 3D Flippable Card */}
      <div className="fc-scene">
        <div
          role="button"
          tabIndex={0}
          aria-label={isFlipped ? '閃卡背面：點擊翻回正面' : '閃卡正面：點擊翻轉查看解釋'}
          onClick={() => setIsFlipped((f) => !f)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setIsFlipped((f) => !f);
            }
          }}
          className={`fc-card-3d cursor-pointer select-none ${
            currentCard.image ? 'min-h-[430px] sm:min-h-[450px]' : 'min-h-[340px] sm:min-h-[370px]'
          } ${isFlipped ? 'is-flipped' : ''}`}
        >
          {/* FRONT FACE */}
          <div className={`fc-face rounded-3xl shadow-xl border-2 ${sec.cardBorder} ${sec.cardBg} overflow-hidden flex flex-col`}>
            <div className={`px-4 py-3 ${sec.headerBg} flex items-center justify-between gap-2`}>
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-extrabold px-2 py-0.5 rounded-md bg-white/20 backdrop-blur-sm shrink-0">
                  {sec.num}. {sec.zh}
                </span>
                <span className="text-xs font-bold truncate opacity-95">
                  {currentCard.chapterKey} {currentCard.chapterTitle}
                </span>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-black/20 shrink-0">
                {FC_KIND_LABELS[currentCard.kind] || '關鍵詞'}
              </span>
            </div>

            <div className="flex-1 p-5 sm:p-8 flex flex-col items-center justify-center text-center gap-3 overflow-y-auto">
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/60 text-gray-500 dark:text-gray-300 border border-gray-200/70 dark:border-slate-700">
                {isTermToDef ? '題面：術語／問題（點擊翻看解釋）' : '題面：解釋／定義（點擊翻看術語）'}
              </span>

              {isTermToDef ? (
                <div className="space-y-2 max-w-lg">
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white leading-snug break-words">
                    {currentCard.term}
                  </h2>
                  {currentCard.termEn && (
                    <p className="text-sm sm:text-base font-semibold text-gray-500 dark:text-gray-300">
                      {currentCard.termEn}
                    </p>
                  )}
                  {currentCard.image && (
                    <p className="text-xs font-semibold text-sky-600 dark:text-sky-300 pt-1">
                      <i className="fas fa-image mr-1"></i>背面附有生物結構圖解
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-base sm:text-lg font-semibold text-gray-800 dark:text-gray-100 leading-relaxed max-w-lg whitespace-pre-line">
                  {currentCard.definition}
                </p>
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-gray-200/60 dark:border-slate-700/60 bg-white/60 dark:bg-slate-900/40 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
              <span><i className="fas fa-hand-pointer mr-1.5"></i>點擊卡片或按空白鍵翻面</span>
              <span>正面</span>
            </div>
          </div>

          {/* BACK FACE */}
          <div className={`fc-face fc-face-back rounded-3xl shadow-xl border-2 ${sec.cardBorder} bg-white dark:bg-slate-800 overflow-hidden flex flex-col`}>
            <div className={`px-4 py-3 ${sec.headerBg} flex items-center justify-between gap-2`}>
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-extrabold px-2 py-0.5 rounded-md bg-white/20 backdrop-blur-sm shrink-0">
                  答案與解釋
                </span>
                <span className="text-xs font-bold truncate opacity-95">
                  {currentCard.chapterKey} {currentCard.chapterTitle}
                </span>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-black/20 shrink-0">
                {sec.zh}
              </span>
            </div>

            <div className="flex-1 p-4 sm:p-6 flex flex-col justify-center gap-3 overflow-y-auto custom-scrollbar">
              {isTermToDef ? (
                <>
                  <div className="flex flex-wrap items-baseline gap-2 border-b border-gray-100 dark:border-slate-700 pb-2">
                    <h3 className="text-base sm:text-lg font-extrabold text-gray-900 dark:text-white">
                      {currentCard.term}
                    </h3>
                    {currentCard.termEn && (
                      <span className="text-xs sm:text-sm font-semibold text-gray-500 dark:text-gray-400">
                        {currentCard.termEn}
                      </span>
                    )}
                  </div>
                  <p className="text-sm sm:text-base text-gray-700 dark:text-gray-200 leading-relaxed whitespace-pre-line">
                    {currentCard.definition}
                  </p>
                </>
              ) : (
                <div className="text-center space-y-2 py-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                    對應生物術語／答案
                  </span>
                  <h3 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white leading-snug">
                    {currentCard.term}
                  </h3>
                  {currentCard.termEn && (
                    <p className="text-sm sm:text-base font-semibold text-gray-500 dark:text-gray-300">
                      {currentCard.termEn}
                    </p>
                  )}
                </div>
              )}

              {currentCard.image && (
                <div
                  className="mt-1 rounded-2xl bg-white p-2 border border-gray-200 dark:border-slate-600 shadow-sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxImage({ src: currentCard.image, caption: currentCard.imageCaption || currentCard.term });
                  }}
                >
                  <div className="relative flex justify-center">
                    <LoadingImage
                      src={currentCard.image}
                      alt={currentCard.imageCaption || currentCard.term}
                      className="max-h-48 sm:max-h-56 w-auto object-contain rounded-lg cursor-zoom-in"
                    />
                    <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md bg-black/60 text-white text-[10px] font-bold pointer-events-none">
                      <i className="fas fa-magnifying-glass-plus mr-1"></i>放大
                    </span>
                  </div>
                  {currentCard.imageCaption && (
                    <p className="text-[11px] text-gray-600 text-center mt-1.5 leading-snug">
                      {currentCard.imageCaption}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-gray-200/70 dark:border-slate-700 bg-gray-50 dark:bg-slate-900/60 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
              <span>請在下方評估記憶程度 (Leitner)</span>
              <span>背面</span>
            </div>
          </div>
        </div>
      </div>

      {/* Action / Leitner Rating Controls */}
      {!isFlipped ? (
        <button
          type="button"
          onClick={() => setIsFlipped(true)}
          className={`w-full min-h-12 py-3 px-5 rounded-2xl font-extrabold text-sm sm:text-base shadow-lg transition hover:brightness-105 active:scale-[0.98] flex items-center justify-center gap-2 ${sec.headerBg}`}
        >
          <i className="fas fa-rotate"></i>
          <span>翻轉卡片查看答案 (Space)</span>
        </button>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => handleRateCard('forgot')}
              className="py-3 px-2 rounded-2xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/70 border-2 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-200 transition active:scale-[0.97] flex flex-col items-center justify-center gap-0.5 shadow-sm"
            >
              <span className="text-sm sm:text-base font-extrabold">😵 完全不記得</span>
              <span className="text-[10px] sm:text-[11px] font-semibold opacity-85">
                Box {forgotOutcome.nextBox} · {forgotOutcome.days}天後 [1]
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleRateCard('fuzzy')}
              className="py-3 px-2 rounded-2xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/70 border-2 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 transition active:scale-[0.97] flex flex-col items-center justify-center gap-0.5 shadow-sm"
            >
              <span className="text-sm sm:text-base font-extrabold">🤔 有點印象</span>
              <span className="text-[10px] sm:text-[11px] font-semibold opacity-85">
                Box {fuzzyOutcome.nextBox} · {fuzzyOutcome.days}天後 [2]
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleRateCard('known')}
              className="py-3 px-2 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 border-2 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-200 transition active:scale-[0.97] flex flex-col items-center justify-center gap-0.5 shadow-sm"
            >
              <span className="text-sm sm:text-base font-extrabold">😎 記得很熟悉</span>
              <span className="text-[10px] sm:text-[11px] font-semibold opacity-85">
                Box {knownOutcome.nextBox} · {knownOutcome.days}天後 [3]
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Diagram Zoom Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[10000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full p-4 shadow-2xl space-y-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-bold text-gray-800 dark:text-gray-100">
                {lightboxImage.caption}
              </span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="w-8 h-8 rounded-full bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-300 flex items-center justify-center hover:bg-gray-200 dark:hover:bg-slate-700"
                aria-label="關閉圖片"
              >
                <i className="fas fa-xmark"></i>
              </button>
            </div>
            <div className="bg-white rounded-xl p-2 flex justify-center max-h-[75vh] overflow-auto">
              <img src={lightboxImage.src} alt={lightboxImage.caption} className="max-h-[70vh] w-auto object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FlashCard({
  data, onSubmit, currentIndex, totalCount, startTime,
  mySkipCards = 0, onUseSkipCard, isSkipping = false,
  isWrongBookMode = false, wrongBookStreak = 0, onExitWrongBook,
  isSpeedrun = false, speedrunRemainingMs = 0,
  speedrunTargetCorrect = 0, speedrunCurrentCorrect = 0,
  activeAssignmentTitle = '',
  comboCount = 0, showComboEffect = null,
  results = []
}) {
  const toast = useToast();
  const [showAnswer, setShowAnswer] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [isAnswerCorrect, setIsAnswerCorrect] = useState(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const [imgRefreshKey, setImgRefreshKey] = useState(0);
  const [isRefreshSpinning, setIsRefreshSpinning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try { return localStorage.getItem('bio_sound_fx') !== 'false'; } catch (_) { return true; }
  });
  const toggleSound = useCallback(() => {
    setSoundEnabled(prev => {
      const next = !prev;
      try { localStorage.setItem('bio_sound_fx', next ? 'true' : 'false'); } catch (_) {}
      return next;
    });
  }, []);

  const shuffledData = useMemo(() => {
    if (!data) return [];
    const opts = resolveOptions(data);
    if (opts.length === 0) return [];
    return shuffleArray(opts.map((opt, i) => ({ text: opt, origIdx: i, img: data[`opt_${i}_img`] })));
  }, [data, currentIndex]);

  useEffect(() => {
    setShowAnswer(false);
    setSelectedIdx(null);
    setIsAnswerCorrect(null);
    setImgRefreshKey(0);
  }, [currentIndex, data]);

  const handleOptionClick = useCallback((idx, item) => {
    if (showAnswer || isSkipping) return;
    setSelectedIdx(idx);
    setShowAnswer(true);
    const isCorrect = item.origIdx === resolveCorrectIndex(data.correctIndex);
    setIsAnswerCorrect(isCorrect);
    if (soundEnabled) {
      playQuizSound(isCorrect ? (comboCount >= 2 ? 'combo' : 'correct') : 'wrong');
    }
    onSubmit(isCorrect, item.text, item.origIdx);
  }, [showAnswer, isSkipping, data, onSubmit, soundEnabled, comboCount]);

  useEffect(() => {
    const onKey = (e) => {
      if (showAnswer || !shuffledData.length) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      const letterIdx = ['a','b','c','d','e','f'].indexOf(e.key.toLowerCase());
      const numIdx = ['1','2','3','4','5','6'].indexOf(e.key);
      const idx = letterIdx >= 0 ? letterIdx : numIdx;
      if (idx >= 0 && idx < shuffledData.length) {
        e.preventDefault();
        handleOptionClick(idx, shuffledData[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showAnswer, shuffledData, handleOptionClick]);

  const handleRefreshImages = useCallback(() => {
    const urls = collectImageUrls(data);
    if (urls.length === 0) {
      toast("本題沒有圖片可以刷新", "info", 2000);
      return;
    }
    for (let i = 0; i < urls.length; i++) evictImageCache(urls[i]);
    setImgRefreshKey(k => k + 1);
    setIsRefreshSpinning(true);
    setTimeout(() => setIsRefreshSpinning(false), 600);
    toast(`已重新載入 ${urls.length} 張圖片`, "success", 2000);
  }, [data, toast]);

  if (!data) return <div className="text-center p-10 text-gray-700 dark:text-gray-200">載入題目中...</div>;

    // 🆕 題目資料殘缺（缺 correctIndex 或選項太少）→ 顯示明確錯誤，並提示用戶
    const questionBroken = !isQuestionComplete(data);
    if (shuffledData.length === 0 || questionBroken) return (
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-xl w-full text-center">
          <i className="fas fa-exclamation-triangle text-yellow-500 text-3xl mb-3"></i>
          <p className="text-gray-700 dark:text-gray-200 font-bold">此題資料異常，無法載入</p>
          <p className="text-gray-400 dark:text-gray-500 text-sm mt-1 mb-4">
            {questionBroken
              ? '題目缺少正確答案欄位（可能是雲端同步殘缺）。'
              : '無法解析選項。'}
            <br />
            建議從錯題簿中移除此題並重新練習收集。
          </p>
          <button
            onClick={() => onSubmit(null, '(題目資料異常，自動跳過)', null)}
            className="bg-indigo-500 hover:bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm">
            <i className="fas fa-forward mr-1"></i>跳過此題
          </button>
        </div>
    );

              const hasOptionImages = shuffledData.some(item => item.img);
              const questionText    = data.title || data.question || "";
              const categoryText    = data.category || "生物練習";
              const hasAnyImage     = collectImageUrls(data).length > 0;

    return (
    <div className={`practice-card bg-white dark:bg-gray-800 p-3 sm:p-5 md:landscape:p-4 rounded-2xl shadow-xl w-full relative overflow-hidden transition-colors border-2 ${
      comboCount >= 5
        ? 'combo-border-rainbow'
        : comboCount >= 3 && showComboEffect
          ? 'combo-border-correct'
          : 'border-transparent'
    }`}>
      
      <QuestionProgressBar current={currentIndex + 1} total={totalCount} results={results} />

      {isWrongBookMode && (
        <div className="mb-3 p-2 bg-gradient-to-r from-red-50 to-pink-50 dark:from-red-900/30 dark:to-pink-900/30 border border-red-200 dark:border-red-800 rounded-lg flex items-center justify-between text-xs">
          <span className="text-red-700 dark:text-red-300 font-bold flex items-center gap-1">
            <i className="fas fa-book-bookmark"></i> 錯題簿複習模式
          </span>
          <div className="flex items-center gap-2">
            <span className="text-red-600 dark:text-red-400">
              本題進度: {wrongBookStreak}/{CONFIG.WRONG_BOOK_MASTERY_THRESHOLD}
              <span className="ml-1">{'⭐'.repeat(wrongBookStreak)}{'☆'.repeat(Math.max(0, CONFIG.WRONG_BOOK_MASTERY_THRESHOLD - wrongBookStreak))}</span>
            </span>
            <button
              onClick={onExitWrongBook}
              className="flex items-center gap-1 bg-white dark:bg-gray-700 hover:bg-red-50 dark:hover:bg-red-900/40 text-red-500 dark:text-red-400 border border-red-200 dark:border-red-700 px-2 py-1 rounded-lg transition-colors font-bold">
              <i className="fas fa-door-open text-[10px]"></i>
              <span>退出</span>
            </button>
          </div>
        </div>
      )}

      {/* 🆕 限時任務橫幅（倒數計時 + 目標進度） */}
      {isSpeedrun && (() => {
        const totalSec = Math.ceil(speedrunRemainingMs / 1000);
        const mm = Math.floor(totalSec / 60);
        const ss = totalSec % 60;
        const isUrgent = totalSec <= 30;
        const progress = speedrunTargetCorrect > 0
          ? Math.min(100, Math.round(speedrunCurrentCorrect / speedrunTargetCorrect * 100))
          : 0;
        const reached = speedrunCurrentCorrect >= speedrunTargetCorrect;

        return (
          <div className={`mb-3 p-3 rounded-xl border-2 ${
            reached
              ? 'bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/30 dark:to-emerald-900/30 border-green-300 dark:border-green-700'
              : isUrgent
                ? 'bg-gradient-to-r from-red-50 to-orange-50 dark:from-red-900/30 dark:to-orange-900/30 border-red-300 dark:border-red-700 animate-pulse'
                : 'bg-gradient-to-r from-rose-50 to-pink-50 dark:from-rose-900/20 dark:to-pink-900/20 border-rose-300 dark:border-rose-700'
          }`}>
            <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
              <span className="font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5 text-sm">
                <i className="fas fa-stopwatch"></i>
                限時任務
                {activeAssignmentTitle && (
                  <span className="text-xs font-normal text-gray-600 dark:text-gray-400">
                    · {activeAssignmentTitle}
                  </span>
                )}
              </span>
              <div className={`font-mono font-bold text-2xl ${
                isUrgent ? 'text-red-600 dark:text-red-400' : 'text-rose-700 dark:text-rose-300'
              }`}>
                <i className="fas fa-clock mr-1 text-base"></i>
                {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-bold text-gray-700 dark:text-gray-200">
                <i className="fas fa-bullseye mr-1 text-rose-500"></i>
                答對進度：
                <span className={`ml-1 font-mono ${reached ? 'text-green-600 dark:text-green-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {speedrunCurrentCorrect} / {speedrunTargetCorrect}
                </span>
                {reached && <span className="ml-2 text-green-600 dark:text-green-400">✅ 已達標！</span>}
              </span>
              <span className="text-gray-500 dark:text-gray-400 font-mono">{progress}%</span>
            </div>

            <div className="w-full bg-white dark:bg-gray-800 rounded-full h-2 overflow-hidden border border-rose-200 dark:border-rose-800">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  reached
                    ? 'bg-gradient-to-r from-green-400 to-emerald-500'
                    : 'bg-gradient-to-r from-rose-400 to-pink-500'
                }`}
                style={{ width: `${progress}%` }}>
              </div>
            </div>
          </div>
        );
      })()}

      <div className="flex justify-between items-center mb-4 border-b border-gray-100 dark:border-gray-700 pb-3 gap-2">
        <span className="px-2 py-1 bg-blue-50 dark:bg-blue-900/50 text-blue-600 dark:text-blue-300 rounded text-[10px] font-bold uppercase tracking-wider flex-shrink-0">
          {categoryText}
        </span>
        <div className="flex items-center gap-2 flex-shrink-0">
          {hasAnyImage && (
            <button
              onClick={handleRefreshImages}
              title="重新載入本題所有圖片"
              className="flex items-center gap-1 bg-indigo-50 dark:bg-indigo-900/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 px-2.5 py-1 rounded-full text-xs font-medium border border-indigo-200 dark:border-indigo-700 transition-colors">
              <i className={`fas fa-sync-alt ${isRefreshSpinning ? 'spin-once' : ''}`}></i>
              <span className="hidden sm:inline">刷新圖片</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleSound}
            title={soundEnabled ? '關閉答題音效' : '開啟答題音效'}
            aria-label={soundEnabled ? '關閉答題音效' : '開啟答題音效'}
            className="w-7 h-7 rounded-full bg-gray-100 dark:bg-gray-700 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-gray-500 dark:text-gray-300 flex items-center justify-center text-xs transition-colors"
          >
            <i className={`fas ${soundEnabled ? 'fa-volume-high text-indigo-600 dark:text-indigo-300' : 'fa-volume-xmark'}`}></i>
          </button>
          <GameTimer startTime={startTime} />
        </div>
        <span className="text-gray-400 dark:text-gray-500 text-xs font-medium flex-shrink-0">{currentIndex + 1} / {totalCount}</span>
      </div>

      <div className="md:landscape:grid md:landscape:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] md:landscape:gap-5">
        <div className="min-w-0">
          <h3 className="text-base sm:text-lg md:landscape:text-base font-bold text-gray-800 dark:text-gray-100 leading-snug mb-3 whitespace-pre-line break-words">
            {formatText(questionText)}
          </h3>
          {data.question_img && (
            <div className="mb-3 md:landscape:mb-0 flex justify-center bg-gray-50 dark:bg-gray-700 rounded-xl p-2 border border-gray-100 dark:border-gray-600">
              <LoadingImage
                src={data.question_img}
                onClick={() => setIsLightboxOpen(true)}
                className={`w-auto rounded shadow-sm object-contain cursor-zoom-in hover:opacity-80 transition-opacity ${hasOptionImages ? 'max-h-40' : 'max-h-60'} md:landscape:max-h-[32dvh]`}
                alt="Question"
                minHeight="min-h-[120px]"
                refreshKey={imgRefreshKey}
              />
            </div>
          )}
        </div>

        <div className="min-w-0">
          <div className={`practice-option-grid grid gap-3 mb-4 ${hasOptionImages ? 'grid-cols-2' : 'grid-cols-1 md:landscape:grid-cols-2'}`}>
            {shuffledData.map((item, idx) => {
              const isSelected = idx === selectedIdx;
              let cls = "border-gray-100 dark:border-gray-600 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30";
              if (showAnswer) {
                if (isSelected && isAnswerCorrect) {
                  cls = "border-green-500 bg-green-50 dark:bg-green-900/40 ring-2 ring-green-200 dark:ring-green-700";
                } else if (isSelected && !isAnswerCorrect) {
                  cls = "border-red-400 bg-red-50 dark:bg-red-900/40 ring-2 ring-red-200 dark:ring-red-700";
                } else {
                  cls = "border-gray-100 dark:border-gray-700 opacity-40";
                }
              }
              return (
                <button key={`${currentIndex}-${idx}`} disabled={showAnswer || isSkipping}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleOptionClick(idx, item);
                  }}
                  className={`practice-option text-left p-2.5 sm:p-3 rounded-xl border-2 transition-all flex flex-col items-center justify-center ${cls}`}>
                  <div className="flex items-start w-full mb-1 text-left gap-2">
                    <kbd className="w-6 h-6 rounded-lg border border-gray-300 dark:border-gray-500 bg-gray-50 dark:bg-gray-700/80 shadow-[0_1px_0_rgba(0,0,0,0.08)] flex items-center justify-center mt-0.5 text-[11px] font-mono font-bold shrink-0 text-gray-700 dark:text-gray-200">
                      {String.fromCharCode(65 + idx)}
                    </kbd>
                    <span className="text-sm text-gray-700 dark:text-gray-200 break-words whitespace-pre-line flex-1">
                      {formatText(item.text)}
                    </span>
                  </div>
                  {item.img && (
                    <div className="mt-1 w-full flex justify-center bg-white dark:bg-gray-100 rounded p-1">
                      <LoadingImage
                        src={item.img}
                        className="max-h-24 md:max-h-32 object-contain"
                        alt="Option"
                        minHeight="min-h-[80px]"
                        refreshKey={imgRefreshKey}
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="hidden md:block text-center text-xs text-gray-400 dark:text-gray-500 mb-2">
            💡 小提示：按 <kbd className="px-1 bg-gray-100 dark:bg-gray-700 rounded">A</kbd>/<kbd className="px-1 bg-gray-100 dark:bg-gray-700 rounded">B</kbd>/<kbd className="px-1 bg-gray-100 dark:bg-gray-700 rounded">C</kbd>/<kbd className="px-1 bg-gray-100 dark:bg-gray-700 rounded">D</kbd> 或 <kbd className="px-1 bg-gray-100 dark:bg-gray-700 rounded">1-4</kbd> 可快速作答
          </div>
        </div>
      </div>

      {mySkipCards > 0 && !showAnswer && !isWrongBookMode && (
        <button disabled={isSkipping} onClick={onUseSkipCard} className="mt-4 w-full py-2 bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-300 rounded-lg text-xs font-bold border border-purple-200 dark:border-purple-800">
          使用跳題卡 (剩餘 {mySkipCards})
        </button>
      )}

      <ImageLightbox src={data.question_img} isOpen={isLightboxOpen} onClose={() => setIsLightboxOpen(false)} />
    </div>
  );
}

function LeaderboardScreen({ onBack, leaderboardData, userName, loadingRank }) {
  const [formFilter, setFormFilter] = useState('All');

  const { daily: dailyAll, weeklyRank: weeklyAll } = useMemo(
    () => computeRankings(leaderboardData, userName, null),
    [leaderboardData, userName]
  );

  // 🆕 每人「當前 form」對照表(以最新記錄為準)
  const formMap = useMemo(
    () => buildStudentFormMap(leaderboardData?.records),
    [leaderboardData]
  );

  const filterByForm = useCallback((rows) => {
    if (formFilter === 'All') return rows;
    return rows.filter(r => resolveStudentForm(r.name, formMap) === formFilter);
  }, [formFilter, formMap]);

  const daily = useMemo(() => filterByForm(dailyAll), [dailyAll, filterByForm]);
  const weeklyRank = useMemo(() => filterByForm(weeklyAll), [weeklyAll, filterByForm]);

  const lbFormTabs = [
    { id: 'All', label: '全校' },
    { id: '4',   label: 'F.4' },
    { id: '5',   label: 'F.5' },
    { id: '6',   label: 'F.6' },
  ];

  return (
    <div className="w-full max-w-4xl px-4 pb-10">
      <div className="glass-panel p-6 rounded-2xl shadow-xl text-center relative">
        <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 flex items-center justify-center gap-2 mb-4">
          <i className="fas fa-chart-line text-indigo-600 dark:text-indigo-400"></i> 排行榜 (Top 20)
        </h2>

        <div className="flex justify-center gap-2 mb-6 flex-wrap">
          {lbFormTabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setFormFilter(tab.id)}
              className={`px-4 py-1.5 rounded-full text-sm font-bold transition-all border-2 ${
                formFilter === tab.id
                  ? 'bg-indigo-600 border-indigo-600 text-white shadow'
                  : 'bg-white dark:bg-gray-800 border-indigo-200 dark:border-indigo-700 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/30'
              }`}>
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8 text-left">
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden shadow-sm">
            <div className="bg-gradient-to-r from-indigo-600 to-purple-600 dark:from-indigo-700 dark:to-purple-700 text-white p-3 font-bold flex justify-between items-center">
              <span>📅 每日最強</span><span className="text-xs opacity-75">今日戰況</span>
            </div>
            <div className="p-2 max-h-[60vh] overflow-y-auto custom-scrollbar">
              {loadingRank && !leaderboardData
                ? <div className="p-4 text-center text-gray-600 dark:text-gray-400"><i className="fas fa-spinner fa-spin mr-1"></i>排行榜載入中...</div>
                : <LeaderboardTable rows={daily} type="daily" currentUserName={userName} emptyMsg="今天還沒人挑戰！" />
              }
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden shadow-sm">
            <div className="bg-gradient-to-r from-purple-600 to-indigo-600 dark:from-purple-700 dark:to-indigo-700 text-white p-3 font-bold flex justify-between items-center">
              <span>⚡ 本週最強</span><span className="text-xs opacity-75">本週累積答對</span>
            </div>
            <div className="p-2 max-h-[60vh] overflow-y-auto custom-scrollbar">
              {loadingRank && !leaderboardData
                ? <div className="p-4 text-center text-gray-600 dark:text-gray-400"><i className="fas fa-spinner fa-spin mr-1"></i>連線中...</div>
                : <LeaderboardTable rows={weeklyRank} type="weekly" currentUserName={userName} emptyMsg="本週還沒有人答題！" />
              }
            </div>
          </div>
        </div>

        <button onClick={onBack} className="bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-slate-500 text-gray-700 dark:text-gray-200 font-bold py-3 px-8 rounded-xl shadow transition-colors">
          <i className="fas fa-home mr-2"></i> 回到主頁
        </button>
      </div>
    </div>
  );
}

function StatsScreen({ onBack, userName, leaderboardData, wrongBookCount, wrongBook }) {
  const [timeRange, setTimeRange] = useState(7);
  const isTeacherUser = isTeacher(userName);
  const [selectedStudent, setSelectedStudent] = useState('');

  const allStudents = useMemo(() => {
    if (!isTeacherUser) return [];
    const users = leaderboardData?.users || [];
    return users
      .map(u => String(u[0] || '').trim())
      .filter(name => name && name !== '訪客 (未登入)' && !isTeacher(name))
      .sort((a, b) => (String(shortenName(a) || '')).localeCompare(String(shortenName(b) || '')));
  }, [leaderboardData, isTeacherUser]);

  const viewingUser = isTeacherUser && selectedStudent ? selectedStudent : userName;

  const records = useMemo(
    () => getStudentRecords(leaderboardData?.records, viewingUser),
    [leaderboardData, viewingUser]
  );
  const user = useMemo(() => findUser(leaderboardData, viewingUser), [leaderboardData, viewingUser]);

  const { totalAttempts, totalCorrect, totalQuestions, avgAccuracy } = useMemo(() => {
    let totalCorrect = 0, totalQuestions = 0;
    for (let i = 0; i < records.length; i++) {
      const st = parseScoreTotal(records[i]);
      if (!st) continue;
      totalCorrect += st.score;
      totalQuestions += st.total;
    }
    const avg = totalQuestions > 0
      ? Math.max(0, Math.min(100, (totalCorrect / totalQuestions * 100)))
      : 0;
    return {
      totalAttempts: records.length,
      totalCorrect,
      totalQuestions,
      avgAccuracy: avg
    };
  }, [records]);

const chapterStats = useMemo(() => computeChapterStats(records, wrongBook), [records, wrongBook]);
  const weakSpots = useMemo(
    () => chapterStats
      .filter(c => c.reliability !== 'low')
      .slice() // 避免修改原陣列
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 3),
    [chapterStats]
  );
  const growthData = useMemo(() => computeDailyBestBattle(records, timeRange), [records, timeRange]);

  const levelInfo = getLevelInfo(user?.totalQuestions || 0);
  const totalQ = user?.totalQuestions || 0;

  return (
    <div className="w-full max-w-5xl px-4 pb-10">
      <div className="glass-panel p-4 md:p-6 rounded-2xl shadow-xl">
       <div className="flex items-center justify-between mb-6 border-b border-gray-200 dark:border-gray-700 pb-4">
          <div className="flex items-center gap-3">
            <button onClick={onBack} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-slate-500 text-gray-600 dark:text-gray-300 text-sm font-medium transition-colors">
              <i className="fas fa-arrow-left"></i>
              <span className="hidden sm:inline">返回</span>
            </button>
            <h2 className="text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
              <i className="fas fa-chart-line text-indigo-600 dark:text-indigo-400"></i>
              {selectedStudent ? `${shortenName(selectedStudent)} 的學習統計` : '我的學習統計'}
            </h2>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span className="text-xs md:text-sm text-gray-500 dark:text-gray-400">
              {shortenName(viewingUser)}
            </span>
            {isTeacherUser && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500 dark:text-gray-400">查看學生：</span>
                <select
                  value={selectedStudent}
                  onChange={(e) => setSelectedStudent(e.target.value)}
                  className="text-xs px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
                >
                  <option value="">我自己的統計</option>
                  {allStudents.map((student, i) => (
                    <option key={i} value={student}>{shortenName(student)}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {totalAttempts === 0 && (
          <div className="mb-6 p-6 bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-800 rounded-xl text-center">
            <i className="fas fa-rocket text-4xl text-indigo-400 dark:text-indigo-300 mb-3"></i>
            <p className="text-indigo-700 dark:text-indigo-300 font-bold">你還沒有練習記錄！</p>
            <p className="text-indigo-500 dark:text-indigo-400 text-sm mt-1">完成第一局練習後，這裡就會顯示詳細統計。</p>
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <KPICard icon="✏️" label="總答題數" value={Math.round(totalQuestions)} color="blue" />
          <KPICard icon="🎯" label="平均正確率"
            value={totalQuestions > 0 ? `${avgAccuracy.toFixed(1)}%` : '—'}
            color={avgAccuracy >= 80 ? 'green' : avgAccuracy >= 60 ? 'orange' : 'red'} />
          <KPICard icon="📝" label="練習次數" value={totalAttempts} color="purple" />
          <KPICard icon="⭐" label="當前等級" value={`Lv.${levelInfo.level}`}
            sub={levelInfo.title.replace(/^Lv\.\d+\s*/, '')} color="orange" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
            <h3 className="font-bold text-gray-800 dark:text-gray-100 mb-3 flex items-center gap-2">
              <i className="fas fa-bullseye text-indigo-500"></i>總體答題概況
            </h3>
            <div className="flex items-center justify-around flex-wrap gap-4">
              <DonutChart correct={Math.round(totalCorrect)} total={Math.round(totalQuestions)} />
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-green-500"></span>
                  <span className="text-gray-700 dark:text-gray-200">答對 <b>{Math.round(totalCorrect)}</b> 題</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-red-300"></span>
                  <span className="text-gray-700 dark:text-gray-200">答錯 <b>{Math.round(totalQuestions - totalCorrect)}</b> 題</span>
                </div>
                <div className="flex items-center gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                  <i className="fas fa-book-bookmark text-red-500"></i>
                  <span className="text-gray-600 dark:text-gray-300 text-xs">錯題簿：<b>{wrongBookCount}</b> 題待複習</span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
            <h3 className="font-bold text-gray-800 dark:text-gray-100 mb-3 flex items-center gap-2">
              <i className="fas fa-gamepad text-purple-500"></i>遊戲化進度
            </h3>
            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">{levelInfo.title}</span>
                  <span className="text-gray-500 dark:text-gray-400">{levelInfo.currentExp}/{levelInfo.expNeeded} XP</span>
                </div>
                <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-3 overflow-hidden">
                  <div className="bg-gradient-to-r from-indigo-500 to-purple-500 h-3 rounded-full transition-all duration-1000"
                       style={{ width: `${levelInfo.progressPercent}%` }}></div>
                </div>
                <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1 text-right">
                  距離 Lv.{levelInfo.level + 1} 還差 {levelInfo.questionsToNextLevel} 題
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="bg-yellow-50 dark:bg-yellow-900/30 p-2 rounded-lg border border-yellow-100 dark:border-yellow-800">
                  <div className="text-xl">🪙</div>
                  <div className="text-yellow-700 dark:text-yellow-400 font-bold text-base">{user?.coins || 0}</div>
                  <div className="text-yellow-600 dark:text-yellow-300 text-[10px]">金幣</div>
                </div>
                <div className="bg-blue-50 dark:bg-blue-900/30 p-2 rounded-lg border border-blue-100 dark:border-blue-800">
                  <div className="text-xl">🛡️</div>
                  <div className="text-blue-700 dark:text-blue-400 font-bold text-base">{user?.shields || 0}</div>
                  <div className="text-blue-600 dark:text-blue-300 text-[10px]">護盾</div>
                </div>
                <div className="bg-green-50 dark:bg-green-900/30 p-2 rounded-lg border border-green-100 dark:border-green-800">
                  <div className="text-xl">🃏</div>
                  <div className="text-green-700 dark:text-green-400 font-bold text-base">{user?.skipCards || 0}</div>
                  <div className="text-green-600 dark:text-green-300 text-[10px]">跳題卡</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 mb-6">
          <h3 className="font-bold text-gray-800 dark:text-gray-100 mb-3 flex items-center gap-2">
            <i className="fas fa-award text-amber-500"></i>成就徽章
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {ACHIEVEMENT_TIERS.map(a => {
              const unlocked = totalQ >= a.target;
              const pct = Math.min(100, Math.round(totalQ / a.target * 100));
              return (
                <div key={a.id} className={`p-3 rounded-xl border text-center transition-all ${
                  unlocked
                    ? 'bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-900/30 dark:to-orange-900/30 border-amber-300 dark:border-amber-700 shadow-md'
                    : 'bg-gray-50 dark:bg-gray-700/30 border-gray-200 dark:border-gray-700 opacity-70'
                }`}>
                  <div className={`text-3xl mb-1 ${unlocked ? '' : 'grayscale opacity-40'}`}>{a.icon}</div>
                  <div className="text-xs font-bold text-gray-700 dark:text-gray-200">{a.label}</div>
                  <div className="text-[10px] text-gray-500 dark:text-gray-400 mb-1">{a.desc}</div>
                  {unlocked ? (
                    <span className="text-[10px] bg-amber-200 dark:bg-amber-800 text-amber-800 dark:text-amber-200 px-2 py-0.5 rounded-full font-bold">
                      ✓ 已解鎖
                    </span>
                  ) : (
                    <div>
                      <div className="w-full bg-gray-200 dark:bg-slate-500 rounded-full h-1.5 mt-1">
                        <div className="bg-amber-400 h-1.5 rounded-full" style={{width: `${pct}%`}}></div>
                      </div>
                      <span className="text-[10px] text-gray-500 dark:text-gray-400">{totalQ}/{a.target}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 mb-6">
          <h3 className="font-bold text-gray-800 dark:text-gray-100 mb-2 flex items-center gap-2">
            <i className="fas fa-compass text-green-500"></i>知識點掌握圖譜
          </h3>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3">
            ※ 每格代表一個章節；<b>格內數字 = 正確率</b>，<b>顏色深淺 = 可信度</b>。範圍越窄的練習（如只選 Ch.5）提供越可靠的章節資訊（1.0 分）；一次選 10 章平均分則每章僅 0.1 分。
          </p>

          {chapterStats.length === 0 ? (
            <div className="text-center text-gray-400 dark:text-gray-500 py-8 text-sm">
              還沒有練習紀錄，快去答題累積資料！
            </div>
          ) : (
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1 min-w-0">
                <ChapterMasteryGrid data={chapterStats} />
              </div>
              <div className="md:w-60 flex-shrink-0">
                <h4 className="font-bold text-sm text-red-600 dark:text-red-400 mb-2">
                  <i className="fas fa-exclamation-triangle mr-1"></i>需要加強的章節（Top 3）
                </h4>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-2">
                  ※ 僅列出可信度「中」或「高」的章節，避免被低可信度資料誤導
                </p>
                {weakSpots.length === 0 ? (
                  <div className="text-sm text-gray-500 dark:text-gray-400 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-100 dark:border-green-800">
                    <i className="fas fa-check-circle text-green-500 mr-1"></i>
                    目前尚未累積足夠可信的章節資料。請多做「單一章節」的專注練習！
                  </div>
                ) : (
                  <div className="space-y-2">
                    {weakSpots.map((w, i) => (
                      <div key={i} className="flex items-center gap-2 p-2 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-900/50">
                        <span className="text-sm font-bold text-red-700 dark:text-red-400">#{i + 1}</span>
                        <div className="flex-1">
                          <div className="text-sm text-gray-700 dark:text-gray-200 font-medium">{w.chapter}</div>
                          <div className="text-[10px] text-gray-500 dark:text-gray-400">
                            ≈{w.total} 題 · 可信度 {w.reliability === 'high' ? '高' : '中'}
                          </div>
                        </div>
                        <span className="text-sm font-bold text-red-600 dark:text-red-400 w-12 text-right">{w.accuracy}%</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 mb-6">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h3 className="font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
              <i className="fas fa-chart-line text-indigo-500"></i>成長曲線
            </h3>
            <div className="flex gap-1">
              {[7, 30].map(d => (
                <button key={d} onClick={() => setTimeRange(d)}
                  className={`px-3 py-1 text-xs rounded-lg font-medium transition ${
                    timeRange === d
                      ? 'bg-indigo-600 text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-slate-500'
                  }`}>
                  過去 {d} 天
                </button>
              ))}
            </div>
          </div>
          <LineChart data={growthData} />
          <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-2 text-center">
            💡 每個資料點顯示當日所有練習中<b>最高戰況分數</b>，懸停可查看正確率與練習次數
          </p>
        </div>

        <button onClick={onBack} className="w-full bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-slate-500 text-gray-700 dark:text-gray-200 font-bold py-3 rounded-xl transition-colors">
          <i className="fas fa-arrow-left mr-2"></i>返回主頁
        </button>


      </div>
    </div>
  );
}

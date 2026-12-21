function FlashCard({ sessionId, mode, reviewAttempt, study, onNext,
  data, onSubmit, onQuit, isGuest = false, currentIndex, totalCount, startTime,
  mySkipCards = 0, onUseSkipCard, isSkipping = false,
  isWrongBookMode = false, wrongBookStreak = 0, onExitWrongBook,
  isSpeedrun = false, speedrunRemainingMs = 0,
  speedrunTargetCorrect = 0, speedrunCurrentCorrect = 0,
  activeAssignmentTitle = '',
  comboCount = 0, showComboEffect = null,
  results = []
}) {
  const started = useRef(Date.now());
  const toast = useToast();
  const [confidence, setConfidence] = useState('');
  const [showAnswer, setShowAnswer] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [isAnswerCorrect, setIsAnswerCorrect] = useState(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [showQuitConfirm, setShowQuitConfirm] = useState(false);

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
    return shuffleArray(opts.map((opt, i) => ({ text: opt, origIdx: i, img: data[`opt_${i}_img`] }))
      .filter(item => String(item.text ?? '').trim() || item.img));
  }, [data, currentIndex]);

  useEffect(() => {
    setShowAnswer(false);
    setSelectedIdx(null);
    setIsAnswerCorrect(null);
    setImgRefreshKey(0);
  }, [currentIndex, data]);

  const correct = shuffledData.find(item => item.origIdx === resolveCorrectIndex(data?.correctIndex));
  const handleOptionClick = useCallback((idx, item) => {
    if (showAnswer || isSkipping || !isQuestionComplete(data)) return;
    setSelectedIdx(idx);
    setShowAnswer(true);
    const isCorrect = item.origIdx === resolveCorrectIndex(data.correctIndex);
    setIsAnswerCorrect(isCorrect);
    recordAnswer({question:data,mode,sessionId,selectedIndex:item.origIdx,correctIndex:resolveCorrectIndex(data.correctIndex),
      started:started.current,review:reviewAttempt,confidence,explanationViewed:study && !isCorrect});
    if (soundEnabled) {
      playQuizSound(isCorrect ? (comboCount >= 2 ? 'combo' : 'correct') : 'wrong');
    }
    onSubmit(isCorrect, item.text, item.origIdx, false, shuffledData.map(option => option.origIdx), confidence);
  }, [showAnswer, isSkipping, data, onSubmit, soundEnabled, comboCount, shuffledData, confidence, mode, sessionId, study, reviewAttempt]);

  const showStudyDetail = Boolean(study && showAnswer && (isAnswerCorrect === false || confidence === 'guess' || confidence === 'unsure'));

  useEffect(() => {
    const onKey = (e) => {
      if (showQuitConfirm) {
        if (e.key === 'Escape') setShowQuitConfirm(false);
        return;
      }
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (showStudyDetail) {
        if (e.key === 'Enter') {
          e.preventDefault();
          onNext?.();
        }
        return;
      }
      if (showAnswer || !shuffledData.length) return;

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
  }, [showQuitConfirm, showStudyDetail, showAnswer, shuffledData, handleOptionClick, onNext]);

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
            此題不計入總分，請通知老師。
          </p>
          <button
            onClick={() => onSubmit(null, '(題目資料異常，自動跳過)', null, true)}
            className="bg-indigo-500 hover:bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm">
            <i className="fas fa-forward mr-1"></i>跳過此題
          </button>
          <QuestionReport question={data} mode={mode}/>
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
        <div className="mb-3 p-2 bg-rose-100 dark:bg-rose-950 border border-rose-300 dark:border-rose-700 rounded-lg flex items-center justify-between text-xs text-rose-950 dark:text-rose-50">
          <span className="text-rose-950 dark:text-rose-50 font-bold flex items-center gap-1">
            <i className="fas fa-book-bookmark"></i> 錯題簿複習模式
          </span>
          <div className="flex items-center gap-2">
            <span className="text-rose-900 dark:text-rose-100 font-semibold">
              本題進度: {wrongBookStreak}/{CONFIG.WRONG_BOOK_MASTERY_THRESHOLD}
              <span className="ml-1">{'⭐'.repeat(wrongBookStreak)}{'☆'.repeat(Math.max(0, CONFIG.WRONG_BOOK_MASTERY_THRESHOLD - wrongBookStreak))}</span>
            </span>
            <button
              onClick={onExitWrongBook}
              className="flex items-center gap-1 bg-white dark:bg-gray-800 hover:bg-rose-50 dark:hover:bg-rose-900 text-rose-800 dark:text-rose-100 border border-rose-300 dark:border-rose-600 px-2 py-1 rounded-lg transition-colors font-bold">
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
        <div className="flex items-center gap-2 min-w-0">
          {onQuit && (
            <button
              type="button"
              onClick={() => {
                if (results.length === 0) onQuit();
                else setShowQuitConfirm(true);
              }}
              title="退出練習並返回主頁"
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-700 hover:bg-rose-50 dark:hover:bg-rose-900/30 text-gray-600 dark:text-gray-300 hover:text-rose-600 dark:hover:text-rose-300 border border-gray-200 dark:border-gray-600 text-xs font-bold transition-colors shrink-0"
            >
              <i className="fas fa-home text-[11px]"></i>
              <span className="hidden sm:inline">返回主頁</span>
            </button>
          )}
          <span className="px-2 py-1 bg-blue-50 dark:bg-blue-900/50 text-blue-600 dark:text-blue-300 rounded text-[10px] font-bold uppercase tracking-wider truncate">
            {categoryText}
          </span>
        </div>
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
            <StudyIcon name={soundEnabled ? 'sound' : 'mute'}/>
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
          {!isSpeedrun && <div className="ink-confidence" role="group" aria-label="把握程度（選填）">
            <span>把握程度 <small>選填</small></span>
            {[['sure','有把握'],['unsure','不確定'],['guess','猜測']].map(([key,label]) =>
              <button type="button" key={key} aria-pressed={confidence === key} disabled={showAnswer || isSkipping}
                onClick={() => setConfidence(confidence === key ? '' : key)}>{label}</button>)}
          </div>}
          <div className={`practice-option-grid grid gap-3 mb-4 ${hasOptionImages ? 'grid-cols-2' : 'grid-cols-1 md:landscape:grid-cols-2'}`}>
            {shuffledData.map((item, idx) => {
              const isSelected = idx === selectedIdx;
              let cls = "border-gray-100 dark:border-gray-600 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30";
              if (showAnswer) {
                if ((isSelected && isAnswerCorrect) || (study && item.origIdx === resolveCorrectIndex(data.correctIndex))) {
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
                  className={`practice-option text-left ${item.img ? 'p-2.5 sm:p-3' : 'px-2.5 sm:px-3 py-2'} rounded-xl border-2 transition-all flex flex-col items-center justify-center ${cls}`}>
                  <div className={`flex items-start w-full text-left gap-2 ${item.img ? 'mb-1' : ''}`}>
                    <kbd className="w-6 h-6 rounded-lg border border-gray-300 dark:border-gray-500 bg-gray-50 dark:bg-gray-700/80 shadow-[0_1px_0_rgba(0,0,0,0.08)] flex items-center justify-center mt-0.5 text-[11px] font-mono font-bold shrink-0 text-gray-700 dark:text-gray-200">
                      {String.fromCharCode(65 + idx)}
                    </kbd>
                    <span className="text-sm text-gray-700 dark:text-gray-200 break-words whitespace-pre-line flex-1">
                      {showAnswer && (isSelected || (study && item === correct)) &&
                        <strong>{item === correct ? '✓ 正確　' : '✕ 答錯　'}</strong>}
                      {item.img ? formatText(item.text) : formatText(item.text).trim()}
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

      {showStudyDetail && (
        <section aria-live="polite" className="my-3 p-4 text-left rounded-2xl bg-blue-50 dark:bg-blue-950 text-blue-950 dark:text-blue-100">
          <h3 className="font-bold">
            {isAnswerCorrect ? '✓ 答對（再確認正解與詳解）' : '正確答案'} · {String.fromCharCode(65 + shuffledData.indexOf(correct))}　{formatText(correct?.text || '')}
          </h3>
          {correct?.img && <LoadingImage src={correct.img} alt="正確選項" className="max-h-40 object-contain bg-white" />}
          {!isAnswerCorrect && <OptionFeedback question={data} index={shuffledData[selectedIdx]?.origIdx} />}
          <p className="whitespace-pre-line mt-2">{formatText(data.explanation || data.hint || '暫未有詳解，請對照上方標示的正確選項。')}</p>
          {data.explanation_img && <LoadingImage src={data.explanation_img} alt="解釋圖片" className="max-h-64 object-contain bg-white" />}
          <button type="button" className="mt-3 w-full bg-blue-700 text-white min-h-11 rounded-xl font-bold" onClick={onNext}>
            {currentIndex + 1 === totalCount ? '查看結果' : '下一題 →'}
          </button>
        </section>
      )}
      {mySkipCards > 0 && !showAnswer && !isWrongBookMode && (
        <button disabled={isSkipping} onClick={onUseSkipCard} className="mt-4 w-full py-2 bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-300 rounded-lg text-xs font-bold border border-purple-200 dark:border-purple-800">
          使用跳題卡 (剩餘 {mySkipCards})
        </button>
      )}
      <QuestionReport question={data} mode={mode} selectedIndex={shuffledData[selectedIdx]?.origIdx}/>

      <ImageLightbox src={data.question_img} isOpen={isLightboxOpen} onClose={() => setIsLightboxOpen(false)} />

      {showQuitConfirm && onQuit && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setShowQuitConfirm(false)}
        >
          <div
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 p-5 w-full max-w-sm space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 flex items-center justify-center text-base shrink-0">
                <i className="fas fa-right-from-bracket"></i>
              </span>
              <h3 className="text-base font-extrabold text-gray-800 dark:text-gray-100">確定退出本次練習？</h3>
            </div>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
              {isSpeedrun ? '限時挑戰無法暫停，離開後要重新開始。'
                : isGuest ? '進度會留喺呢部裝置，返主頁可以繼續。'
                : '練習進度會自動儲存，完成後先計分。跨裝置續做前，請等候同步完成。'}
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowQuitConfirm(false)}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 text-sm font-bold transition"
              >
                繼續練習
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowQuitConfirm(false);
                  onQuit();
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-sm transition"
              >
                確定返回主頁
              </button>
            </div>
          </div>
        </div>
      )}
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
  const improvement = useMemo(()=>filterByForm(leaderboardData?.improvement || []).slice(0,20),[leaderboardData,filterByForm]);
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
              <span>⚡ 本週最強</span><span className="text-xs opacity-75">本週累積答對（全模式）</span>
            </div>
            <div className="p-2 max-h-[60vh] overflow-y-auto custom-scrollbar">
              {loadingRank && !leaderboardData
                ? <div className="p-4 text-center text-gray-600 dark:text-gray-400"><i className="fas fa-spinner fa-spin mr-1"></i>連線中...</div>
                : <LeaderboardTable rows={weeklyRank} type="weekly" currentUserName={userName} emptyMsg="本週還沒有人答題！" />
              }
            </div>
          </div>
        </div>

        <ImprovementBoard rows={improvement} loading={loadingRank && !leaderboardData} />
        <button onClick={onBack} className="bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-slate-500 text-gray-700 dark:text-gray-200 font-bold py-3 px-8 rounded-xl shadow transition-colors">
          <i className="fas fa-home mr-2"></i> 回到主頁
        </button>
      </div>
    </div>
  );
}

function StatsScreen({
  onBack, userName, leaderboardData, wrongBookCount, wrongBook, follow, learning,
  questionPool = [], onPracticeChapters, onShowWrongBook
}) {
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
  const isViewingSelf = viewingUser === userName;

  const activeWrongBook = useMemo(() => {
    if (isTeacherUser && selectedStudent && leaderboardData?.wrongBookAll) {
      return leaderboardData.wrongBookAll[selectedStudent] || {};
    }
    return wrongBook || {};
  }, [isTeacherUser, selectedStudent, leaderboardData, wrongBook]);

  const records = useMemo(
    () => getStudentRecords(leaderboardData?.records, viewingUser),
    [leaderboardData, viewingUser]
  );

  const metrics = useMemo(() => {
    let totalCorrect = 0, totalQuestions = 0, totalTimeMs = 0, timedQuestions = 0;
    const recent14Dates = new Set();
    const cutoff14 = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const sessionAccs = [];

    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const st = parseScoreTotal(r);
      if (!st) continue;
      totalCorrect += st.score;
      totalQuestions += st.total;
      sessionAccs.push(Math.max(0, Math.min(100, (st.score / st.total) * 100)));

      const tMs = Number(r[4]) || 0;
      if (tMs > 0 && tMs < st.total * 300000) {
        totalTimeMs += tMs;
        timedQuestions += st.total;
      }

      const ds = extractRecordDateStr(r);
      if (ds) {
        const dt = Date.parse(ds + 'T00:00:00Z');
        if (!isNaN(dt) && dt >= cutoff14) recent14Dates.add(ds);
      }
    }

    const avgAccuracy = totalQuestions > 0
      ? Math.max(0, Math.min(100, (totalCorrect / totalQuestions) * 100))
      : 0;
    const avgSecPerQ = timedQuestions > 0 ? (totalTimeMs / timedQuestions) / 1000 : 0;

    let recentAvg = null;
    let recentDelta = null;
    if (sessionAccs.length >= 3) {
      const recentSlice = sessionAccs.slice(-5);
      recentAvg = recentSlice.reduce((a, b) => a + b, 0) / recentSlice.length;
      if (sessionAccs.length >= 6) {
        const prevSlice = sessionAccs.slice(-10, -5);
        const prevAvg = prevSlice.reduce((a, b) => a + b, 0) / prevSlice.length;
        recentDelta = recentAvg - prevAvg;
      }
    }

    return {
      totalAttempts: records.length,
      totalCorrect,
      totalQuestions,
      avgAccuracy,
      avgSecPerQ,
      activeDays14: recent14Dates.size,
      recentAvg,
      recentDelta
    };
  }, [records]);

  const chapterStats = useMemo(() => computeChapterStats(records, activeWrongBook, isViewingSelf?learning?.history:undefined), [records, activeWrongBook, isViewingSelf, learning?.history]);

  const weakSpots = useMemo(
    () => chapterStats
      .filter(c => c.reliability !== 'low')
      .slice()
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 3),
    [chapterStats]
  );

  const coverageInfo = useMemo(() => {
    const practicedNums = new Set();
    for (const c of chapterStats) {
      const m = String(c.chapter || '').match(/^Ch\.(\d+)/i);
      if (m) practicedNums.add(Number(m[1]));
    }
    const unpracticed = ALL_CHAPTERS.filter(n => !practicedNums.has(n));
    return {
      practicedCount: practicedNums.size,
      totalCore: ALL_CHAPTERS.length,
      pct: ALL_CHAPTERS.length > 0 ? Math.round((practicedNums.size / ALL_CHAPTERS.length) * 100) : 0,
      unpracticed
    };
  }, [chapterStats]);

  const wrongAnalysis = useMemo(() => {
    const entries = Object.values(activeWrongBook || {});
    const now = Date.now();
    const decayMs = SPACED_REP_DAYS * 24 * 60 * 60 * 1000;
    const tagCounts = {};
    let almostClear = 0, inProgress = 0, untouched = 0, decayed = 0, highWrong = 0;

    for (const e of entries) {
      const s = e.correctStreak || 0;
      if (s >= CONFIG.WRONG_BOOK_MASTERY_THRESHOLD - 1) almostClear++;
      else if (s >= 1) inProgress++;
      else untouched++;

      const lastRev = e.lastReviewAt || e.addedAt || 0;
      if (lastRev && now - lastRev > decayMs) decayed++;
      if ((e.wrongCount || 0) >= 3) highWrong++;

      for (const tid of (e.tags || [])) {
        tagCounts[tid] = (tagCounts[tid] || 0) + 1;
      }
    }

    const totalStars = entries.length * CONFIG.WRONG_BOOK_MASTERY_THRESHOLD;
    const earnedStars = entries.reduce((sum, e) => sum + Math.min(CONFIG.WRONG_BOOK_MASTERY_THRESHOLD, e.correctStreak || 0), 0);
    const clearPct = totalStars > 0 ? Math.round((earnedStars / totalStars) * 100) : 100;

    const topTags = ERROR_TAGS
      .map(t => ({ ...t, count: tagCounts[t.id] || 0 }))
      .filter(t => t.count > 0)
      .sort((a, b) => b.count - a.count);

    return {
      total: entries.length,
      almostClear,
      inProgress,
      untouched,
      decayed,
      highWrong,
      clearPct,
      topTags
    };
  }, [activeWrongBook]);

  const parseDrillTarget = (chapter) => {
    const ch = String(chapter || '').match(/^Ch\.(\d+)/i);
    if (ch) return { target: Number(ch[1]), label: `Ch.${Number(ch[1])}` };
    const el = String(chapter || '').match(/^(E\d+)\b/i);
    return el ? { target: el[1].toUpperCase(), label: el[1].toUpperCase() } : null;
  };

  const studyRecommendations = useMemo(() => {
    const tips = [];

    if (metrics.totalAttempts === 0) {
      tips.push({
        id: 'first_step',
        priority: 'high',
        icon: '🚀',
        title: '先做一次 10–15 題「單一章節」診斷練習',
        desc: '聚焦 1–2 課操練可以讓系統精準識別你的強弱章節，並自動把失分題收錄到錯題本。',
        tone: 'indigo'
      });
      return tips;
    }

    // 1. Weakest chapter precision drill
    const urgentWeak = weakSpots.filter(w => w.accuracy < 75);
    if (urgentWeak.length > 0) {
      const topWeak = urgentWeak[0];
      const drill = parseDrillTarget(topWeak.chapter);
      const sims = getSimulationsForCategory(topWeak.chapter);
      tips.push({
        id: 'weak_chapter',
        priority: 'high',
        icon: '🎯',
        title: `優先突破弱項：${topWeak.chapter}（正確率 ${topWeak.accuracy}%）`,
        desc: urgentWeak.length > 1
          ? `除了 ${topWeak.chapter}，${urgentWeak.slice(1).map(w => `${w.chapter} (${w.accuracy}%)`).join('、')} 亦低於 75%。建議先集中單章操練 15 題，徹底釐清核心定義與因果機制。`
          : `此課目前低於 75% 穩固線。建議只選 ${topWeak.chapter} 做 15 題專項操練，配合錯題詳解重溫失分點。`,
        tone: 'rose',
        actionLabel: isViewingSelf && drill && onPracticeChapters ? `立即特訓 ${drill.label}` : null,
        onAction: drill && onPracticeChapters ? () => onPracticeChapters([drill.target], 15) : null,
        simLink: sims[0] || null
      });
    }

    // 2. Wrong book urgency (decayed or almost-clear)
    if (wrongAnalysis.decayed > 0) {
      tips.push({
        id: 'decay_review',
        priority: 'high',
        icon: '⏰',
        title: `防止記憶衰退：有 ${wrongAnalysis.decayed} 題錯題超過 ${SPACED_REP_DAYS} 天未複習`,
        desc: '根據遺忘曲線，超過一週未重溫的錯題很容易在考試再錯。建議今天花 5 分鐘先過一遍這些舊錯題。',
        tone: 'amber',
        actionLabel: isViewingSelf && onShowWrongBook ? '前往錯題本複習' : null,
        onAction: onShowWrongBook || null
      });
    } else if (wrongAnalysis.almostClear > 0) {
      tips.push({
        id: 'almost_clear',
        priority: 'medium',
        icon: '🔥',
        title: `趁勝追擊：有 ${wrongAnalysis.almostClear} 題只差 1 次答對就能消滅！`,
        desc: '到期後再答對一次即可完成，提早練習不會加進度。',
        tone: 'emerald',
        actionLabel: isViewingSelf && onShowWrongBook ? '立即去清零' : null,
        onAction: onShowWrongBook || null
      });
    } else if (wrongAnalysis.total >= 5) {
      tips.push({
        id: 'wrong_backlog',
        priority: 'medium',
        icon: '📚',
        title: `累積 ${wrongAnalysis.total} 題待突破錯題，建議「溫舊重於刷新」`,
        desc: '每消滅 1 題錯題比盲目做 5 題新題更能提升 DSE 分數。建議把錯題本壓低至 5 題以下再擴展新範圍。',
        tone: 'amber',
        actionLabel: isViewingSelf && onShowWrongBook ? '打開錯題本' : null,
        onAction: onShowWrongBook || null
      });
    }

    // 3. Speed vs accuracy / trend coaching
    if (metrics.avgSecPerQ > 0 && metrics.avgSecPerQ < 10 && metrics.avgAccuracy < 72) {
      tips.push({
        id: 'pace_fast',
        priority: 'medium',
        icon: '🐢',
        title: `答題偏快（平均 ${metrics.avgSecPerQ.toFixed(1)} 秒/題），小心審題失誤`,
        desc: 'HKDSE 生物 MC 常見陷阱字眼（如「不正確」、「除……外」、圖表坐標單位）。建議每題多留 5 秒先排除兩個錯誤選項。',
        tone: 'sky'
      });
    } else if (metrics.avgSecPerQ > 35 && metrics.avgAccuracy < 72) {
      tips.push({
        id: 'pace_slow',
        priority: 'medium',
        icon: '🎬',
        title: `每題思考時間較長（平均 ${metrics.avgSecPerQ.toFixed(0)} 秒/題）`,
        desc: '這通常代表概念尚未連結成完整圖像。建議先看「翻轉課堂」短片或玩「互動模擬」建立直覺，再回來刷題速度會快一倍。',
        tone: 'sky'
      });
    } else if (metrics.recentDelta !== null && metrics.recentDelta >= 5) {
      tips.push({
        id: 'trend_up',
        priority: 'low',
        icon: '📈',
        title: `近期表現明顯進步（近 5 次正確率 +${metrics.recentDelta.toFixed(1)}%）`,
        desc: '你的溫習方法正在奏效！保持每週至少 3–4 天的溫習節奏，並逐步加入未操練的章節擴闊覆蓋面。',
        tone: 'emerald'
      });
    } else if (metrics.recentDelta !== null && metrics.recentDelta <= -5) {
      tips.push({
        id: 'trend_down',
        priority: 'medium',
        icon: '🧭',
        title: `近 5 次正確率回落 ${Math.abs(metrics.recentDelta).toFixed(1)}%`,
        desc: '可能剛接觸較難的新課題或溫習疲勞。建議先縮小範圍至單一章節重整基礎，並為錯題加上「錯誤類型標籤」找出癥結。',
        tone: 'amber'
      });
    }

    // 4. Top error tag strategy
    if (wrongAnalysis.topTags.length > 0) {
      const top = wrongAnalysis.topTags[0];
      const tagAdvice = {
        concept: '建議用自己的話寫下兩個易混概念的比較表（例如：有絲 vs 減數、滲透 vs 主動轉運），並寫進錯題筆記。',
        careless: '做題時養成用手指或筆點讀關鍵字（NOT / 減少 / 同時）的習慣，答題前先覆核題幹問的是哪個構造。',
        memory: '專有名詞與路徑容易靠死記遺忘，建議利用「互動模擬」視覺化流程，並隔 1 天、3 天、7 天重溫錯題本。',
        graph: '閱讀實驗題與圖表時，先看 X/Y 軸單位與對照組（Control），再比較趨勢變化，切忌憑常識跳步作答。'
      };
      tips.push({
        id: 'error_tag',
        priority: 'medium',
        icon: '🏷️',
        title: `最常見失分模式：「${top.label}」（${top.count} 題）`,
        desc: tagAdvice[top.id] || '持續為錯題分類並寫下反思筆記，可以顯著減少同類錯誤重複出現。',
        tone: 'purple'
      });
    }

    // 5. Coverage gap
    if (coverageInfo.unpracticed.length > 0 && tips.length < 4) {
      const nextBatch = coverageInfo.unpracticed.slice(0, 3);
      tips.push({
        id: 'coverage_gap',
        priority: 'low',
        icon: '🗺️',
        title: `尚有 ${coverageInfo.unpracticed.length} 課核心課題未操練（已覆蓋 ${coverageInfo.pct}%）`,
        desc: `未觸及章節包括 ${coverageInfo.unpracticed.slice(0, 6).map(n => `Ch.${n}`).join('、')}${coverageInfo.unpracticed.length > 6 ? ' 等' : ''}。建議每週補齊 1–2 個未溫章節，避免考前留下盲點。`,
        tone: 'indigo',
        actionLabel: isViewingSelf && onPracticeChapters ? `操練 ${nextBatch.map(n => `Ch.${n}`).join('·')}` : null,
        onAction: onPracticeChapters ? () => onPracticeChapters(nextBatch, 15) : null
      });
    }

    return tips.slice(0, 4);
  }, [metrics, weakSpots, wrongAnalysis, coverageInfo, isViewingSelf, onPracticeChapters, onShowWrongBook]);

  const growthData = useMemo(() => computeDailyBestBattle(records, timeRange), [records, timeRange]);

  const paceLabel = metrics.avgSecPerQ <= 0 ? '—'
    : metrics.avgSecPerQ < 10 ? (metrics.avgAccuracy >= 75 ? '敏捷熟練' : '略為偏急')
    : metrics.avgSecPerQ <= 30 ? '節奏理想'
    : '思考較長';

  const toneStyles = {
    rose:    'bg-rose-50/90 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/80 text-rose-800 dark:text-rose-200',
    amber:   'bg-amber-50/90 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200',
    emerald: 'bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200',
    sky:     'bg-sky-50/90 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/80 text-sky-900 dark:text-sky-200',
    purple:  'bg-purple-50/90 dark:bg-purple-950/30 border-purple-200 dark:border-purple-800/80 text-purple-900 dark:text-purple-200',
    indigo:  'bg-indigo-50/90 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/80 text-indigo-900 dark:text-indigo-200'
  };

  return (
    <div className="w-full max-w-5xl px-2 sm:px-4 pb-10">
      <div className="glass-panel p-4 md:p-6 rounded-3xl shadow-xl border border-white/70 dark:border-slate-700/60">
        <div className="flex items-center justify-between mb-5 border-b border-gray-200 dark:border-gray-700 pb-4 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={onBack} className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-600 dark:text-gray-300 text-sm font-bold transition-colors shrink-0">
              <StudyIcon name="back"/>
              <span className="hidden sm:inline">返回</span>
            </button>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-2xl font-extrabold text-gray-800 dark:text-gray-100 flex items-center gap-2 truncate">
                <i className="fas fa-chart-line text-indigo-600 dark:text-indigo-400"></i>
                {selectedStudent ? <><PlayerAvatar name={selectedStudent}/> {shortenName(selectedStudent)} 的學習診斷</> : '個人學習統計與診斷'}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 hidden sm:block">聚焦弱項突破、課程覆蓋與答題節奏分析</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400">
              <PlayerAvatar name={viewingUser}/> {shortenName(viewingUser)}
            </span>
            {isTeacherUser && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-gray-500 dark:text-gray-400 hidden sm:inline">查看學生：</span>
                <select
                  value={selectedStudent}
                  onChange={(e) => setSelectedStudent(e.target.value)}
                  className="text-xs px-2.5 py-1.5 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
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

        <ActivityCalendar key={viewingUser} records={records} book={activeWrongBook} follow={isViewingSelf ? follow : undefined} learning={isViewingSelf ? learning : undefined} />

        {/* 1. 學習導向 KPI（已移除等級/金幣等遊戲化數據） */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <KPICard
            icon="🎯"
            label="平均正確率"
            value={metrics.totalQuestions > 0 ? `${metrics.avgAccuracy.toFixed(1)}%` : '—'}
            sub={metrics.recentDelta !== null
              ? `近5次 ${metrics.recentDelta >= 0 ? '↗ +' : '↘ '}${metrics.recentDelta.toFixed(1)}%`
              : `累計 ${Math.round(metrics.totalQuestions)} 題`}
            color={metrics.avgAccuracy >= 80 ? 'green' : metrics.avgAccuracy >= 60 ? 'orange' : 'red'}
          />
          <KPICard
            icon="🗺️"
            label="核心課程覆蓋"
            value={`${coverageInfo.practicedCount}/${coverageInfo.totalCore}`}
            sub={`已溫習 ${coverageInfo.pct}% 課題`}
            color="indigo"
          />
          <KPICard
            icon="⏱️"
            label="平均每題用時"
            value={metrics.avgSecPerQ > 0 ? `${metrics.avgSecPerQ.toFixed(1)}s` : '—'}
            sub={paceLabel}
            color="blue"
          />
          <KPICard
            icon="📌"
            label="待清零錯題"
            value={wrongAnalysis.total}
            sub={wrongAnalysis.total === 0
              ? '已全數清零 ✨'
              : wrongAnalysis.almostClear > 0
                ? `${wrongAnalysis.almostClear} 題只差 1 次消滅`
                : `清零進度 ${wrongAnalysis.clearPct}%`}
            color={wrongAnalysis.total === 0 ? 'green' : wrongAnalysis.decayed > 0 ? 'red' : 'purple'}
          />
        </div>

        {/* 2. 🎯 個人化學習建議（行動清單） */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-indigo-100 dark:border-slate-700 p-4 sm:p-5 mb-5 shadow-sm">
          <div className="flex items-center justify-between mb-3 gap-2">
            <h3 className="font-extrabold text-gray-800 dark:text-gray-100 flex items-center gap-2 text-base">
              <i className="fas fa-graduation-cap text-indigo-600 dark:text-indigo-400"></i>
              個人學習診斷與下一步建議
            </h3>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-300">
              依你的答題數據即時生成
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {studyRecommendations.map((tip) => (
              <div key={tip.id} className={`p-3.5 rounded-2xl border flex flex-col justify-between gap-2.5 ${toneStyles[tip.tone] || toneStyles.indigo}`}>
                <div>
                  <div className="flex items-start gap-2 mb-1">
                    <span className="text-lg leading-none mt-0.5">{tip.icon}</span>
                    <h4 className="text-sm font-extrabold leading-snug">{tip.title}</h4>
                  </div>
                  <p className="text-xs opacity-90 leading-relaxed pl-7">{tip.desc}</p>
                </div>
                {(tip.actionLabel || tip.simLink) && (
                  <div className="flex flex-wrap items-center gap-2 pl-7 pt-1">
                    {tip.actionLabel && tip.onAction && (
                      <button
                        type="button"
                        onClick={tip.onAction}
                        className="px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/70 hover:bg-white dark:hover:bg-slate-900 text-xs font-extrabold shadow-xs border border-current/20 transition active:scale-95 flex items-center gap-1.5"
                      >
                        <span>{tip.actionLabel}</span>
                        <i className="fas fa-arrow-right text-[10px]"></i>
                      </button>
                    )}
                    {tip.simLink && (
                      <a
                        href={encodeURI(tip.simLink.path)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-xl bg-white/70 dark:bg-slate-900/50 hover:bg-white dark:hover:bg-slate-900 text-[11px] font-bold border border-current/15 transition flex items-center gap-1"
                      >
                        <i className="fas fa-flask text-[10px]"></i>
                        <span>{tip.simLink.title}</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* 3. 總體答題概況 + 錯題健康度與失分分析 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4">
            <h3 className="font-bold text-gray-800 dark:text-gray-100 mb-3 flex items-center gap-2 text-sm sm:text-base">
              <i className="fas fa-bullseye text-indigo-500"></i>答題準確度與學習節奏
            </h3>
            <div className="flex items-center justify-around flex-wrap gap-4">
              <DonutChart correct={Math.round(metrics.totalCorrect)} total={Math.round(metrics.totalQuestions)} />
              <div className="space-y-2 text-xs sm:text-sm min-w-[150px]">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-gray-600 dark:text-gray-300"><span className="w-2.5 h-2.5 rounded-full bg-green-500"></span>答對題數</span>
                  <b className="text-gray-900 dark:text-gray-100">{Math.round(metrics.totalCorrect)}</b>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-gray-600 dark:text-gray-300"><span className="w-2.5 h-2.5 rounded-full bg-red-300"></span>答錯題數</span>
                  <b className="text-gray-900 dark:text-gray-100">{Math.round(metrics.totalQuestions - metrics.totalCorrect)}</b>
                </div>
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-gray-100 dark:border-gray-700">
                  <span className="text-gray-500 dark:text-gray-400">完成練習次數</span>
                  <b className="text-indigo-600 dark:text-indigo-300">{metrics.totalAttempts} 次</b>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-gray-500 dark:text-gray-400">近 14 天活躍</span>
                  <b className="text-emerald-600 dark:text-emerald-400">{metrics.activeDays14} / 14 天</b>
                </div>
                {metrics.recentAvg !== null && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-gray-500 dark:text-gray-400">近 5 次平均</span>
                    <b className="text-gray-800 dark:text-gray-100">{metrics.recentAvg.toFixed(1)}%</b>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2 text-sm sm:text-base">
                  <i className="fas fa-stethoscope text-rose-500"></i>錯題清零與失分結構
                </h3>
                {isViewingSelf && onShowWrongBook && wrongAnalysis.total > 0 && (
                  <button
                    type="button"
                    onClick={onShowWrongBook}
                    className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    前往錯題本 →
                  </button>
                )}
              </div>

              {wrongAnalysis.total === 0 ? (
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 text-center">
                  <div className="text-2xl mb-1">🎉</div>
                  <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300">目前零錯題！</div>
                  <div className="text-xs text-emerald-600/80 dark:text-emerald-400 mt-0.5">繼續挑戰新章節或高難度題目保持狀態。</div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-bold text-gray-700 dark:text-gray-200">整體錯題掌握度</span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{wrongAnalysis.clearPct}%</span>
                    </div>
                    <div className="w-full h-2.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-amber-400 via-emerald-400 to-teal-500 rounded-full transition-all duration-700"
                        style={{ width: `${wrongAnalysis.clearPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-900/25 border border-emerald-200/70 dark:border-emerald-800">
                      <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">{wrongAnalysis.almostClear}</div>
                      <div className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold">只差1次消滅</div>
                    </div>
                    <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-900/25 border border-amber-200/70 dark:border-amber-800">
                      <div className="text-base font-extrabold text-amber-600 dark:text-amber-400">{wrongAnalysis.inProgress}</div>
                      <div className="text-[10px] text-amber-700 dark:text-amber-300 font-bold">鞏固中</div>
                    </div>
                    <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-900/25 border border-rose-200/70 dark:border-rose-800">
                      <div className="text-base font-extrabold text-rose-600 dark:text-rose-400">{wrongAnalysis.untouched}</div>
                      <div className="text-[10px] text-rose-700 dark:text-rose-300 font-bold">待突破 0/5</div>
                    </div>
                  </div>

                  {wrongAnalysis.topTags.length > 0 ? (
                    <div className="pt-2 border-t border-gray-100 dark:border-gray-700 space-y-1.5">
                      <div className="text-[11px] font-bold text-gray-500 dark:text-gray-400">已標記失分原因分布</div>
                      {wrongAnalysis.topTags.slice(0, 3).map(tag => {
                        const pct = Math.round((tag.count / wrongAnalysis.total) * 100);
                        return (
                          <div key={tag.id} className="flex items-center gap-2 text-xs">
                            <span className="w-20 truncate text-gray-600 dark:text-gray-300 font-medium">{tag.label}</span>
                            <div className="flex-1 h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                              <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${Math.max(8, pct)}%` }} />
                            </div>
                            <span className="w-10 text-right font-mono text-[11px] text-gray-500 dark:text-gray-400">{tag.count} 題</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-gray-400 dark:text-gray-500 pt-1">
                      💡 小貼士：在錯題本為題目標記「錯誤類型」（如概念混淆、審題失誤），這裡會自動分析你的主要失分原因。
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4. 知識點掌握圖譜 + 弱項一鍵特訓 */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4 mb-5">
          <h3 className="font-bold text-gray-800 dark:text-gray-100 mb-2 flex items-center gap-2">
            <i className="fas fa-compass text-green-500"></i>知識點掌握圖譜
          </h3>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3">
            ※ 每格代表一個章節；<b>格內數字 = 正確率</b>，<b>顏色深淺 = 可信度</b>。單章專注練習可提供最高精準度的學習診斷。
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
              <div className="md:w-64 flex-shrink-0 space-y-3">
                <div>
                  <h4 className="font-bold text-sm text-rose-600 dark:text-rose-400 mb-2">
                    <i className="fas fa-exclamation-triangle mr-1"></i>需要優先加強（Top 3）
                  </h4>
                  {weakSpots.length === 0 ? (
                    <div className="text-xs text-gray-500 dark:text-gray-400 p-3 bg-green-50 dark:bg-green-900/20 rounded-xl border border-green-100 dark:border-green-800">
                      <i className="fas fa-check-circle text-green-500 mr-1"></i>
                      尚未累積足夠可信的單章數據，建議多做「單一章節」專注操練！
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {weakSpots.map((w, i) => {
                        const drill = parseDrillTarget(w.chapter);
                        return (
                          <div key={i} className="flex items-center gap-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200/70 dark:border-rose-900/50">
                            <span className="text-xs font-extrabold text-rose-700 dark:text-rose-400">#{i + 1}</span>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm text-gray-800 dark:text-gray-100 font-bold truncate">{w.chapter}</div>
                              <div className="text-[10px] text-gray-500 dark:text-gray-400">
                                ≈{w.total} 題 · 可信度 {w.reliability === 'high' ? '高' : '中'}
                              </div>
                            </div>
                            <span className="text-sm font-extrabold text-rose-600 dark:text-rose-400">{w.accuracy}%</span>
                            {isViewingSelf && drill && onPracticeChapters && (
                              <button
                                type="button"
                                onClick={() => onPracticeChapters([drill.target], 15)}
                                title={`特訓 ${drill.label}`}
                                className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold shrink-0 transition"
                              >
                                特訓
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {coverageInfo.unpracticed.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700">
                    <div className="text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1.5">
                      未操練課題（{coverageInfo.unpracticed.length} 課）
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {coverageInfo.unpracticed.slice(0, 12).map(n => (
                        <button
                          key={n}
                          type="button"
                          disabled={!isViewingSelf || !onPracticeChapters}
                          onClick={() => onPracticeChapters?.([n], 10)}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition disabled:cursor-default"
                        >
                          Ch.{n}
                        </button>
                      ))}
                      {coverageInfo.unpracticed.length > 12 && (
                        <span className="text-[10px] text-gray-400 self-center px-1">+{coverageInfo.unpracticed.length - 12}</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 5. 成長曲線 */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4 mb-5">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h3 className="font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
              <i className="fas fa-chart-line text-indigo-500"></i>表現成長曲線
            </h3>
            <div className="flex gap-1">
              {[7, 30].map(d => (
                <button key={d} onClick={() => setTimeRange(d)}
                  className={`px-3 py-1 text-xs rounded-lg font-bold transition ${
                    timeRange === d
                      ? 'bg-indigo-600 text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-slate-600'
                  }`}>
                  過去 {d} 天
                </button>
              ))}
            </div>
          </div>
          <LineChart data={growthData} />
          <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-2 text-center">
            💡 每個資料點顯示當日最佳表現，懸停可查看當日正確率與練習次數
          </p>
        </div>

        <button onClick={onBack} className="w-full bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-gray-200 font-bold py-3 rounded-2xl transition-colors">
          <i className="fas fa-arrow-left mr-2"></i>返回主頁
        </button>
      </div>
    </div>
  );
}

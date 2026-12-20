function resolveOptions(q) {
  if (!q) return [];
  const opts = Array.isArray(q.options) ? q.options.slice() : [];
  // Keep original indexes intact for image-only and non-contiguous options.
  for (let i = 0; i < 8; i++) {
    const value = opts[i] ?? q[`opt_${i}`];
    if (String(value ?? '').trim() || q[`opt_${i}_img`]) opts[i] = value ?? '';
  }
  return opts;
}

function resolveCorrectIndex(raw) {
  if (raw == null || !String(raw).trim()) return null;
  const n = Number(raw);
  if (!isNaN(n)) return n;
  const letter = String(raw).trim().toUpperCase();
  const idx = ['A','B','C','D','E','F'].indexOf(letter);
  return idx >= 0 ? idx : null;
}

/* 🆕 檢查題目物件是否包含答題所需的關鍵欄位
 * 回傳 true 代表資料完整，可用於答題與結算 */
function isQuestionComplete(q) {
  if (!q || typeof q !== 'object') return false;
  const opts = resolveOptions(q);
  if (opts.filter((v,i) => String(v ?? '').trim() || q['opt_' + i + '_img']).length < 2) return false;
  // Only index-based questions can be graded by FlashCard.
  const ci = resolveCorrectIndex(q.correctIndex);
  return Number.isInteger(ci) && ci >= 0 && ci < opts.length && !!(String(opts[ci] ?? '').trim() || q['opt_' + ci + '_img']);
}

const ReviewItem = memo(function ReviewItem({ idx, res, onCards, isExpanded, onToggle, imgRefreshKey = 0 }) {
  const qData = res.detail;
  const isRight = res.isCorrect;

  const cIdx = resolveCorrectIndex(qData.correctIndex);
  const resolvedOptions = resolveOptions(qData);

  // 🆕 預設提示改為更明確的訊息，方便診斷
  let correctAnsRawText = "⚠️ 題目資料殘缺，無法顯示正確答案";
  let correctAnsImg = null;

  if (cIdx !== null && resolvedOptions.length > 0 && resolvedOptions[cIdx] !== undefined && resolvedOptions[cIdx] !== null) {
    const raw = resolvedOptions[cIdx];
    const txt = String(raw).trim() ? String(raw) : "圖片選項";
    correctAnsRawText = `${String.fromCharCode(65 + (res.displayOrder?.indexOf(cIdx) ?? cIdx))}. ${txt}`;
    correctAnsImg = qData[`opt_${cIdx}_img`];
  } else if (qData.answer !== undefined && qData.answer !== null && String(qData.answer).trim()) {
    correctAnsRawText = String(qData.answer).trim();
  } else if (cIdx !== null && resolvedOptions.length > 0) {
    correctAnsRawText = `${String.fromCharCode(65 + (res.displayOrder?.indexOf(cIdx) ?? cIdx))}. 圖片選項`;
    correctAnsImg = qData[`opt_${cIdx}_img`];
  } else {
    // 🆕 開發環境下印出診斷訊息
    if (typeof console !== 'undefined') {
      console.warn('[ReviewItem] 題目資料殘缺:', {
        hasCorrectIndex: 'correctIndex' in qData,
        correctIndex: qData.correctIndex,
        hasAnswer: 'answer' in qData,
        answer: qData.answer,
        optionsCount: resolvedOptions.length,
        allKeys: Object.keys(qData)
      });
    }
  }

  let userOptText = res.userAnswer || "";
  const userOptImg = res.userSelectedIndex !== undefined && res.userSelectedIndex !== null
    ? qData[`opt_${res.userSelectedIndex}_img`]
    : null;
  if (res.userSelectedIndex !== undefined && res.userSelectedIndex !== null) {
    const letter = String.fromCharCode(65 + (res.displayOrder?.indexOf(res.userSelectedIndex) ?? res.userSelectedIndex));
    const raw = String(userOptText);
    userOptText = `${letter}. ${raw.trim() ? raw : "圖片選項"}`;
  } else {
    userOptText = userOptText || "未作答/跳題";
  }

  return (
    <div className={`${isRight ? 'bg-green-50/30 dark:bg-green-900/10' : 'bg-red-50/30 dark:bg-red-900/10'}`}>
      <button type="button" aria-expanded={isExpanded} onClick={onToggle} className="w-full p-4 flex items-start gap-3 hover:bg-black/5 dark:hover:bg-white/5 transition-colors text-left">
        <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold mt-0.5 flex-shrink-0 ${
          isRight ? 'bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-400' : 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-400'}`}>
          {idx + 1}
        </span>
        <div className="flex-1 overflow-hidden min-w-0">
          <p className="text-gray-800 dark:text-gray-100 font-medium pr-2 break-words whitespace-pre-line">
            {formatText(qData.title || qData.question)}
            {questionConcept(qData).key && <small className="block mt-1">{questionConcept(qData).label}</small>}
            {confidenceLabel(res) && <strong className="ink-tag">{confidenceLabel(res)}</strong>}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <i className={`fas ${isRight ? 'fa-check-circle text-green-500 dark:text-green-400' : 'fa-times-circle text-red-500 dark:text-red-400'} text-lg`}></i>
          <i className={`fas fa-chevron-down text-gray-400 dark:text-gray-500 text-sm transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}></i>
        </div>
      </button>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }} className="overflow-hidden">
            <div className="px-4 pb-4">
              {qData.question_img && (
                <div className="mb-3 flex justify-start">
                  <LoadingImage
                    src={qData.question_img}
                    className="max-h-32 object-contain rounded border border-gray-200 dark:border-gray-700 shadow-sm bg-white dark:bg-gray-100 p-1"
                    alt="題目圖片"
                    minHeight="min-h-[80px]"
                    refreshKey={imgRefreshKey}
                  />
                </div>
              )}

              <div className="text-sm mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className={`p-3 rounded-lg border ${isRight
                  ? 'border-green-300 dark:border-green-700 bg-green-50 dark:bg-green-900/30 text-green-800 dark:text-green-300'
                  : 'border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-900/30 text-red-800 dark:text-red-300'}`}>
                  <span className="text-xs opacity-70 block mb-1">你的選擇:</span>
                  <div className="flex flex-col">
                    <span className="font-medium whitespace-pre-line break-words">
                      {formatText(userOptText)}
                      {isRight ? <i className="fas fa-check-circle text-green-500 dark:text-green-400 ml-1.5"></i> : <i className="fas fa-times-circle text-red-500 dark:text-red-400 ml-1.5"></i>}
                    </span>
                    {userOptImg && (
                      <div className="mt-2">
                        <LoadingImage
                          src={userOptImg}
                          className="max-h-20 object-contain rounded bg-white dark:bg-gray-100 p-1 shadow-sm border border-gray-100 dark:border-gray-700"
                          alt="玩家選擇的圖片"
                          minHeight="min-h-[60px]"
                          refreshKey={imgRefreshKey}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {!isRight && (
                  <div className="p-3 rounded-lg border border-indigo-200 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-800 dark:text-indigo-300">
                    <span className="text-xs opacity-70 block mb-1">正確答案:</span>
                    <div className="flex flex-col">
                      <span className="font-medium whitespace-pre-line break-words">
                        {formatText(correctAnsRawText)}
                      </span>
                      {correctAnsImg && (
                        <div className="mt-2">
                          <LoadingImage
                            src={correctAnsImg}
                            className="max-h-20 object-contain rounded bg-white dark:bg-gray-100 p-1 shadow-sm border border-gray-100 dark:border-gray-700"
                            alt="正確答案圖片"
                            minHeight="min-h-[60px]"
                            refreshKey={imgRefreshKey}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {qData.hint && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-3 flex items-start bg-gray-50 dark:bg-gray-700/50 p-2 rounded border border-gray-100 dark:border-gray-700">
                  <i className="fas fa-info-circle mt-0.5 mr-1.5 text-indigo-400 dark:text-indigo-300"></i>
                  <span className="whitespace-pre-line break-words">{formatText(qData.hint)}</span>
                </p>
              )}

              {!isRight && <OptionFeedback question={qData} index={res.userSelectedIndex} />}
              {chapterSettings(qData.category) && <button className="ink-action" onClick={() => onCards(qData.category)}>
                溫習 {qData.category} 閃卡
              </button>}
              {(qData.explanation || qData.explanation_img) && (
                <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-900/30 border border-blue-100 dark:border-blue-800 rounded-lg shadow-sm">
                  <span className="text-xs font-bold text-blue-700 dark:text-blue-300 block mb-1">
                    <i className="fas fa-lightbulb text-yellow-500 dark:text-yellow-400 mr-1.5"></i>詳細解釋：
                  </span>
                  {qData.explanation && (
                    <p className="text-sm text-gray-700 dark:text-gray-200 whitespace-pre-wrap leading-relaxed break-words">
                      {formatText(qData.explanation)}
                    </p>
                  )}
                  {qData.explanation_img && (
                    <div className="mt-2">
                      <LoadingImage
                        src={qData.explanation_img}
                        className="max-h-40 object-contain rounded border border-blue-200 dark:border-blue-800 bg-white dark:bg-gray-100 p-1"
                        alt="解釋圖片"
                        minHeight="min-h-[100px]"
                        refreshKey={imgRefreshKey}
                      />
                    </div>
                  )}
                </div>
              )}

              {(() => {
                const sims = getSimulationsForCategory(qData.category);
                if (!sims.length) return null;
                return (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 mr-1">
                      <i className="fas fa-flask mr-1"></i>相關互動模擬：
                    </span>
                    {sims.map((sim) => (
                      <a
                        key={sim.path}
                        href={encodeURI(sim.path)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition"
                      >
                        <span>{sim.title}</span>
                        <i className="fas fa-arrow-up-right-from-square text-[10px]"></i>
                      </a>
                    ))}
                  </div>
                );
              })()}
              <QuestionReport question={qData} mode={res.mode || "practice"} selectedIndex={res.userSelectedIndex}/>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

function ResultScreen({ results, pool, onSimilar, onCards, invalidCount = 0, onRestart, totalTime, leaderboardData, userName, loadingRank, debugInfo, isGuest, pendingSubmitCount, scope, isWrongBookMode, wrongBookRemovedCount, wrongBookCoinsEarned = 0, currentRunSubmittedAt, isDailyPlan, dailyRewardStatus, cheatReport = null }) {
  const [showDebug, setShowDebug] = useState(false);
  const [expanded, setExpanded] = useState(new Set());
  const [imgRefreshKey, setImgRefreshKey] = useState(0);
  const [isImgRefreshSpinning, setIsImgRefreshSpinning] = useState(false);

  const handleRefreshAllImages = useCallback(() => {
    setImgRefreshKey(k => k + 1);
    setIsImgRefreshSpinning(true);
    setTimeout(() => setIsImgRefreshSpinning(false), 600);
  }, []);

  const toggleItem = useCallback((idx) => {
    setExpanded(prev => {
      const s = new Set(prev);
      if (s.has(idx)) s.delete(idx); else s.add(idx);
      return s;
    });
  }, []);

  const correctCount = useMemo(() => results.filter(r => r.isCorrect).length, [results]);
  const percentage   = results.length ? Math.round((correctCount / results.length) * 100) : 0;
  const isRecorded   = userName && !isGuest && userName !== "訪客 (未登入)" && !isWrongBookMode;

  const { daily, weeklyRank, currentStreak } = useMemo(() => {
  const todayStr = getHKDateString();
  const yest = new Date(); yest.setDate(yest.getDate() - 1);
  const yesterdayStr = getHKDateString(yest);
  const safeName = userName ? userName.trim() : "Guest";

  const currentRunRecord = isRecorded && currentRunSubmittedAt ? (() => {
    const total = results.length;
    const bp = calculateBattlePoint(correctCount, total, totalTime, scope || '');
    return { name: safeName, acc: percentage, time: totalTime, score: correctCount, total, scope: scope || '', battlePoint: bp };
  })() : null;

  let myStreak = 1;
  const me = findUser(leaderboardData, safeName);
  if (me) {
    const lastStr = safeDateStr(me.lastLogin);
    if (lastStr === todayStr)         myStreak = me.storedStreak;
    else if (lastStr === yesterdayStr) myStreak = me.storedStreak + 1;
    else                               myStreak = 1;
  }

  // 🆕 [H2 修復] 把 currentRunSubmittedAt 一併傳入,讓週榜可以精準去重
  const { daily, weeklyRank } = computeRankings(
    leaderboardData,
    safeName,
    currentRunRecord,
    currentRunSubmittedAt
  );

  return { daily, weeklyRank, currentStreak: myStreak };
}, [leaderboardData, userName, percentage, totalTime, isRecorded, results, scope, correctCount, currentRunSubmittedAt]);

  return (
    <div className="w-full max-w-4xl px-4 pb-20 relative">
      <div className="glass-panel p-8 rounded-2xl shadow-xl text-center">

        <button onClick={() => setShowDebug(!showDebug)}
          className="absolute bottom-4 right-4 text-xs text-gray-300 dark:text-gray-600 hover:text-gray-500 dark:hover:text-gray-400" title="數據診斷">
          <i className="fas fa-bug"></i>
        </button>
        {showDebug && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowDebug(false)}>
            <div className="bg-white dark:bg-gray-800 p-6 rounded-xl max-w-2xl w-full max-h-[80vh] overflow-auto text-left border border-gray-200 dark:border-gray-700" onClick={e => e.stopPropagation()}>
              <h3 className="font-bold text-red-600 dark:text-red-400 mb-2">數據診斷報告</h3>
              <pre className="text-xs bg-gray-100 dark:bg-gray-900 dark:text-gray-200 p-4 rounded overflow-x-auto">
                {JSON.stringify({
                  frontendDate: getHKDateString(),
                  userName, hasLeaderboardData: !!leaderboardData,
                  streak: currentStreak, currentRankList: daily,
                  pendingSubmitCount, isWrongBookMode,
                  debugInfo
                }, null, 2)}
              </pre>
              <button onClick={() => setShowDebug(false)} className="mt-4 bg-slate-500 dark:bg-slate-600 hover:bg-slate-600 dark:hover:bg-slate-500 text-white px-4 py-2 rounded">關閉</button>
            </div>
          </div>
        )}

        <div className="mb-8">
          {isWrongBookMode ? (
            <>
              <div className="inline-block p-4 rounded-full bg-red-100 dark:bg-red-900/50 mb-4">
                <i className="fas fa-book-bookmark text-4xl text-red-600 dark:text-red-400"></i>
              </div>
              <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-2">錯題簿複習完成！</h2>
              {wrongBookRemovedCount > 0 && (
                <div className="bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 rounded-lg p-4 mt-4 mb-4 text-green-700 dark:text-green-300">
                  <i className="fas fa-trophy mr-2"></i>
                  太棒了！本次有 <span className="font-bold text-lg">{wrongBookRemovedCount}</span> 題已完全掌握，從錯題簿移除！（額外 +{wrongBookRemovedCount * 5} 金幣）
                </div>
              )}
              {wrongBookCoinsEarned > 0 && (
                <div className="bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 rounded-lg p-3 mt-3 mb-3 text-amber-800 dark:text-amber-200 text-sm font-bold">
                  🪙 本次錯題複習共獲得 <span className="text-lg font-extrabold">{wrongBookCoinsEarned}</span> 金幣（答對每題 +1 金幣，移除錯題每題額外 +5 金幣）
                </div>
              )}
              <p className="text-gray-600 dark:text-gray-300 text-sm mt-2">
                💡 錯題簿模式不計入排行榜與經驗值，專注練習你的弱點！
              </p>
            </>
          ) : (
            <>
              <div className="inline-block p-4 rounded-full bg-yellow-100 dark:bg-yellow-900/50 mb-4">
                <i className="fas fa-trophy text-4xl text-yellow-600 dark:text-yellow-400"></i>
              </div>
              <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-2">{isDailyPlan ? '個人化溫習結果' : '練習完成！'}</h2>
              {cheatReport?.isSuspicious ? (
                <div role="alert" className="bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 rounded-xl p-3 mt-3 mb-4 text-left text-sm text-rose-800 dark:text-rose-200">
                  <div className="font-bold mb-1">🚫 本次練習未記入成績、金幣及排行榜</div>
                  <ul className="list-disc pl-5 text-xs space-y-0.5">
                    {cheatReport.reasons.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </div>
              ) : (
                <>
                  {dailyRewardStatus && <DailyRewardNotice status={dailyRewardStatus} />}

                  {pendingSubmitCount > 0 && isRecorded && (
                    <div className="bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 rounded-lg p-3 mt-4 mb-4 text-sm text-amber-700 dark:text-amber-300">
                      <i className="fas fa-cloud-arrow-up mr-1"></i>
                      目前有 {pendingSubmitCount} 筆成績正在等待網路恢復後自動上傳…
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {invalidCount > 0 && <p className="mb-3 text-sm">已剔除 {invalidCount} 題資料異常的題目。</p>}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="p-4 bg-orange-50 dark:bg-orange-900/20 rounded-xl border border-orange-100 dark:border-orange-800">
              <div className="text-orange-500 dark:text-orange-400 text-sm mb-1">連續登錄</div>
              <div className="text-2xl font-bold text-orange-600 dark:text-orange-300 flex items-center justify-center gap-1">
                <i className="fas fa-fire text-lg"></i> {currentStreak} <span className="text-sm">天</span>
              </div>
            </div>
            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 rounded-xl border border-gray-100 dark:border-gray-700">
              <div className="text-gray-500 dark:text-gray-400 text-sm mb-1">得分</div>
              <div className="text-2xl font-bold text-indigo-600 dark:text-indigo-400">{correctCount}/{results.length}</div>
            </div>
            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 rounded-xl border border-gray-100 dark:border-gray-700">
              <div className="text-gray-500 dark:text-gray-400 text-sm mb-1">準確率</div>
              <div className={`text-2xl font-bold ${percentage >= 80 ? 'text-green-500 dark:text-green-400' : percentage >= 60 ? 'text-yellow-500 dark:text-yellow-400' : 'text-red-500 dark:text-red-400'}`}>
                {percentage}%
              </div>
            </div>
            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 rounded-xl border border-gray-100 dark:border-gray-700">
              <div className="text-gray-500 dark:text-gray-400 text-sm mb-1">用時</div>
              <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">{formatTime(totalTime)}</div>
            </div>
          </div>
        </div>

        <ReviewActions results={results} pool={pool} onSimilar={onSimilar} />
        <div className="mb-8 text-left bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="bg-indigo-50 dark:bg-indigo-900/30 px-4 py-3 border-b border-indigo-100 dark:border-indigo-800 flex items-center justify-between">
            <div className="flex items-center">
              <i className="fas fa-clipboard-check text-indigo-600 dark:text-indigo-400 mr-2"></i>
              <h3 className="font-bold text-gray-800 dark:text-gray-100">答題檢討</h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500 dark:text-gray-400">點擊題目查看詳解</span>
              <button
                onClick={handleRefreshAllImages}
                title="重新載入所有圖片"
                className="text-xs bg-white dark:bg-gray-800 border border-indigo-200 dark:border-indigo-700 text-indigo-600 dark:text-indigo-300 px-2 py-1 rounded hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors flex items-center gap-1">
                <i className={`fas fa-sync-alt ${isImgRefreshSpinning ? 'spin-once' : ''}`}></i>
                <span className="hidden sm:inline">刷新圖片</span>
              </button>
              <button
                onClick={() => setExpanded(expanded.size === results.length ? new Set() : new Set(results.map((_, i) => i)))}
                className="text-xs bg-white dark:bg-gray-800 border border-indigo-200 dark:border-indigo-700 text-indigo-600 dark:text-indigo-300 px-2 py-1 rounded hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors">
                {expanded.size === results.length ? '全部收起' : '全部展開'}
              </button>
            </div>
          </div>

          <div className="divide-y divide-gray-100 dark:divide-gray-700 max-h-[500px] overflow-y-auto custom-scrollbar">
            {results.map((res, idx) => <ReviewItem key={idx} onCards={onCards} idx={idx} res={res} isExpanded={expanded.has(idx)} onToggle={() => toggleItem(idx)} imgRefreshKey={imgRefreshKey} />)}
          </div>
        </div>

        {isRecorded && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8 text-left">
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden shadow-sm">
              <div className="bg-gradient-to-r from-indigo-600 to-purple-600 dark:from-indigo-700 dark:to-purple-700 text-white p-3 font-bold flex justify-between items-center">
                <span>📅 每日最強 (20題MCQ)</span>
                <span className="text-xs opacity-75">取最佳成績</span>
              </div>
              <div className="p-2 max-h-60 overflow-y-auto custom-scrollbar">
                <LeaderboardTable rows={daily} type="daily" currentUserName={userName} emptyMsg="還沒有數據，快來搶第一！" />
              </div>
            </div>
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden shadow-sm">
              <div className="bg-gradient-to-r from-purple-600 to-indigo-600 dark:from-purple-700 dark:to-indigo-700 text-white p-3 font-bold flex justify-between items-center">
                <span>⚡ 本週最強</span>
                <span className="text-xs opacity-75">本週累積答對（全模式）</span>
              </div>
              {loadingRank && weeklyRank.length === 0
                ? <div className="p-4 text-center text-gray-500 dark:text-gray-400"><i className="fas fa-spinner fa-spin mr-1"></i>連線中...</div>
                : <div className="p-2 max-h-60 overflow-y-auto custom-scrollbar"><LeaderboardTable rows={weeklyRank} type="weekly" currentUserName={userName} emptyMsg="本週無數據" /></div>
              }
            </div>
          </div>
        )}

        <button onClick={onRestart} className="bg-indigo-600 dark:bg-indigo-700 hover:bg-indigo-700 dark:hover:bg-indigo-600 text-white font-bold py-3 px-8 rounded-xl shadow transition-colors">
          {isWrongBookMode || isDailyPlan ? '回到主頁' : '再來一局'}
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * 【區塊 7】SCREEN COMPONENTS
 * ============================================================================ */

function StartScreen({
  onStart, leaderboardData, userName, setUserName,
  isGuest, setIsGuest, onShowShop, onShowLeaderboard,
  onShowFlipped, onShowSimulation, onShowReflection,
  onShowStats, onShowTeacherStats,
  settings, setSettings, mcqCount, questionLoadError, onReloadQuestions,
  myAssignments, onStartAssignment, onShowAssignmentAdmin,
  cumulativeCorrect, onShowWrongBook, wrongBookCount,
  dailyQuestStats, onClaimQuest, isAdminUnlocked,
  profileLoading = false, profileError = null, onRetryProfile
}) {
  const user = useMemo(() => findUser(leaderboardData, userName), [leaderboardData, userName]);
  const levelInfo = getLevelInfo(user?.totalQuestions || 0);
  const isSignedInProfile = !!userName && userName !== "訪客 (未登入)";
  const isProfileLoading = isSignedInProfile && !leaderboardData && (profileLoading || !profileError);
  const isProfileError = isSignedInProfile && !!profileError;
  const isProfileMissing = isSignedInProfile && !isProfileLoading && !isProfileError && !!leaderboardData && !user;
  const profileNeedsLogin = isSignedInProfile && !!profileError?.authRequired;
  const isTeacherUser = isTeacher(userName);
  const canAccessAdmin = isTeacherUser || isAdminUnlocked;   // 🆕 老師 或 已解鎖管理員

  const canShowStats = userName && userName !== "訪客 (未登入)";

  const currentStreak = useMemo(() => {
    if (!user) return 0;
    const todayStr = getHKDateString();
    const yest = new Date(); yest.setDate(yest.getDate() - 1);
    return calculateActiveStreak(user, todayStr, getHKDateString(yest));
  }, [user]);

  useGoogleSignIn(userName, setUserName, profileNeedsLogin);

  const signOut = () => {
    window.google?.accounts?.id?.disableAutoSelect();
    api.clearGoogleCredential();
    setUserName("");
  };

  const toggleChapter = useCallback((num) => {
    setSettings(prev => ({
      ...prev,
      selectedChapters: prev.selectedChapters.includes(num)
        ? prev.selectedChapters.filter(c => c !== num)
        : [...prev.selectedChapters, num].sort((a, b) => a - b)
    }));
  }, [setSettings]);

  const toggleElective = useCallback((code) => {
    setSettings(prev => ({
      ...prev,
      selectedElectives: prev.selectedElectives.includes(code)
        ? prev.selectedElectives.filter(c => c !== code)
        : [...prev.selectedElectives, code].sort()
    }));
  }, [setSettings]);

  const isCoreValid     = !settings.enableCore     || settings.selectedChapters.length >= 1;
  const isElectiveValid = !settings.enableElective || (settings.selectedElectives && settings.selectedElectives.length >= 1);
  const isAnyMode       = settings.enableCore || settings.enableElective;
  const questionPoolReady = mcqCount > 0;
  const canStart        = userName && isAnyMode && isCoreValid && isElectiveValid && questionPoolReady;

  const startBtnText = !userName ? "請先驗證學生身分"
    : questionLoadError ? "題庫載入失敗，請重試"
    : !questionPoolReady ? "題庫載入中..."
    : !isAnyMode ? "請選擇至少一種模式"
    : !isCoreValid ? "核心課題需選至少1課"
    : !isElectiveValid ? "選修單元需選至少1個"
    : `開始練習 (${CONFIG.QUESTIONS_PER_SESSION}題)`;

  return (
    <div className="study-home w-full max-w-6xl px-3 sm:px-5 lg:px-6">
      <div className="glass-panel w-full p-4 pb-6 sm:p-6 sm:pb-7 lg:p-7 rounded-3xl shadow-2xl max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain custom-scrollbar">
        <div className="flex items-center gap-3 mb-5 pb-4 border-b border-gray-200/70 dark:border-gray-700">
          <div className="rounded-2xl bg-indigo-100 dark:bg-indigo-900/50 overflow-hidden shadow-md border-2 border-white dark:border-gray-800 w-12 h-12 flex-shrink-0">
            <LoadingImage
              src="https://i.imgur.com/wZLVI47.jpeg"
              alt="Logo"
              className="w-12 h-12 object-cover"
              minHeight="min-h-[48px]"
            />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-800 dark:text-gray-100 leading-tight">軒軒和你溫Bio</h1>
            <p className="text-gray-500 dark:text-gray-400 text-sm mt-1">DSE Biology · 練習、錯題與互動學習</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-5" aria-label="其他學習工具">
          <button type="button" onClick={onShowFlipped} aria-label="反轉課堂" className="aspect-square min-h-0 p-2 sm:aspect-auto sm:min-h-16 sm:p-3 rounded-2xl text-center sm:text-left border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 active:scale-[0.99] transition flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1.5 sm:gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
            <span className="w-10 h-10 sm:w-11 sm:h-11 flex-shrink-0 rounded-xl bg-indigo-600 text-white flex items-center justify-center text-xl" aria-hidden="true">🎬</span>
            <span><span className="block text-[11px] leading-tight sm:text-base font-bold text-gray-800 dark:text-gray-100">反轉課堂</span><span className="hidden sm:block text-xs text-gray-500 dark:text-gray-400">影片與預習</span></span>
          </button>
          <button type="button" onClick={onShowSimulation} aria-label="互動模擬" className="aspect-square min-h-0 p-2 sm:aspect-auto sm:min-h-16 sm:p-3 rounded-2xl text-center sm:text-left border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 active:scale-[0.99] transition flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1.5 sm:gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
            <span className="w-10 h-10 sm:w-11 sm:h-11 flex-shrink-0 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-xl" aria-hidden="true">🎮</span>
            <span><span className="block text-[11px] leading-tight sm:text-base font-bold text-gray-800 dark:text-gray-100">互動模擬</span><span className="hidden sm:block text-xs text-gray-500 dark:text-gray-400">探索生物概念</span></span>
          </button>
          <button type="button" onClick={onShowReflection} aria-label="課堂學習心得" className="aspect-square min-h-0 p-2 sm:aspect-auto sm:min-h-16 sm:p-3 rounded-2xl text-center sm:text-left border border-sky-200 dark:border-sky-800 bg-sky-50/80 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/60 active:scale-[0.99] transition flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1.5 sm:gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500">
            <span className="w-10 h-10 sm:w-11 sm:h-11 flex-shrink-0 rounded-xl bg-sky-600 text-white flex items-center justify-center text-xl" aria-hidden="true">📝</span>
            <span><span className="block text-[11px] leading-tight sm:text-base font-bold text-gray-800 dark:text-gray-100">課堂學習心得</span><span className="hidden sm:block text-xs text-gray-500 dark:text-gray-400">LessonReflection</span></span>
          </button>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start">
          <div className="space-y-4">
        <div className="mb-0">
          <label className="block text-gray-700 dark:text-gray-300 text-sm font-bold mb-2">
            學生身分驗證 <span className="text-red-500">*</span>
          </label>

          {!userName ? (
            <div className="w-full">
              <div id="googleSignInDiv" className="w-full flex justify-center mt-1 min-h-11"></div>
              <div className="flex items-center justify-center space-x-2 my-4">
                <div className="h-px bg-gray-300 dark:bg-slate-500 flex-1"></div>
                <span className="text-gray-400 dark:text-gray-500 text-sm">或</span>
                <div className="h-px bg-gray-300 dark:bg-slate-500 flex-1"></div>
              </div>
              <button onClick={() => { setIsGuest(true); setUserName("訪客 (未登入)"); }}
                className="w-full min-h-11 py-2 px-4 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-gray-200 rounded-lg transition-colors border border-gray-300 dark:border-gray-600 flex justify-center items-center gap-2">
                <i className="fa-solid fa-user-secret"></i>
                不登入，以訪客身分開始 (不記錄成績)
              </button>
            </div>
          ) : (
            <>
              <UserProfileCard
                user={user}
                userName={userName}
                currentStreak={currentStreak}
                levelInfo={levelInfo}
                isLoading={isProfileLoading}
                isLoadError={isProfileError && !profileNeedsLogin}
                isMissingUser={isProfileMissing}
                isGuest={isGuest || userName === "訪客 (未登入)"}
                onRecover={profileNeedsLogin ? undefined : onRetryProfile}
                onLogout={signOut}
                onShowShop={onShowShop}
              />
              {profileNeedsLogin && (
                <div className="mt-3 text-center">
                  <p className="mb-2 text-sm text-gray-600 dark:text-gray-300">連接學校 Google 帳戶以同步進度。</p>
                  <div id="googleSignInDiv" className="flex justify-center min-h-11"></div>
                </div>
              )}
              {canAccessAdmin ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3" aria-label="教師工具">
                  <button onClick={onShowTeacherStats}
                    className="min-h-12 p-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white shadow-md transition flex items-center justify-center gap-2 text-sm font-bold">
                    <i className="fas fa-chalkboard-teacher"></i>
                    <span>教師儀表板</span>
                  </button>
                  <button onClick={onShowAssignmentAdmin}
                    className="min-h-12 p-3 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white shadow-md transition flex items-center justify-center gap-2 text-sm font-bold">
                    <i className="fas fa-paper-plane"></i>
                    <span>任務管理</span>
                    <i className="fas fa-clipboard-list"></i>
                  </button>
                </div>
              ) : !isGuest && dailyQuestStats ? (
                <DailyQuestPanel
                  stats={dailyQuestStats}
                  userName={userName}
                  isGuest={isGuest}
                  onClaim={onClaimQuest}
                />
              ) : null}
            </>
          )}
        </div>

        <button onClick={onStart} disabled={!canStart}
          className={`w-full min-h-14 font-bold py-3 px-5 rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 ${
            canStart
              ? 'bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white hover:scale-[1.01] active:scale-[0.98]'
              : 'bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed'
          }`}>
          <span>{startBtnText}</span>
          {canStart && <i className="fas fa-arrow-right"></i>}
          {!questionPoolReady && userName && !questionLoadError && <i className="fas fa-spinner fa-spin"></i>}
        </button>

        {/* 🆕 待辦任務卡（學生端） */}
        {userName && userName !== "訪客 (未登入)" && !isTeacherUser &&
          myAssignments && myAssignments.pending.length > 0 && (
          <div className="mb-2 p-2 rounded-xl border-2 border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20">
            <div className="flex items-center gap-2 mb-1">
              <i className="fas fa-bullhorn text-amber-600 dark:text-amber-400"></i>
              <span className="font-bold text-amber-700 dark:text-amber-300">
                當前任務
              </span>
              <span className="text-xs bg-amber-200 dark:bg-amber-800 text-amber-800 dark:text-amber-200 px-2 py-0.5 rounded-full font-bold">
                {myAssignments.pending.length} 份待完成
              </span>
            </div>
            <div className="space-y-2">
              {myAssignments.pending.map(a => (
                <button key={a.id} onClick={() => onStartAssignment(a)}
                  className="w-full text-left p-3 bg-white dark:bg-gray-800 rounded-lg border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-all hover:scale-[1.01] flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-gray-800 dark:text-gray-100 truncate">{a.title}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate" title={a.scope}>
  <i className="fas fa-book mr-1"></i>範圍：{formatScopeShort(a.scope, 3)} · {a.questionCount} 題
                      {a.dueDate && (
                        <span className="ml-2 text-red-500 dark:text-red-400">
                          <i className="fas fa-clock mr-0.5"></i>截止 {String(a.dueDate).slice(0, 10)}
                        </span>
                      )}
                    </div>
                  </div>
                  <i className="fas fa-arrow-right text-amber-500 ml-2"></i>
                </button>
              ))}
            </div>
            {myAssignments.submitted.length > 0 && (
              <div className="mt-2 pt-2 border-t border-amber-200 dark:border-amber-800 text-xs text-amber-700 dark:text-amber-400">
                <i className="fas fa-check-circle mr-1"></i>
                已完成 {myAssignments.submitted.length} 份任務
              </div>
            )}
          </div>
        )}

          </div>
          <div className="min-w-0">
            <div className="flex items-center justify-between mb-3">
              <div><h2 className="text-lg font-bold text-gray-800 dark:text-gray-100">設定今次練習</h2><p className="text-xs text-gray-500 dark:text-gray-400">選擇章節和題目範圍</p></div>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-indigo-50 dark:bg-indigo-900/40 px-3 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300"><i className="fas fa-sliders-h"></i> 練習設定</span>
            </div>
        <div className="grid gap-3 sm:grid-cols-2">

          <div className={`mb-3 border rounded-xl p-3 transition-all ${settings.enableCore ? 'bg-white dark:bg-gray-800 border-indigo-200 dark:border-indigo-700 shadow-sm' : 'bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700'}`}>
            <label className="flex items-center justify-between cursor-pointer mb-2">
              <div className="flex items-center space-x-2">
                <input type="checkbox" checked={settings.enableCore}
                  onChange={(e) => setSettings({ ...settings, enableCore: e.target.checked })}
                  className="w-5 h-5 text-indigo-600 rounded focus:ring-indigo-500 dark:bg-gray-700 dark:border-gray-600"/>
                <span className="font-bold text-gray-800 dark:text-gray-100">核心課題 (Core)</span>
              </div>
              <span className="text-xs bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 px-2 py-1 rounded-full">
                Ch.{CONFIG.CHAPTER_RANGE.start} - {CONFIG.CHAPTER_RANGE.end}
              </span>
            </label>

            <AnimatePresence>
              {settings.enableCore && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700">
                    <div className="flex justify-between items-center mb-3">
                      <span className={`text-xs ${settings.selectedChapters.length < 1 ? 'text-red-500 dark:text-red-400 font-bold' : 'text-gray-500 dark:text-gray-400'}`}>
                        已選: {settings.selectedChapters.length} 課 (最少1課)
                      </span>
                      <div className="space-x-2">
                        <button onClick={() => setSettings(p => ({...p, selectedChapters: [...ALL_CHAPTERS]}))} className="min-h-11 px-3 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 focus-visible:ring-2 focus-visible:ring-indigo-500">全選</button>
                        <span className="text-gray-300 dark:text-gray-600">|</span>
                        <button onClick={() => setSettings(p => ({...p, selectedChapters: []}))} className="min-h-11 px-3 rounded-lg text-xs font-semibold text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 focus-visible:ring-2 focus-visible:ring-indigo-500">清空</button>
                      </div>
                    </div>
                    <div className="grid grid-cols-5 gap-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                      {ALL_CHAPTERS.map(num => (
                        <button key={num} onClick={() => toggleChapter(num)}
                          className={`min-h-11 px-1 text-xs rounded-lg transition-all ${
                            settings.selectedChapters.includes(num)
                              ? 'bg-indigo-600 dark:bg-indigo-500 text-white shadow-md transform scale-105'
                              : 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-slate-500'
                          }`}>
                          Ch.{num}
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className={`mb-3 border rounded-xl p-3 transition-all ${settings.enableElective ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800 shadow-sm' : 'bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700'}`}>
            <label className="flex items-center justify-between cursor-pointer mb-2">
              <div className="flex items-center space-x-2">
                <input type="checkbox" checked={settings.enableElective}
                  onChange={(e) => setSettings({ ...settings, enableElective: e.target.checked })}
                  className="w-5 h-5 text-green-600 rounded focus:ring-green-500 dark:bg-gray-700 dark:border-gray-600"/>
                <span className="font-bold text-gray-800 dark:text-gray-100">選修單元 (Elective)</span>
              </div>
              <span className="text-xs bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300 px-2 py-1 rounded-full">
                {CONFIG.ELECTIVES.join(', ')}
              </span>
            </label>

            <AnimatePresence>
              {settings.enableElective && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="mt-3 pt-3 border-t border-green-200/50 dark:border-green-800/50">
                    <div className="flex justify-between items-center mb-3">
                      <span className={`text-xs ${settings.selectedElectives.length < 1 ? 'text-red-500 dark:text-red-400 font-bold' : 'text-gray-500 dark:text-gray-400'}`}>
                        已選: {settings.selectedElectives.length} 個 (最少1個)
                      </span>
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      {CONFIG.ELECTIVES.map(code => (
                        <button key={code} onClick={() => toggleElective(code)}
                          className={`min-h-11 text-sm py-2 px-4 rounded-lg transition-all font-medium ${
                            settings.selectedElectives.includes(code)
                              ? 'bg-green-600 dark:bg-green-500 text-white shadow-md transform scale-105'
                              : 'bg-white dark:bg-gray-800 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-400 hover:bg-green-100 dark:hover:bg-slate-600'
                          }`}>
                          {code}
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

          </div>
        </div>

        {questionLoadError && (
          <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-lg text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
            <span><i className="fas fa-exclamation-triangle mr-1"></i>題庫載入失敗：{questionLoadError}</span>
            <button onClick={onReloadQuestions}
              className="flex-shrink-0 px-3 py-1 bg-red-100 dark:bg-red-900/50 hover:bg-red-200 dark:hover:bg-red-800 text-red-700 dark:text-red-200 rounded-full font-medium border border-red-300 dark:border-red-700">
              <i className="fas fa-rotate-right mr-1"></i>重試
            </button>
          </div>
        )}

        <div className="mb-3 text-right px-1">
          <span className="text-xs text-gray-400 dark:text-gray-500">
            {mcqCount === 0 && !questionLoadError
              ? <><i className="fas fa-spinner fa-spin mr-1"></i>雲端題庫載入中...</>
              : mcqCount === 0 && questionLoadError
                ? <span className="text-red-500">題庫載入失敗</span>
                : `總題庫: ${mcqCount} 題`}
          </span>
        </div>

        <div className="space-y-2">
          

          <div className="grid grid-cols-3 gap-3">
            <button onClick={onShowLeaderboard}
              className="font-bold py-2.5 px-1 rounded-xl border-2 border-indigo-100 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-all flex items-center justify-center gap-1 text-sm">
              <i className="fas fa-trophy"></i>
              <span>排行榜</span>
            </button>
            {canShowStats ? (
              <button onClick={onShowStats}
                className="font-bold py-2.5 px-1 rounded-xl border-2 border-green-200 dark:border-green-800 text-green-600 dark:text-green-400 bg-green-50/50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/40 transition-all flex items-center justify-center gap-1 text-sm">
                <i className="fas fa-chart-line"></i>
                <span>統計</span>
              </button>
            ) : (
              <button disabled
                className="font-bold py-2.5 px-1 rounded-xl border-2 border-gray-100 dark:border-gray-700 text-gray-400 dark:text-gray-600 bg-gray-50 dark:bg-gray-800/50 text-sm flex items-center justify-center gap-1 cursor-not-allowed">
                <i className="fas fa-chart-line"></i>
                <span>統計</span>
              </button>
            )}
            {canShowStats && onShowWrongBook ? (
              <button onClick={onShowWrongBook}
                className="relative font-bold py-2.5 px-1 rounded-xl border-2 border-red-200 dark:border-red-800 text-red-500 dark:text-red-400 bg-red-50/50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/40 transition-all flex items-center justify-center gap-1 text-sm">
                <i className="fas fa-book-bookmark"></i>
                <span>錯題本</span>
                {wrongBookCount > 0 && (
                  <span className="bubble-pop absolute -top-1 -right-1 min-w-[18px] h-[18px] px-0.5 bg-red-500 text-white text-[10px] rounded-full flex items-center justify-center font-bold border-2 border-white dark:border-gray-800 shadow">
                    {wrongBookCount > 99 ? '99+' : wrongBookCount}
                  </span>
                )}
              </button>
            ) : (
              <button disabled
                className="font-bold py-2.5 px-1 rounded-xl border-2 border-gray-100 dark:border-gray-700 text-gray-400 dark:text-gray-600 bg-gray-50 dark:bg-gray-800/50 text-sm flex items-center justify-center gap-1 cursor-not-allowed">
                <i className="fas fa-book-bookmark"></i>
                <span>錯題本</span>
              </button>
            )}
          </div>



        </div>
      </div>

      <p className="text-center text-xs text-gray-400 dark:text-gray-600 mt-4 pb-2">
        ©  Hinhinstudywithyou. All Rights Reserved.
      </p>
    </div>
  );
}

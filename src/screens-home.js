/* ============================================================================
 * 【區塊 7】SCREEN COMPONENTS
 * ============================================================================ */

function QuestionScopeSelector({ settings, setSettings, chapters = ALL_CHAPTERS, electives = CONFIG.ELECTIVES }) {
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

  return (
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
                Ch.{chapters[0]} - {chapters.at(-1)}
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
                        <button type="button" onClick={() => setSettings(p => ({...p, selectedChapters: [...chapters]}))} className="min-h-11 px-3 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 focus-visible:ring-2 focus-visible:ring-indigo-500">全選</button>
                        <span className="text-gray-300 dark:text-gray-600">|</span>
                        <button type="button" onClick={() => setSettings(p => ({...p, selectedChapters: []}))} className="min-h-11 px-3 rounded-lg text-xs font-semibold text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 focus-visible:ring-2 focus-visible:ring-indigo-500">清空</button>
                      </div>
                    </div>
                    <div className="grid grid-cols-5 gap-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                      {chapters.map(num => (
                        <button type="button" key={num} aria-pressed={settings.selectedChapters.includes(num)} onClick={() => toggleChapter(num)}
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
                {electives.join(', ')}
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
                      {electives.map(code => (
                        <button type="button" key={code} aria-pressed={settings.selectedElectives.includes(code)} onClick={() => toggleElective(code)}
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
  );
}

function StartScreen({
  onStart, onQuickStart, onShowFlashcards, lastSavedScopeLabel = '',
  leaderboardData, userName, setUserName,
  isGuest, setIsGuest, onShowShop, onShowLeaderboard,
  onShowFlipped, onShowSimulation, onShowReflection,
  onShowStats, onShowTeacherStats,
  settings, setSettings, mcqCount, allScopedCount = 0, dseScopedCount = 0, questionLoadError, onReloadQuestions,
  myAssignments, onStartAssignment, onShowAssignmentAdmin,
  cumulativeCorrect, onShowWrongBook, wrongBookCount,
  isAdminUnlocked,
  onShowPetArena, profileLoading = false, profileError = null, onRetryProfile, petRoomDemo = false
}) {
  const [revisionMethod, setRevisionMethod] = React.useState(null); // null | 'flashcards' | 'mcq'
  const [fcDirection, setFcDirection] = React.useState(() => {
    try {
      return localStorage.getItem('bio_flashcard_dir_v1') || 'term-to-def';
    } catch (_) {
      return 'term-to-def';
    }
  });
  const selectFcDirection = useCallback((dir) => {
    setFcDirection(dir);
    try { localStorage.setItem('bio_flashcard_dir_v1', dir); } catch (_) {}
  }, []);
  React.useEffect(() => { setRevisionMethod(null); }, [userName]);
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
    if (!petRoomDemo) api.clearGoogleCredential();
    setUserName("");
  };

  const isCoreValid           = !settings.enableCore     || settings.selectedChapters.length >= 1;
  const isElectiveValid       = !settings.enableElective || (settings.selectedElectives && settings.selectedElectives.length >= 1);
  const isAnyMode             = settings.enableCore || settings.enableElective;
  const questionPoolReady     = mcqCount > 0;
  const canChooseScope        = !!userName && questionPoolReady && !questionLoadError;
  const isScopeSelectionValid = isAnyMode && isCoreValid && isElectiveValid;
  const hasDseQuestions       = !settings.dseOnly || dseScopedCount > 0;
  const canStartMcq           = canChooseScope && isScopeSelectionValid && hasDseQuestions;
  const canStartFlashcards    = !!userName && isScopeSelectionValid;
  const sessionQCount         = settings.count ?? CONFIG.QUESTIONS_PER_SESSION;

  const mcqStartBtnText = !userName ? "請先驗證學生身分"
    : questionLoadError ? "題庫載入失敗，請重試"
    : !questionPoolReady ? "題庫載入中..."
    : !isAnyMode ? "請選擇至少一種模式"
    : !isCoreValid ? "核心課題需選至少1課"
    : !isElectiveValid ? "選修單元需選至少1個"
    : !hasDseQuestions ? "所選範圍暫無 DSE 題目，請增加章節或切換全部題目"
    : `開始 ${settings.dseOnly ? 'DSE ' : ''}MC題目溫習（${settings.dseOnly ? Math.min(sessionQCount, dseScopedCount) : sessionQCount} 題）`;

  const fcStartBtnText = !userName ? "請先驗證學生身分"
    : !isAnyMode ? "請選擇至少一種模式"
    : !isCoreValid ? "核心課題需選至少1課"
    : !isElectiveValid ? "選修單元需選至少1個"
    : "開始 Flash card 關鍵字溫習（20 張／輪）";

  const isLoggedIn = Boolean(userName);

  return (
    <div className={`study-home w-full px-1 sm:px-3 lg:px-4 ${isLoggedIn ? 'max-w-6xl' : 'max-w-xl'}`}>
      {!isLoggedIn ? (
        <div className="glass-panel w-full p-5 sm:p-7 rounded-3xl shadow-xl border border-white/70 dark:border-slate-700/60 space-y-5">
          <div className="text-center space-y-1.5">
            <img
              src="https://i.imgur.com/wZLVI47.jpeg"
              referrerPolicy="no-referrer"
              alt="軒軒陪你溫Bio"
              className="w-16 h-16 rounded-2xl object-cover shadow-md mx-auto ring-2 ring-indigo-500/20"
            />
            <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 dark:text-white pt-1">軒軒陪你溫Bio</h1>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">登入學校 Google 帳戶以同步進度、錯題簿、寵物小家與對戰</p>
          </div>

          <div className="w-full">
            <div id="googleSignInDiv" className="w-full flex justify-center mt-1 min-h-11"></div>
            <div className="flex items-center justify-center space-x-2 my-4">
              <div className="h-px bg-gray-300 dark:bg-slate-600 flex-1"></div>
              <span className="text-gray-400 dark:text-gray-500 text-xs">或</span>
              <div className="h-px bg-gray-300 dark:bg-slate-600 flex-1"></div>
            </div>
            <button onClick={() => { setIsGuest(true); setUserName("訪客 (未登入)"); }}
              className="w-full min-h-11 py-2.5 px-4 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-200 rounded-xl font-semibold text-sm transition-colors border border-gray-300/80 dark:border-gray-600 flex justify-center items-center gap-2">
              <i className="fa-solid fa-user-secret"></i>
              不登入，以訪客身分開始（不記錄成績）
            </button>
          </div>

          <div className="flex items-center justify-between text-xs text-gray-400 dark:text-gray-500 pt-2 border-t border-gray-200/70 dark:border-slate-700/70">
            <span><i className="fas fa-paw mr-1 text-indigo-500"></i>登入後可使用溫馨小家與問答對戰</span>
            <span>{mcqCount > 0 ? `總題庫 ${mcqCount} 題` : '題庫載入中...'}</span>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
          {/* 🧩 Bento Left Column: Profile, Quick Start, Custom Scope, Assignments */}
          <div className="lg:col-span-7 space-y-4 min-w-0">
            <div className="glass-panel p-4 sm:p-5 rounded-3xl shadow-lg border border-white/70 dark:border-slate-700/60 space-y-3">
              <UserProfileCard
                user={user}
                userName={userName}
                currentStreak={currentStreak}
                levelInfo={levelInfo}
                isLoading={isProfileLoading}
                isLoadError={isProfileError && !profileNeedsLogin}
                isMissingUser={isProfileMissing}
                needsLogin={profileNeedsLogin}
                isGuest={isGuest || userName === "訪客 (未登入)"}
                onRecover={isProfileError && !profileNeedsLogin ? onRetryProfile : undefined}
                recoverLabel={profileNeedsLogin ? "重新登入" : "重試載入"}
                onLogout={signOut}
                onShowShop={onShowShop}
              />
              {profileNeedsLogin && (
                <div className="pt-1 text-center">
                  <div id="googleSignInDiv" className="flex justify-center min-h-11"></div>
                </div>
              )}
              {canAccessAdmin && (
                <div className="grid grid-cols-2 gap-2.5 pt-1" aria-label="教師工具">
                  <button onClick={onShowTeacherStats}
                    className="min-h-11 p-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white shadow-sm transition flex items-center justify-center gap-2 text-xs sm:text-sm font-bold">
                    <i className="fas fa-chalkboard-teacher"></i>
                    <span>教師儀表板</span>
                  </button>
                  <button onClick={onShowAssignmentAdmin}
                    className="min-h-11 p-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white shadow-sm transition flex items-center justify-center gap-2 text-xs sm:text-sm font-bold">
                    <i className="fas fa-paper-plane"></i>
                    <span>任務管理</span>
                  </button>
                </div>
              )}
            </div>

            {/* ⚡ One-Tap Quick Start: Step 1 Choose Method -> Step 2 Select Scope -> Start */}
            <div className="glass-panel p-3.5 sm:p-4 rounded-3xl shadow-lg border border-white/70 dark:border-slate-700/60 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center text-xs">
                    <i className="fas fa-bolt"></i>
                  </span>
                  <h2 className="text-sm font-extrabold text-gray-800 dark:text-gray-100">一鍵開始溫習</h2>
                </div>
                <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500">
                  {mcqCount === 0 && !questionLoadError
                    ? <><i className="fas fa-spinner fa-spin mr-1"></i>載入中...</>
                    : mcqCount === 0 && questionLoadError
                      ? <span className="text-red-500">載入失敗</span>
                      : `總題庫 ${mcqCount} 題`}
                </span>
              </div>

              {questionLoadError && (
                <div className="p-2.5 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
                  <span><i className="fas fa-exclamation-triangle mr-1"></i>題庫載入失敗：{questionLoadError}</span>
                  <button onClick={onReloadQuestions}
                    className="flex-shrink-0 px-2.5 py-1 bg-red-100 dark:bg-red-900/50 hover:bg-red-200 dark:hover:bg-red-800 text-red-700 dark:text-red-200 rounded-full font-bold border border-red-300 dark:border-red-700">
                    <i className="fas fa-rotate-right mr-1"></i>重試
                  </button>
                </div>
              )}

              {/* Step 1: Choose Revision Method */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-gray-500 dark:text-gray-400">
                  1. 選擇溫習方式
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {onShowFlashcards && (
                    <button
                      type="button"
                      disabled={!userName}
                      aria-pressed={revisionMethod === 'flashcards'}
                      aria-controls="practice-scope"
                      onClick={() => setRevisionMethod((m) => (m === 'flashcards' ? null : 'flashcards'))}
                      className={`p-3 rounded-2xl text-left border-2 transition-all active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-between gap-2.5 ${
                        revisionMethod === 'flashcards'
                          ? 'border-sky-500 dark:border-sky-400 bg-gradient-to-br from-sky-50 via-emerald-50/70 to-rose-50/70 dark:from-sky-950/60 dark:via-emerald-950/40 dark:to-rose-950/40 ring-2 ring-sky-400/30 shadow-md'
                          : 'border-amber-200/80 dark:border-slate-700 bg-gradient-to-br from-sky-50/70 via-emerald-50/50 to-rose-50/70 dark:from-slate-800/80 dark:to-slate-800/70 hover:border-sky-400 dark:hover:border-sky-500'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 shadow-sm border border-gray-200/70 dark:border-slate-600 flex items-center justify-center text-sky-600 dark:text-sky-300 shrink-0">
                          <i className="fas fa-layer-group text-sm"></i>
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-extrabold text-gray-800 dark:text-gray-100 truncate">
                            Flash card 關鍵字溫習
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                            <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
                              <span className="w-2 h-2 rounded-full bg-sky-500"></span>
                              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                              <span className="w-2 h-2 rounded-full bg-violet-500"></span>
                              <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                            </span>
                            <span className="truncate">Leitner 記憶法 · 20 張／輪</span>
                          </div>
                        </div>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        revisionMethod === 'flashcards'
                          ? 'bg-sky-600 text-white'
                          : 'bg-white/90 dark:bg-slate-700 text-gray-600 dark:text-gray-200 border border-gray-200/70 dark:border-slate-600'
                      }`}>
                        {revisionMethod === 'flashcards' ? '已選擇' : '選擇'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!userName}
                    aria-pressed={revisionMethod === 'mcq'}
                    aria-controls="practice-scope"
                    onClick={() => setRevisionMethod((m) => (m === 'mcq' ? null : 'mcq'))}
                    className={`p-3 rounded-2xl text-left border-2 transition-all active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-between gap-2.5 ${
                      revisionMethod === 'mcq'
                        ? 'border-indigo-500 dark:border-indigo-400 bg-gradient-to-br from-indigo-50 to-purple-50/80 dark:from-indigo-950/60 dark:to-purple-950/40 ring-2 ring-indigo-400/30 shadow-md'
                        : 'border-indigo-200/80 dark:border-slate-700 bg-indigo-50/60 dark:bg-slate-800/80 hover:border-indigo-400 dark:hover:border-indigo-500'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 shadow-sm border border-gray-200/70 dark:border-slate-600 flex items-center justify-center text-indigo-600 dark:text-indigo-300 shrink-0">
                        <i className="fas fa-list-check text-sm"></i>
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-extrabold text-gray-800 dark:text-gray-100 truncate">
                          MC題目溫習
                        </div>
                        <div className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                          DSE 選擇題 · 即時詳解
                        </div>
                      </div>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      revisionMethod === 'mcq'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white/90 dark:bg-slate-700 text-gray-600 dark:text-gray-200 border border-gray-200/70 dark:border-slate-600'
                    }`}>
                      {revisionMethod === 'mcq' ? '已選擇' : '選擇'}
                    </span>
                  </button>
                </div>
              </div>

              {!revisionMethod && (
                <p className="text-xs text-center text-gray-500 dark:text-gray-400 py-1">
                  點選上方溫習方式後，即可選擇章節範圍並開始溫習
                </p>
              )}

              {/* Step 2: Select Scope & Step 3: Start */}
              <section id="practice-scope" className="space-y-3 pt-2 border-t border-gray-200/70 dark:border-slate-700/70" hidden={!revisionMethod} aria-label="練習範圍">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-bold text-gray-700 dark:text-gray-200">
                    2. 選擇練習範圍
                  </h3>
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                    revisionMethod === 'flashcards'
                      ? 'bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-200'
                      : 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-200'
                  }`}>
                    {revisionMethod === 'flashcards' ? 'Flash card 關鍵字溫習' : 'MC題目溫習'}
                  </span>
                </div>

                <div className="min-w-0">
                  <QuestionScopeSelector settings={settings} setSettings={setSettings} />
                </div>

                {revisionMethod === 'mcq' && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-gray-600 dark:text-gray-300">題目類型：</span>
                        <button
                          type="button"
                          aria-pressed={!settings.dseOnly}
                          onClick={() => setSettings((p) => ({ ...p, dseOnly: false }))}
                          className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                            !settings.dseOnly
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                              : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700'
                          }`}
                        >
                          📚 全部題目{allScopedCount > 0 ? ` (${allScopedCount}題)` : ''}
                        </button>
                        <button
                          type="button"
                          aria-pressed={Boolean(settings.dseOnly)}
                          onClick={() => setSettings((p) => ({ ...p, dseOnly: true }))}
                          className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                            settings.dseOnly
                              ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                              : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700'
                          }`}
                        >
                          🎓 只做 DSE 題目 ({dseScopedCount}題)
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-gray-600 dark:text-gray-300">題數：</span>
                        {[10, 20].map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setSettings((p) => ({ ...p, count: cnt }))}
                            className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                              sessionQCount === cnt
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                                : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700'
                            }`}
                          >
                            {cnt} 題
                          </button>
                        ))}
                      </div>
                      {canShowStats && wrongBookCount > 0 && (
                        <button
                          type="button"
                          disabled={!canChooseScope}
                          onClick={() => onQuickStart?.('wrongSprint')}
                          className="px-3 py-1 rounded-lg text-xs font-bold border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition disabled:opacity-45"
                        >
                          🎯 直接溫習錯題 ({wrongBookCount}題)
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={onStart}
                      disabled={!canStartMcq}
                      className={`w-full min-h-12 font-bold py-3 px-5 rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 ${
                        canStartMcq
                          ? 'bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white hover:scale-[1.01] active:scale-[0.98]'
                          : 'bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                      }`}
                    >
                      <span>{mcqStartBtnText}</span>
                      {canStartMcq && <i className="fas fa-arrow-right"></i>}
                    </button>
                  </div>
                )}

                {revisionMethod === 'flashcards' && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-gray-600 dark:text-gray-300">題目類型：</span>
                        <button
                          type="button"
                          aria-pressed={!settings.dseOnly}
                          onClick={() => setSettings((p) => ({ ...p, dseOnly: false }))}
                          className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                            !settings.dseOnly
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                              : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700'
                          }`}
                        >
                          📚 全部題目{allScopedCount > 0 ? ` (${allScopedCount}題)` : ''}
                        </button>
                        <button
                          type="button"
                          aria-pressed={Boolean(settings.dseOnly)}
                          onClick={() => setSettings((p) => ({ ...p, dseOnly: true }))}
                          className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                            settings.dseOnly
                              ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                              : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700'
                          }`}
                        >
                          🎓 只做 DSE 題目 ({dseScopedCount}題)
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <span className="text-xs font-bold text-gray-600 dark:text-gray-300">翻卡方向：</span>
                      <div className="inline-flex flex-wrap gap-1.5">
                        {[
                          { id: 'term-to-def', label: '術語 → 解釋' },
                          { id: 'def-to-term', label: '解釋 → 術語' },
                          { id: 'mixed', label: '雙向混合' }
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => selectFcDirection(opt.id)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                              fcDirection === opt.id
                                ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                                : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 px-1 text-[11px] font-bold">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-200 border border-sky-200 dark:border-sky-800">
                        <span className="w-2 h-2 rounded-full bg-sky-500"></span>細胞與生命分子
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800">
                        <span className="w-2 h-2 rounded-full bg-emerald-500"></span>生物與環境
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-200 border border-violet-200 dark:border-violet-800">
                        <span className="w-2 h-2 rounded-full bg-violet-500"></span>遺傳與進化
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-800">
                        <span className="w-2 h-2 rounded-full bg-rose-500"></span>健康與疾病
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onShowFlashcards?.({ direction: fcDirection, autoStart: true })}
                      disabled={!canStartFlashcards}
                      className={`w-full min-h-12 font-bold py-3 px-5 rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 ${
                        canStartFlashcards
                          ? 'bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-700 hover:to-emerald-700 text-white hover:scale-[1.01] active:scale-[0.98]'
                          : 'bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                      }`}
                    >
                      <span>{fcStartBtnText}</span>
                      {canStartFlashcards && <i className="fas fa-arrow-right"></i>}
                    </button>
                  </div>
                )}
              </section>
            </div>

            {/* 🆕 待辦任務卡（學生端） */}
            {userName && userName !== "訪客 (未登入)" && !isTeacherUser &&
              myAssignments && myAssignments.pending.length > 0 && (
              <div className="glass-panel p-4 rounded-3xl border-2 border-amber-300 dark:border-amber-700 bg-amber-50/90 dark:bg-amber-900/20 shadow-md">
                <div className="flex items-center gap-2 mb-2.5">
                  <i className="fas fa-bullhorn text-amber-600 dark:text-amber-400"></i>
                  <span className="font-bold text-amber-800 dark:text-amber-300">當前任務</span>
                  <span className="text-xs bg-amber-200 dark:bg-amber-800 text-amber-800 dark:text-amber-200 px-2 py-0.5 rounded-full font-bold">
                    {myAssignments.pending.length} 份待完成
                  </span>
                </div>
                <div className="space-y-2">
                  {myAssignments.pending.map(a => (
                    <button key={a.id} onClick={() => onStartAssignment(a)}
                      className="w-full text-left p-3 bg-white dark:bg-gray-800 rounded-xl border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-all hover:scale-[1.01] flex items-center justify-between">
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

          {/* 🧩 Bento Right Column: Interactive Pet Room + Learning Shortcuts */}
          <div className="lg:col-span-5 space-y-4 min-w-0">
            <div className="glass-panel p-4 sm:p-5 rounded-3xl shadow-lg border border-white/70 dark:border-slate-700/60">
              {isSignedInProfile && !isGuest && !isProfileLoading && !isProfileError ? (
                <PetRoom key={userName} userName={userName} demo={petRoomDemo} profileLevel={levelInfo.level} onWalletChange={onRetryProfile} />
              ) : (
                <div className="rounded-2xl p-5 text-center bg-gradient-to-br from-indigo-50/90 to-purple-50/80 dark:from-slate-800/90 dark:to-indigo-950/50 border border-indigo-100 dark:border-slate-700 space-y-2.5">
                  <div className="text-3xl">🐾</div>
                  <h3 className="text-sm font-extrabold text-gray-800 dark:text-gray-100">溫馨小家 · 24 隻生物夥伴</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                    使用學校 Google 帳戶登入後，答題賺取金幣領養寵物、提升親密度，還能帶寵物參加「問答對戰」！
                  </p>
                </div>
              )}
            </div>

            <div className="glass-panel p-4 rounded-3xl shadow-lg border border-white/70 dark:border-slate-700/60">
              <div className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2.5 px-1">學習紀錄與工具</div>
              <div className="grid grid-cols-3 gap-2.5">
                <button onClick={onShowLeaderboard}
                  className="font-bold py-3 px-2 rounded-2xl border border-indigo-200/80 dark:border-indigo-800 text-indigo-600 dark:text-indigo-300 bg-indigo-50/60 dark:bg-indigo-950/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-all flex flex-col items-center justify-center gap-1 text-xs">
                  <i className="fas fa-trophy text-base"></i>
                  <span>排行榜</span>
                </button>
                {canShowStats ? (
                  <button onClick={onShowStats}
                    className="font-bold py-3 px-2 rounded-2xl border border-emerald-200/80 dark:border-emerald-800 text-emerald-600 dark:text-emerald-300 bg-emerald-50/60 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-all flex flex-col items-center justify-center gap-1 text-xs">
                    <i className="fas fa-chart-line text-base"></i>
                    <span>個人統計</span>
                  </button>
                ) : (
                  <button disabled
                    className="font-bold py-3 px-2 rounded-2xl border border-gray-200/70 dark:border-gray-700 text-gray-400 dark:text-gray-600 bg-gray-50/70 dark:bg-gray-800/50 text-xs flex flex-col items-center justify-center gap-1 cursor-not-allowed">
                    <i className="fas fa-chart-line text-base"></i>
                    <span>個人統計</span>
                  </button>
                )}
                {canShowStats && onShowWrongBook ? (
                  <button onClick={onShowWrongBook}
                    className="relative font-bold py-3 px-2 rounded-2xl border border-rose-200/80 dark:border-rose-800 text-rose-600 dark:text-rose-300 bg-rose-50/60 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-all flex flex-col items-center justify-center gap-1 text-xs">
                    <i className="fas fa-book-bookmark text-base"></i>
                    <span>錯題本</span>
                    {wrongBookCount > 0 && (
                      <span className="bubble-pop absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 bg-rose-500 text-white text-[10px] rounded-full flex items-center justify-center font-bold border-2 border-white dark:border-gray-800 shadow">
                        {wrongBookCount > 99 ? '99+' : wrongBookCount}
                      </span>
                    )}
                  </button>
                ) : (
                  <button disabled
                    className="font-bold py-3 px-2 rounded-2xl border border-gray-200/70 dark:border-gray-700 text-gray-400 dark:text-gray-600 bg-gray-50/70 dark:bg-gray-800/50 text-xs flex flex-col items-center justify-center gap-1 cursor-not-allowed">
                    <i className="fas fa-book-bookmark text-base"></i>
                    <span>錯題本</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <p className="text-center text-xs text-gray-400 dark:text-gray-600 mt-5 pb-2">
        © Hinhinstudywithyou. All Rights Reserved.
      </p>
    </div>
  );
}

const starterCatalog = [
  { name: '糯米', art: 'mochi', coat: '奶油白貓' },
  { name: '蜜柑', art: 'mikan', coat: '橘色虎斑' },
  { name: '黑芝麻', art: 'goma', coat: '紫黑貓' },
  { name: '櫻花', art: 'sakura', coat: '三花貓' },
  { name: '小空', art: 'sora', coat: '薄荷綠虎斑' },
  { name: '大福', art: 'daifuku', coat: '薰衣草紫貓' },
  { name: '紅豆', art: 'azuki', rightFacing: true, coat: '赤豆紅白貓' },
  { name: '雪花', art: 'yuki', rightFacing: true, coat: '冰藍單斑貓' },
  { name: '杏子', art: 'anzu', rightFacing: true, coat: '蜜桃斑點貓' },
  { name: '紫菫', art: 'sumire', rightFacing: true, coat: '靛紫背心貓' },
  { name: '黃豆粉', art: 'kinako', rightFacing: true, coat: '金黃虎斑貓' },
  { name: '波子汽水', art: 'ramune', rightFacing: true, coat: '汽水藍雙色貓' },
  { name: '茶茶', art: 'dog-chacha', dog: true, coat: '赤柴犬' },
  { name: '麻糬', art: 'dog-mallow', dog: true, coat: '黑棕垂耳狗' },
  { name: '曲奇', art: 'dog-cookie', dog: true, coat: '奶油斑點狗' },
  { name: '蜜桃', art: 'dog-peach', dog: true, coat: '金橘柯基' }
];
const petRoomCatalog = [
  ...starterCatalog,
  { name: '蜜糖', art: 'hamster-honey', species: '倉鼠', rightFacing: true, coat: '金黃倉鼠' },
  { name: '草莓', art: 'rabbit-berry', species: '兔', rightFacing: true, coat: '粉紅垂耳兔' },
  { name: '栗子', art: 'fox-chestnut', species: '狐狸', rightFacing: true, coat: '橘白小狐狸' },
  { name: '豆腐', art: 'dog-tofu', dog: true, rightFacing: true, coat: '雪白貴婦狗' },
  { name: '焦糖', art: 'otter-mochacream', species: '水獺', rightFacing: true, coat: '焦糖色水獺' },
  { name: '琥珀', art: 'snake-amber', species: '蛇', rightFacing: true, coat: '琥珀橙小蛇' },
  { name: '胡椒', art: 'raccoon-pepper', species: '浣熊', rightFacing: true, coat: '銀灰環尾浣熊' },
  { name: '雪球', art: 'penguin-snow', species: '企鵝', rightFacing: true, coat: '藍黑小企鵝' }
];

function mountCatRoomPreview(root, userName, requestRoom, onWalletChange, getProfileLevel = () => 1) {
  const foodCost = 40;
  const adoptionCost = 1500;
  const renameCardCost = 3000;
  const catalog = petRoomCatalog;
  const careActions = {
    pet: ['摸摸', '開心地搖尾巴！'],
    brush: ['梳毛', '梳完毛，舒服地伸了個懶腰。'],
    toy: ['玩玩具', '撲向玩具，玩得很開心！'],
    call: ['叫名字', '聽到名字，快步跑過來了。']
  };
  const surpriseReward = 10;
  const trophies = [
    [20, '初次結伴', '🥉'],
    [50, '默契夥伴', '🥈'],
    [100, '最佳拍檔', '🏆']
  ];
  const surpriseQuestions = [
    ['哪種細胞構造負責進行光合作用？', ['細胞核', '葉綠體', '核糖體'], 1],
    ['哪種血細胞主要負責運送氧氣？', ['紅血球', '白血球', '血小板'], 0],
    ['哪種物質是酵素的主要成分？', ['脂質', '澱粉', '蛋白質'], 2]
  ];
  let state;
  let cats;
  let collectionIndex;
  const pendingCare = [];
  let syncing = false;
  let buyPending = '';
  const reset = () => {
    cats = catalog.slice();
    collectionIndex = null;
    state = {
      day: 1, coins: 0, food: 0, answered: 0, reviewed: 0, fed: false, fedPets: [], bonds: [0],
      selected: 0, interactions: new Set(), surprise: null, surpriseUsed: false
    };
  };
  reset();

  const storageKey = userName && !requestRoom ? `bio_pet_teacher_preview_v1:${userName}` : null;
  const loginDay = () => {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Hong_Kong',
      year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date());
    const part = type => Number(parts.find(item => item.type === type).value);
    return Date.UTC(part('year'), part('month') - 1, part('day')) / 86400000;
  };
  const today = loginDay();
  let lastLoginDay = today;
  const advanceDays = days => {
    const missed = Math.max(0, days - 1);
    state.day += days;
    state.answered = 0;
    state.reviewed = 0;
    state.fed = false;
    state.fedPets = [];
    state.interactions.clear();
    state.surprise = null;
    state.surpriseUsed = false;
    if (missed) state.bonds = state.bonds.map(bond => Math.max(0, bond - 10 * missed));
    return missed ? `錯過 ${missed} 個香港日曆日，每隻寵物親密度扣減 ${10 * missed}（最低為 0）。` : '';
  };
  let welcomeMessage = '';
  if (storageKey) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      const orderedCats = saved?.order.map(art => catalog.find(cat => cat.art === art));
      if (orderedCats?.length >= starterCatalog.length && orderedCats.every(Boolean) &&
          new Set(orderedCats).size === orderedCats.length &&
          Number.isInteger(saved.lastLoginDay) && Array.isArray(saved.state.bonds) &&
          saved.state.bonds.length > 0 && saved.state.bonds.length <= orderedCats.length &&
          saved.state.bonds.every(bond => Number.isInteger(bond) && bond >= 0 && bond <= 100) &&
          Number.isInteger(saved.state.selected) && saved.state.selected >= 0 &&
          saved.state.selected < saved.state.bonds.length) {
        const interactions = new Set(saved.state.interactions);
        cats = [...orderedCats, ...catalog.filter(cat => !orderedCats.includes(cat))];
        const peakBonds = saved.state.peakBonds ?? saved.state.bonds.map((bond, i, bonds) =>
          i < bonds.length - 1 ? 100 : bond);
        state = { ...saved.state, interactions, peakBonds };
        if (today > saved.lastLoginDay) welcomeMessage = advanceDays(today - saved.lastLoginDay);
        lastLoginDay = Math.max(today, saved.lastLoginDay);
      }
    } catch {
      // Preview remains usable when browser storage is unavailable.
    }
  }
  const save = () => {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        lastLoginDay, order: cats.map(cat => cat.art),
        state: { ...state, interactions: [...state.interactions] }
      }));
    } catch {
      // Preview remains usable when browser storage is unavailable.
    }
  };

  const drawCat = cat => {
    const sprite = document.createElement('span');
    sprite.className = 'cat-preview-sprite';
    sprite.setAttribute('aria-hidden', 'true');
    sprite.style.backgroundImage = `url("src/cat-room-art/${cat.art}.png")`;
    return sprite;
  };

  const showBuyPending = () => {
    if (!buyPending) return;
    const buy = root.querySelector(`[data-action="${buyPending}"]`);
    if (!buy) return;
    buy.disabled = true;
    buy.setAttribute('aria-busy', 'true');
    buy.textContent = buyPending === 'buyrename' ? '正在購買改名卡…' : '正在購買食物…';
  };
  const syncStatus = () => buyPending === 'buyrename' ? '正在購買改名卡，請稍候…'
    : buyPending ? '正在購買食物，請稍候…' : pendingCare.length
    ? `正在處理互動，另有 ${pendingCare.length} 個等候中…`
    : syncing ? '正在同步寵物…' : '';
  const showSyncStatus = message => {
    const status = root.querySelector('[data-cat-sync-status]');
    if (status) status.textContent = message;
  };

  const escapeText = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const petName = pet => state.petNames?.[pet.art] ?? pet.name;
  const validPetName = name => name.length > 0 && name.length <= 32 && !/[\x00-\x1f\x7f]/.test(name);
  const render = (message = '', activity = 'idle', focusAction = '') => {
    const menuOpen = root.querySelector('[data-cat-menu]')?.open;
    const simulatorOpen = root.querySelector('[data-cat-simulator]')?.open;
    const { day, coins, food, answered, reviewed, fed, bonds, selected, surprise } = state;
    const companionIndex = bonds.length > 1 ? (selected + 1) % bonds.length : null;
    const companion = companionIndex === null ? null : cats[companionIndex];
    const sample = surpriseQuestions[(day - 1) % surpriseQuestions.length];
    const question = state.question || { prompt: sample[0], options: sample[1].map(text => ({ text })) };
    const questionImage = (url, alt) => /^https:\/\/[^\s]+$/i.test(url || '')
      ? `<img class="cat-preview-question-image" src="${escapeText(url)}" alt="${alt}">` : '';
    const activeCat = cats[selected];
    const animalLabel = activeCat.species ?? (activeCat.dog ? '狗' : '貓');
    const bond = bonds[selected];
    const latestBond = bonds[bonds.length - 1];
    const fedPetsList = Array.isArray(state.fedPets)
      ? state.fedPets
      : (fed ? [activeCat.art] : []);
    const isCurrentPetFed = fedPetsList.includes(activeCat.art);
    const fedCountToday = cats.slice(0, bonds.length).filter(cat => fedPetsList.includes(cat.art)).length;
    const canFeed = food > 0 && !isCurrentPetFed && bond < 100;
    const petLimit = state.petLimit ?? Math.min(getProfileLevel(), cats.length);
    const atPetLimit = bonds.length >= petLimit;
    const collectionCatIndex = collectionIndex ?? selected;
    const collectionCat = cats[collectionCatIndex];
    const collectionOwned = collectionCatIndex < bonds.length;
    const renameAvailable = !requestRoom || Number.isInteger(state.renameCards);
    const renameCards = state.renameCards ?? 0;
    const adoptionAvailable = !requestRoom || (Array.isArray(state.catalogIds)
      ? state.catalogIds.includes(collectionCat.art)
      : starterCatalog.includes(collectionCat));
    const canAdopt = adoptionAvailable && !atPetLimit && latestBond === 100 && coins >= adoptionCost;
    const peakBond = index => Math.max(
      bonds[index] ?? 0, state.peakBonds?.[index] ?? 0, index < bonds.length - 1 ? 100 : 0
    );
    const trophyCounts = bonds.map((_, index) =>
      trophies.filter(([goal]) => peakBond(index) >= goal).length);
    const trophyCount = trophyCounts[selected];
    const totalTrophies = trophyCounts.reduce((sum, count) => sum + count, 0);
    const trophyIcons = index => trophies.map(([goal, name, icon]) => {
      const earned = peakBond(index) >= goal;
      const status = earned ? '已獲得' : '未獲得';
      return `<span class="cat-preview-trophy" data-earned="${earned}" title="${name} · 親密度 ${goal} · ${status}"><span aria-hidden="true">${icon}</span><span class="cat-preview-trophy-label"><strong>${name}</strong><small>${status} · ${goal}</small></span></span>`;
    }).join('');
    const button = (action, text, enabled = true) =>
      `<button type="button" data-action="${action}" ${enabled ? '' : 'disabled'}>${text}</button>`;

    root.innerHTML = `
      <details class="cat-preview" data-cat-menu ${menuOpen ? 'open' : ''}>
        <summary class="cat-preview-scene ${message ? 'cat-preview-has-reaction' : ''}" data-activity="${activity}" data-facing="${activeCat.rightFacing ? 'right' : 'left'}" aria-label="${escapeText(petName(activeCat))}，${activeCat.coat}，親密度 ${bond}/100，成就 ${trophyCount}/${trophies.length}，獎盃總數 ${totalTrophies}，已領養動物 ${bonds.length} 隻，開啟寵物收藏與互動${message ? `，${escapeText(message)}` : ''}">
          <span class="cat-preview-avatar">
            <span data-sprite></span>
            ${activity === 'nap' ? '<span class="cat-preview-nap-mark" aria-hidden="true">Z z</span>' : ''}
          </span>
          <span class="cat-preview-profile">
            <span class="cat-preview-profile-heading"><strong>${escapeText(petName(activeCat))}</strong><small>${activeCat.coat}</small></span>
            <span class="cat-preview-bond-label"><span>親密度</span><span>${bond}/100</span></span>
            <progress aria-label="親密度" value="${bond}" max="100"></progress>
            <small>${surprise ? '發現隱藏任務' : activity === 'nap' ? '正在打盹' : isCurrentPetFed ? '今日已餵食' : bond === 100 ? '已達最高親密度' : '今日可餵食'}${bonds.length > 1 ? ` · 今日已餵 ${fedCountToday}/${bonds.length} 隻` : ''}</small>
          </span>
          <span class="cat-preview-trophy-preview" aria-hidden="true">
            <small>成就 ${trophyCount}/${trophies.length} · 總計 ${totalTrophies}</small>
            <span class="cat-preview-trophy-icons">${trophyIcons(selected)}</span>
            <small class="cat-preview-adopted-count">已領養動物 ${bonds.length} 隻</small>
          </span>
          ${message ? `<span class="cat-preview-reaction" role="status">${escapeText(message)}</span>` : ''}
          <span class="cat-preview-chevron" aria-hidden="true"></span>
        </summary>
        <div class="cat-preview-panel">
        <header class="cat-preview-header">
          <div><p class="cat-preview-label">${requestRoom ? '雲端同步' : `模擬第 ${day} 日`}</p><h2>溫馨小家</h2></div>
          <div class="cat-preview-wallet"><span>金幣 <strong>${coins}</strong></span><span>寵物糧 <strong>${food}</strong></span></div>
        </header>
          <div class="cat-preview-collection">
            <div class="cat-preview-actions" aria-label="寵物互動">
              ${button('buy', `買食物 · ${foodCost} 金幣`, coins >= foodCost)}
              ${button('feed', isCurrentPetFed ? `今日已餵${animalLabel}` : `餵${animalLabel}`, canFeed)}
              ${Object.entries(careActions).map(([action, [label]]) => button(action, label)).join('')}
              ${companion ? button('playdate', '一起玩') : ''}
              ${button(activity === 'nap' ? 'wake' : 'nap', activity === 'nap' ? '叫醒寵物' : '打個盹')}
            </div>
            ${requestRoom ? `<p data-cat-sync-status role="status">${syncStatus()}</p>` : ''}
            ${activity === 'playdate' && companion ? `<div class="cat-preview-playdate">
              <span data-playdate-host></span><span data-playdate-guest></span>
              <p>${escapeText(petName(activeCat))}和${escapeText(petName(companion))}一起玩。</p>
            </div>` : ''}
            ${surprise ? `<section class="cat-preview-surprise" aria-label="隱藏任務">
              <h3>隱藏任務 · ${surprise.length > 1 ? '好朋友的挑戰' : '寵物的考驗'}</h3>
              <p>${escapeText(surprise.map(index => petName(cats[index])).join('、'))}邀請你答一道生物題，答對可獲得最多 ${surpriseReward} 親密度。</p>
              <p><strong>${escapeText(question.prompt)}</strong></p>
              ${questionImage(question.image, '題目圖片')}
              <div class="cat-preview-actions">
                ${question.options.map((option, i) => button('answer-' + i, `${'ABCD'[i]}. ${escapeText(option.text)}${questionImage(option.image, '選項 ' + 'ABCD'[i])}`)).join('')}
              </div>
            </section>` : ''}
            ${renameAvailable ? `<section class="cat-preview-rename-shop" aria-label="改名卡">
              <h3>改名卡</h3>
              <div class="cat-preview-actions">
                ${button('buyrename', `購買改名卡 · ${renameCardCost} 金幣`, coins >= renameCardCost)}
                <span>持有 ${renameCards} 張</span>
              </div>
            </section>` : ''}
            <h3 id="cat-preview-collection-label">寵物收藏</h3>
            <p class="cat-preview-pet-limit">已領養 ${bonds.length} 隻 · 等級上限 ${petLimit} 隻</p>
            ${bonds.length < cats.length ? '<p id="cat-preview-collection-hint" class="cat-preview-collection-hint"><span aria-hidden="true">🔒</span> 有鎖的寵物尚未領養，點選頭像查看領養條件。</p>' : ''}
            <div class="cat-preview-portraits" role="group" aria-labelledby="cat-preview-collection-label" ${bonds.length < cats.length ? 'aria-describedby="cat-preview-collection-hint"' : ''}>
              ${cats.map((cat, i) => {
                const locked = i >= bonds.length;
                const label = `${escapeText(petName(cat))} · ${locked ? '待領養' : '已領養'}`;
                return `<button type="button" data-action="portrait-${i}" data-portrait="${i}" data-locked="${locked}" aria-label="${label}" title="${label}" aria-pressed="${i === collectionCatIndex}">${locked ? '<span class="cat-preview-lock-badge" aria-hidden="true">🔒</span>' : ''}</button>`;
              }).join('')}
            </div>
            <div class="cat-preview-cat" data-locked="${!collectionOwned}">
              <span data-collection-sprite></span>
              <span class="cat-preview-cat-name"><strong>${escapeText(petName(collectionCat))}${collectionOwned ? '' : ' <span class="cat-preview-locked-label">待領養</span>'}</strong><small>${collectionCat.coat}${collectionOwned ? (fedPetsList.includes(collectionCat.art) ? ' · 今日已餵 ✓' : (bonds[collectionCatIndex] < 100 ? ' · 今日可餵食' : ' · 親密度滿')) : ''}</small></span>
              ${collectionOwned
                ? button('select-' + collectionCatIndex, selected === collectionCatIndex ? '探望中' : '探望', selected !== collectionCatIndex)
                : button('adopt-' + collectionCatIndex, adoptionAvailable ? `領養 · ${adoptionCost}` : '即將開放領養', canAdopt)}
            </div>
            ${!collectionOwned && adoptionAvailable && atPetLimit ? `<p>已達領養上限。升至 Lv.${bonds.length + 1} 可再領養一隻。</p>` : ''}
            ${!collectionOwned && adoptionAvailable && !atPetLimit && !canAdopt ? `<p>需達到 100 親密度及 ${adoptionCost} 金幣（目前 ${latestBond}/100 · ${coins}/${adoptionCost}）。</p>` : ''}
            ${renameAvailable && collectionOwned && renameCards > 0 ? `<form class="cat-preview-rename-form" data-pet-rename>
              <label for="cat-preview-new-name">為${escapeText(petName(collectionCat))}改名</label>
              <div class="cat-preview-actions">
                <input id="cat-preview-new-name" name="petName" required maxlength="32" placeholder="輸入新名字">
                <button type="submit">使用 1 張改名卡</button>
              </div>
              <p data-rename-status role="status"></p>
            </form>` : ''}
            <section class="cat-preview-achievements" aria-label="${escapeText(petName(collectionCat))}的成就">
              <h3>${escapeText(petName(collectionCat))}的成就</h3>
              <p>${collectionOwned ? `最高親密度 ${peakBond(collectionCatIndex)}/100` : '領養後可解鎖成就'}</p>
              <div class="cat-preview-trophy-icons">${trophyIcons(collectionCatIndex)}</div>
            </section>
          </div>
        ${requestRoom ? '' : `<details class="cat-preview-test" data-cat-simulator ${simulatorOpen ? 'open' : ''}>
          <summary>模擬練習</summary>
          <p>答題金幣 ${answered}/8 · 錯題簿獎勵 ${reviewed * 2}/4 · 每日可餵食一次</p>
          <div class="cat-preview-actions">
            ${button('quiz', '完成 8 題 · +8', answered === 0)}
            ${button('review', '掌握新錯題 · +2', reviewed < 2)}
            ${button('next', '模擬下一日')}
            ${button('skip-day', '模擬缺席一日')}
            ${button('reset', '重設預覽')}
          </div>
        </details>`}
        </div>
      </details>`;
    showBuyPending();
    root.querySelector('[data-sprite]').append(drawCat(activeCat));
    if (activity === 'playdate' && companion) {
      root.querySelector('[data-playdate-host]').append(drawCat(activeCat));
      root.querySelector('[data-playdate-guest]').append(drawCat(companion));
    }
    root.querySelector('[data-collection-sprite]').append(drawCat(collectionCat));
    root.querySelectorAll('[data-portrait]').forEach(portrait => {
      portrait.append(drawCat(cats[Number(portrait.dataset.portrait)]));
    });
    if (focusAction) {
      const previous = root.querySelector(`[data-action="${focusAction}"]:enabled`);
      const inSimulator = ['quiz', 'review', 'next', 'skip-day', 'reset'].includes(focusAction);
      (previous || root.querySelector(inSimulator ? '[data-cat-simulator] summary' : '[data-cat-menu] > summary')).focus();
    }
  };

  let closed = false;
  let ready = !requestRoom;
  const syncRoom = async (action = 'get', rename = null) => {
    if (closed || syncing) return;
    syncing = true;
    const [command, argument] = action.split('-');
    buyPending = command === 'buy' || command === 'buyrename' ? command : '';
    showBuyPending();
    if (command !== 'get') showSyncStatus(syncStatus());
    const petId = rename?.petId ?? (['select', 'adopt'].includes(command) ? cats[Number(argument)]?.art : undefined);
    const previousCoins = state.coins;
    const focusedArt = cats[collectionIndex]?.art;
    try {
      const response = await requestRoom({ command, petId, newName: rename?.name,
        answer: command === 'answer' ? Number(argument) : undefined,
        questionId: command === 'answer' ? state.question?.id : undefined, version: state.version });
      if (closed) return;
      buyPending = '';
      const { room, message, applied } = response;
      const owned = room.owned.map(id => catalog.find(cat => cat.art === id));
      if (owned.some(cat => !cat)) throw new Error('寵物資料版本不相容。');
      cats = [...owned, ...catalog.filter(cat => !room.owned.includes(cat.art))];
      state = { ...room, interactions: new Set(room.interactions) };
      collectionIndex = command === 'adopt' && applied ? null : cats.findIndex(cat => cat.art === focusedArt);
      if (collectionIndex < 0) collectionIndex = null;
      ready = true;
      const care = Object.hasOwn(careActions, command) ? careActions[command] : null;
      const activity = applied && (care || ['feed', 'nap', 'playdate'].includes(command)) ? command : 'idle';
      const reaction = applied && care ? petName(cats[state.selected]) + care[1]
        : applied && command === 'playdate' ? `${petName(cats[state.selected])}和${petName(cats[(state.selected + 1) % owned.length])}一起玩得很開心！` : '';
      const adoptMessage = applied && command === 'adopt' ? `歡迎${petName(cats[state.selected])}加入溫馨小家！` : '';
      render([reaction, adoptMessage, message].filter(Boolean).join(' '), activity, action === 'get' ? '' : action);
      if (action !== 'get' && previousCoins !== room.coins) onWalletChange?.();
    } catch {
      if (closed) return;
      buyPending = '';
      const waiting = pendingCare.length;
      pendingCare.length = 0;
      const message = '暫時無法同步寵物。請重試或重新登入。' +
        (waiting ? '等候中的互動已取消。' : '');
      if (ready) render(message);
      else root.innerHTML = `<div role="status">${message} <button type="button" data-action="get">重試</button></div>`;
    } finally {
      syncing = false;
      if (!closed) {
        const next = pendingCare.shift();
        if (next && next.pet === cats[state.selected].art) void syncRoom(next.action);
        else if (next) {
          pendingCare.length = 0;
          showSyncStatus('探望中的寵物已變更，請重新選擇互動。');
        } else showSyncStatus('');
      }
    }
  };

  const onClick = event => {
    const target = event.target.closest('button[data-action]');
    if (!target || target.disabled || !root.contains(target)) return;
    const action = target.dataset.action;
    if (requestRoom) {
      if (action.startsWith('portrait-')) {
        collectionIndex = Number(action.split('-')[1]);
        render('', 'idle', action);
      } else if (action === 'nap' || action === 'wake') {
        render(action === 'nap' ? `${petName(cats[state.selected])}正在打盹。` : `${petName(cats[state.selected])}醒來了。`,
          action === 'nap' ? 'nap' : 'idle', action === 'nap' ? 'wake' : 'nap');
      } else if (syncing) {
        if (Object.hasOwn(careActions, action) || action === 'playdate') {
          if (pendingCare.length >= 4) showSyncStatus('已有 4 個互動等候中，請稍候。');
          else {
            pendingCare.push({ action, pet: cats[state.selected].art });
            showSyncStatus(syncStatus());
          }
        } else {
          showSyncStatus(buyPending ? syncStatus() : '請等候同步完成，再試一次。');
        }
      } else {
        void syncRoom(action);
      }
      return;
    }
    let message;
    const careAction = Object.hasOwn(careActions, action) ? careActions[action] : null;
    if (action === 'quiz') {
      state.coins += 8;
      state.answered = 8;
      message = '已完成 8 道不同的題目，獲得 8 金幣。';
    } else if (action === 'review') {
      state.coins += 2;
      state.reviewed++;
      message = '掌握一道新錯題，獲得 2 金幣。';
    } else if (action === 'buyrename') {
      state.coins -= renameCardCost;
      state.renameCards = (state.renameCards ?? 0) + 1;
      message = '已購買一張改名卡。';
    } else if (action === 'buy') {
      state.coins -= foodCost;
      state.food++;
      message = '已購買一份食物。';
    } else if (action === 'feed') {
      const activeArt = cats[state.selected].art;
      const fedPets = Array.isArray(state.fedPets) ? state.fedPets : [];
      if (!fedPets.includes(activeArt)) {
        state.food--;
        state.fedPets = [...fedPets, activeArt];
        state.fed = cats.slice(0, state.bonds.length).every(cat => state.fedPets.includes(cat.art));
        const points = Math.min(20, 100 - state.bonds[state.selected]);
        state.bonds[state.selected] += points;
        message = `餵食成功！${petName(cats[state.selected])}親密度 +${points}。`;
      } else {
        message = `${petName(cats[state.selected])}今天已經餵食過了！`;
      }
    } else if (careAction || action === 'playdate') {
      const participants = action === 'playdate'
        ? [state.selected, (state.selected + 1) % state.bonds.length]
        : [state.selected];
      message = careAction
        ? petName(cats[state.selected]) + careAction[1]
        : participants.map(index => petName(cats[index])).join('和') + '一起玩得很開心！';
      state.interactions.add(action);
      const eligible = participants.filter(index => state.bonds[index] < 100);
      if (!state.surpriseUsed && !state.surprise && eligible.length &&
          (action === 'playdate' || state.interactions.size >= 2)) {
        state.surprise = eligible;
        message += ' 發現隱藏任務！';
      }
    } else if (action.startsWith('answer-') && state.surprise) {
      const correctAnswer = surpriseQuestions[(state.day - 1) % surpriseQuestions.length][2];
      if (Number(action.slice('answer-'.length)) === correctAnswer) {
        const rewards = state.surprise.map(index => {
          const points = Math.min(surpriseReward, 100 - state.bonds[index]);
          state.bonds[index] += points;
          return `${petName(cats[index])} +${points} 親密度`;
        });
        state.surprise = null;
        state.surpriseUsed = true;
        message = `答對了！${rewards.join('、')}。`;
      } else {
        message = '再想一想，可以重試。';
      }
    } else if (action === 'nap') {
      message = `${petName(cats[state.selected])}正在打盹。`;
    } else if (action === 'wake') {
      message = `${petName(cats[state.selected])}醒來了。`;
    } else if (action === 'next' || action === 'skip-day') {
      message = advanceDays(action === 'next' ? 1 : 2) || '新一天開始，可以再次答題賺金幣和照顧寵物。';
    } else if (action === 'reset') {
      reset();
      message = '模擬進度已重設。';
    } else {
      const [operation, idText] = action.split('-');
      const id = Number(idText);
      if (operation === 'portrait') {
        collectionIndex = id;
      } else if (operation === 'select') {
        state.selected = id;
      } else if (operation === 'adopt') {
        state.coins -= adoptionCost;
        state.bonds.push(0);
        // Keep adoption order fixed so the next cat always starts at zero.
        const [adopted] = cats.splice(id, 1);
        cats.splice(state.bonds.length - 1, 0, adopted);
        state.selected = state.bonds.length - 1;
        collectionIndex = null;
        message = `歡迎${adopted.name}加入溫馨小家！`;
      }
    }
    const activity = careAction || ['feed', 'nap', 'playdate'].includes(action) ? action : 'idle';
    state.peakBonds = state.bonds.map((bond, i) => Math.max(bond, state.peakBonds?.[i] ?? 0));
    save();
    render(message, activity, action === 'nap' ? 'wake' : action === 'wake' ? 'nap' : action);
  };
  const onRename = event => {
    const form = event.target.closest('[data-pet-rename]');
    if (!form || !root.contains(form)) return;
    event.preventDefault();
    const name = form.elements.petName.value.trim();
    const status = form.querySelector('[data-rename-status]');
    const index = collectionIndex ?? state.selected;
    const pet = cats[index];
    if (syncing) {
      status.textContent = '請等候同步完成，再試一次。';
    } else if (!validPetName(name) || name === petName(pet)) {
      status.textContent = '請輸入 1 至 32 字元的新名字。';
    } else if (index < state.bonds.length && state.renameCards > 0) {
      if (requestRoom) {
        status.textContent = '正在儲存新名字…';
        void syncRoom('rename', { petId: pet.art, name });
      } else {
        state.petNames = { ...state.petNames, [pet.art]: name };
        state.renameCards--;
        save();
        render('已為寵物改名。');
      }
    }
  };
  root.addEventListener('click', onClick);
  root.addEventListener('submit', onRename);
  const refresh = () => { if (requestRoom) void syncRoom(); };
  if (requestRoom) {
    root.innerHTML = '<div role="status">正在同步寵物資料…</div>';
    refresh();
    window.addEventListener('focus', refresh);
  } else {
    save();
    render(welcomeMessage);
  }
  return () => {
    closed = true;
    root.removeEventListener('click', onClick);
    root.removeEventListener('submit', onRename);
    if (requestRoom) window.removeEventListener('focus', refresh);
  };
}

function PetRoom({ userName, demo, profileLevel, onWalletChange }) {
  const root = React.useRef(null);
  const refreshWallet = React.useRef(onWalletChange);
  const currentLevel = React.useRef(profileLevel);
  currentLevel.current = profileLevel;
  refreshWallet.current = onWalletChange;
  React.useEffect(() => {
    const requestRoom = demo ? null : payload => postCheckedMainApi_({ action: 'pet_room', ...payload });
    return mountCatRoomPreview(root.current, userName, requestRoom, () => refreshWallet.current?.(), () => currentLevel.current);
  }, [demo, userName]);
  return <div ref={root} />;
}

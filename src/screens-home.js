import {bossPhase,BossArt,formOfDay,dailyMonster} from './boss-art.jsx';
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

function StudySheet({title, close, children}) {
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  },[]);
  return <dialog className="study-sheet" ref={dialog} aria-label={title}
    onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===dialog.current) close();}}>
    <div>
      <header><b>{title}</b><button type="button" onClick={close}>關閉</button></header>
      {children}
    </div>
  </dialog>;
}

function TitleGallery({titles,select,close,learning}) {
  const [tab,setTab]=useState('成就');
  return <StudySheet title={'我的稱號　'+titles.count+' / '+titles.entries.length} close={close}>
    <section className="title-shelf">
      <div className="title-worn">
        <div><small>展示中 · {titles.auto?'跟隨等級':'自選'}</small><h3>{titles.active.name}</h3></div>
        <button type="button" disabled={titles.auto} onClick={()=>select(null)}>跟隨等級</button>
      </div>
      <div className="merit-tabs">{['成就','等級','已解鎖'].map(name=>
        <button key={name} type="button" aria-pressed={tab===name} onClick={()=>setTab(name)}>{name}</button>)}</div>
      <p role="status">{learning.storageError?'裝置無法儲存':learning.pending?'等待同步':'進度已儲存'} · 撳已解鎖嘅稱號佩戴，下次出題時會顯示喺 BOSS 排行榜。</p>
      <div className="merit-grid">{titles.entries.filter(t=>tab==='已解鎖'?t.value>=t.target:t.group===tab).map(t=>{
        const unlocked=t.value>=t.target;
        const wearing=t.id===titles.active.id;
        return <button type="button" key={t.id} disabled={!unlocked} aria-pressed={wearing} onClick={()=>select(t.id)}>
          <span>{wearing?'展示中':unlocked?'✓ 可佩戴':'未解鎖'}</span>
          <b>{t.name}</b><small>{t.goal}　{t.value} / {t.target}</small>
          <progress value={Math.min(t.value,t.target)} max={t.target} aria-label={t.goal}/>
        </button>;
      })}</div>
      <p>MC 由現有近 90 日已同步嘅計分紀錄開始累積。曾掌握嘅概念同已解鎖嘅稱號會保留。錯題回收由今版開始計。</p>
    </section>
  </StudySheet>;
}

async function preparePlayerAvatar(file) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error('請選擇 10 MB 以內嘅 JPG、PNG 或 WebP 圖片。');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const {naturalWidth: width, naturalHeight: height} = image;
    const side = Math.min(width,height);
    if (!side) throw new Error('圖片無法開啟。');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const context = canvas.getContext('2d', {alpha:false});
    context.fillStyle = '#fff';
    context.fillRect(0,0,96,96);
    context.drawImage(image,(width-side)/2,(height-side)/2,side,side,0,0,96,96);
    return canvas.toDataURL('image/png').split(',')[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}

function AvatarEditor({name, image, save, close}) {
  const [draft,setDraft] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const pending = useRef(false);
  const run = async (operation, fallback) => {
    if (pending.current) return;
    pending.current = true;
    setError('');
    setBusy(true);
    try { await operation(); }
    catch (err) { setError(err.serverRejected ? err.message : fallback); }
    finally { pending.current = false;setBusy(false); }
  };
  return <StudySheet title="更換頭像" close={()=>{if (!pending.current) close();}}>
    <div className="avatar-editor">
      <PlayerAvatar name={name} image={draft || image}/>
      <p>頭像會跨裝置同步，其他已登入用戶可以喺排行榜及顯示你名字嘅頁面睇到。</p>
      <label>選擇圖片
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
          onChange={e=>{
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (!file) return;
            setDraft(null);
            run(async ()=>setDraft(await preparePlayerAvatar(file)), '請選擇可開啟、10 MB 以內嘅 JPG、PNG 或 WebP 圖片。');
          }}/>
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="avatar-editor-actions">
        {image && <button type="button" disabled={busy} onClick={()=>run(()=>save(''),'未能移除頭像，請稍後再試。')}>移除頭像</button>}
        <button type="button" className="ink-primary" disabled={busy || !draft}
          onClick={()=>run(()=>save(draft),'未能上傳頭像，請稍後再試。')}>儲存頭像</button>
      </div>
      {busy && <p role="status">處理中…</p>}
    </div>
  </StudySheet>;
}

function HomePulse({userName,title,records,learning,openBoss,openTitles,openCalendar}) {
  const [avatar,setAvatar] = useState('');
  const [editingAvatar,setEditingAvatar] = useState(false);
  const avatarRequest = useRef(0);
  useEffect(()=>{
    const request = ++avatarRequest.current;
    postCheckedMainApi_({action:'avatar_get'}).then(({image})=>{
      if (avatarRequest.current === request) setAvatar(image || '');
    }).catch(()=>{});
    return ()=>{ avatarRequest.current++; };
  },[userName]);
  async function saveAvatar(image) {
    const request = avatarRequest.current;
    const saved = await postCheckedMainApi_({action:'avatar_save',image});
    if (avatarRequest.current !== request) return;
    avatarRequest.current++;
    setAvatar(saved.image || '');
    window.dispatchEvent(new Event('hinhin-avatar-updated'));
    try { localStorage.setItem('hinhin_avatar_refresh',String(Date.now())); } catch (_) {}
    setEditingAvatar(false);
  }
  const [boss,setBoss]=useState(null);
  const [failed,setFailed]=useState(false);
  const [now,setNow]=useState(Date.now);
  const today=new Date(now+28800000).toISOString().slice(0,10);
  const day=Math.floor((now+10800000)/86400000);
  const grid=useMemo(()=>activityGrid(records,userName,learning,today),[records,userName,learning.activity,learning.history,learning.merits,today]);
  useEffect(()=>{
    let closed=false,busy=false;
    async function refresh(){
      if (busy || document.hidden) return;
      busy=true;
      try {
        const data=await postCheckedMainApi_({action:'world_boss',command:'preview'});
        if (!Number.isInteger(data.hp)) throw new Error();
        if (!closed) {setBoss(data);setFailed(false)}
      } catch { if (!closed) setFailed(true); }
      finally {busy=false}
    }
    function tick(){setNow(Date.now());refresh()}
    refresh();
    const timer=setInterval(tick,60000);
    const reset=setTimeout(tick,(day+1)*86400000-10800000-Date.now()+100);
    document.addEventListener('visibilitychange',tick);
    return ()=>{closed=true;clearInterval(timer);clearTimeout(reset);document.removeEventListener('visibilitychange',tick)};
  },[day]);
  const hp=boss?.day===day ? boss.hp : null;
  const form=formOfDay(day);
  const phase=bossPhase(hp);
  const key={green:'答啱至少 10 題',yellow:'有練習，答啱不足 10 題',red:'未練習'};
  return <section className="home-pulse" aria-label="個人及全校進度">
    <div className="pulse-person">
      <div className="pulse-identity">
        <button type="button" className="pulse-avatar-button" aria-label="更換頭像" onClick={()=>setEditingAvatar(true)}>
          <PlayerAvatar name={userName} image={avatar}/>
        </button>
        <button type="button" onClick={openTitles}><b>{shortenName(userName)}</b><small>{title}</small></button>
      </div>
      {editingAvatar && <AvatarEditor name={userName} image={avatar} save={saveAvatar} close={()=>setEditingAvatar(false)}/>}
      <span className="pulse-key">近 30 日<small>每日答啱 10 題</small></span>
      <button type="button" className="pulse-grid" onClick={openCalendar} aria-label="最近 30 日溫習紀錄，右下為今日。綠色答啱至少 10 題，黃色不足 10 題，紅色未練習">
        {grid.map(({date,tone})=><span key={date} data-tone={records?tone:'loading'} title={date+' · '+(records?key[tone]:'載入中')}/>)}
      </button>
    </div>
    <button type="button" className="pulse-boss" onClick={openBoss}>
      <BossArt day={day} form={form} phase={phase} special={(day+4)%7===0} still/>
      <span><b>世界 BOSS<span className="pulse-name"> · {dailyMonster(day)[0]}</span> ›</b>
        <small>{hp==null?(failed?'查看戰況':'同步中…'):hp===0?'已擊敗':(failed?'上次 ':'')+hp+' / 1,000 HP'}</small>
        <progress aria-label={dailyMonster(day)[0]+' 血量'} max={1000} value={hp??undefined}/>
      </span>
    </button>
  </section>;
}

function StartScreen({ questionById, campaignCard, villageEntry, studySets, addMerits, dailyCard, petChallenge, learning, decorate, onMap, openGuide,
  onStart, onQuickStart, onShowFlashcards, lastSavedScopeLabel = '',
  leaderboardData, userName, setUserName,
  isGuest, setIsGuest, onShowShop, onShowLeaderboard,
  onShowFlipped, onShowSimulation, onShowReflection,
  onShowStats, onShowCalendar, onShowTeacherStats,
  settings, setSettings, mcqCount, allScopedCount = 0, dseScopedCount = 0, questionLoadError, onReloadQuestions,
  myAssignments, onStartAssignment, onShowAssignmentAdmin,
  cumulativeCorrect, onShowWrongBook, wrongBookCount,
  isAdminUnlocked,
  onShowPetArena, profileLoading = false, profileError = null, onRetryProfile, petRoomDemo = false
}) {
  const [preview,setPreview] = useState(null);
  const pet = preview?.owner === userName ? preview : null;
  const [pane,setPane] = useState('practice');
  const [showTitles,setShowTitles]=useState(false);
  const [tasksOpen,setTasksOpen] = useState(false);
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
  const titles=titleCollection(learning.merits,user?.totalQuestions || 0,levelInfo.level,learning.room?.badge?.value);
  const form=pet && companionForm(pet.art,pet.peak,learning.merits,learning.room?.[pet.art]?.value);
  useEffect(()=>{
    if (pet) addMerits({bond:pet.best});
  },[pet,addMerits]);
  const isSignedInProfile = !!userName && userName !== "訪客 (未登入)";
  const isProfileLoading = isSignedInProfile && !leaderboardData && (profileLoading || !profileError);
  const isProfileError = isSignedInProfile && !!profileError;
  const isProfileMissing = isSignedInProfile && !isProfileLoading && !isProfileError && !!leaderboardData && !user;
  const profileNeedsLogin = isSignedInProfile && !!profileError?.authRequired;
  const isTeacherUser = isTeacher(userName);
  const canAccessAdmin = isTeacherUser || isAdminUnlocked;   // 🆕 老師 或 已解鎖管理員

  useEffect(()=>{setPane(profileNeedsLogin ? 'account' : 'practice');},[userName,profileNeedsLogin]);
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
    setIsGuest(false);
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
  const scopePanel = revisionMethod && (
    <section id={`scope-${revisionMethod}`} className="space-y-3 pt-2 border-t border-gray-200/70 dark:border-slate-700/70" aria-label="練習範圍">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs sm:text-sm font-bold text-gray-700 dark:text-gray-200">
          選擇練習範圍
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
          {studySets}
        </div>
      )}

      {revisionMethod === 'flashcards' && (
        <div className="space-y-2.5">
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
  );


  return (
    <div className={`study-home w-full px-1 sm:px-3 lg:px-4 ${isLoggedIn ? 'max-w-6xl' : 'max-w-xl'}`}>
      {!isLoggedIn ? (
        <div className="glass-panel w-full p-5 sm:p-7 rounded-3xl shadow-xl border border-white/70 dark:border-slate-700/60 space-y-5">
          <div className="text-center space-y-1.5">
            <img
              src="./assets/hin-hin-icon.jpg"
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
          {campaignCard}
        </div>
      ) : (
        <div data-pane={pane} className={profileNeedsLogin || isProfileError ? "bio-board bio-reconnect" : "bio-board"}>
              {showTitles && <TitleGallery titles={titles} learning={learning} select={id=>decorate('badge',id)} close={()=>setShowTitles(false)}/>}
          <div className="home-panes" role="group" aria-label="主頁分區">
            {[['practice','自由練習'],['account',profileNeedsLogin?'重新登入':'個人進度'],['pet','寵物小家']].map(([key,label])=>
              <button type="button" key={key} onClick={()=>setPane(key)} aria-pressed={key===pane}>{label}</button>)}
          </div>
          <div className="bio-stack">
            {isSignedInProfile && !isGuest && !isProfileError && <HomePulse key={userName} userName={userName}
              title={user?titles.active.name:'載入中…'} records={leaderboardData?.records} learning={learning}
              openBoss={onShowPetArena} openTitles={()=>setShowTitles(true)} openCalendar={onShowCalendar}/>}
            {dailyCard && React.isValidElement(dailyCard) ? React.cloneElement(dailyCard, { pet }) : dailyCard}
            {userName && userName !== "訪客 (未登入)" && !isTeacherUser &&
              myAssignments && myAssignments.pending.length > 0 && (
              <div className="home-tasks">
                <button type="button" onClick={()=>setTasksOpen(true)}>老師任務 · {myAssignments.pending.length} 份待完成 <StudyIcon name="right"/></button>
                {tasksOpen && <StudySheet title="老師任務" close={()=>setTasksOpen(false)}>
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
                </StudySheet>}
              </div>
            )}
            <div className="home-quest-stack">
              {villageEntry}
              {campaignCard}
            </div>
            <section className="bio-panel bio-practice" aria-label="自由練習">
              <div className="bio-heading">
                <h2>自由練習</h2>
                <small>{mcqCount ? `題庫 ${mcqCount.toLocaleString()} 題` : questionLoadError ? '載入失敗' : '題庫載入中…'}</small>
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

              {[
                ['mcq', 'MC 選擇題', '自選章節、題數及 DSE 試題', 'quiz'],
                ['flashcards', '關鍵字閃卡', 'Leitner 記憶法 · 每輪 20 張', 'cards']
              ].map(([id, label, hint, icon]) => {
                if (id === 'flashcards' && !onShowFlashcards) return null;
                const open = revisionMethod === id;
                return <React.Fragment key={id}>
                  <button type="button" aria-expanded={open} aria-controls={open ? `scope-${id}` : undefined}
                    className="bio-row" onClick={() => setRevisionMethod(open ? null : id)}>
                    <span className={'bio-tile ' + icon}><StudyIcon name={icon}/></span>
                    <span><b>{label}</b><small>{hint}</small></span>
                    <StudyIcon name={open ? 'up' : 'down'}/>
                  </button>
                  {open && <StudySheet title={label} close={()=>setRevisionMethod(null)}>{scopePanel}</StudySheet>}
                </React.Fragment>;
              })}
              <button type="button" className="bio-row" onClick={onMap}>
                <span className="bio-tile"><StudyIcon name="map"/></span>
                <span><b>知識地圖</b><small>按概念練習 · 生物圖鑑</small></span>
                <StudyIcon name="right"/>
              </button>
              {canShowStats && onShowWrongBook && (
                <button type="button" className="bio-row" onClick={onShowWrongBook}>
                  <span className="bio-tile book"><StudyIcon name="book"/></span>
                  <span><b>錯題本</b><small>分日重溫及錯因筆記</small></span>
                  <strong>{wrongBookCount} 題</strong><StudyIcon name="right"/>
                </button>
              )}
            </section>
            {pet && !learning.draft && !myAssignments?.pending?.length && !isProfileError && (
              <button type="button" className="home-room" aria-label="查看寵物成長" onClick={()=>setPane('pet')}>
                <HabitatScene room={roomOptions(learning,pet)} pet={pet} level={form.equipped} route={form.route}/>
                <span><b>{pet.name}</b><small>{form.title} · 最高親密度 {pet.peak}</small></span>
              </button>
            )}
          </div>
          <aside className="bio-stack">
            <section className="bio-panel bio-account" aria-label="個人進度">
              <UserProfileCard
                user={user}
                userName={userName}
                currentStreak={currentStreak}
                levelInfo={levelInfo} titleName={titles.active.name} openTitles={()=>setShowTitles(true)}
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
                    className="bio-teacher">
                    <i className="fas fa-chalkboard-teacher"></i>
                    <span>教師儀表板</span>
                  </button>
                  <button onClick={onShowAssignmentAdmin}
                    className="bio-teacher">
                    <i className="fas fa-paper-plane"></i>
                    <span>任務管理</span>
                  </button>
                </div>
              )}
              <div className="bio-links">
                {canShowStats && <button type="button" onClick={onShowCalendar}><StudyIcon name="calendar"/>學習月曆</button>}
                {canShowStats && <button onClick={onShowStats}><StudyIcon name="stats"/>個人統計</button>}
                <button onClick={onShowLeaderboard}><StudyIcon name="cup"/>排行榜</button>
              </div>
            </section>
            <section className="bio-panel bio-pet">
              <div className="bio-heading"><h2>寵物小家</h2>
                {isSignedInProfile && !isGuest && !isProfileError && <small>點擊寵物互動</small>}
              </div>
              {isSignedInProfile && !isGuest && !isProfileLoading && !isProfileError ? (
                <PetRoom questionById={questionById} form={form} pet={pet} showPet={setPreview} learning={learning} decorate={decorate} openGuide={openGuide} key={userName} userName={userName} demo={petRoomDemo} profileLevel={levelInfo.level} onWalletChange={onRetryProfile} />
              ) : isGuest || !isSignedInProfile ? (
                <GuestHabitat {...{learning,decorate,openGuide}}/>
              ) : (
                <div className="rounded-2xl p-5 text-center bg-gradient-to-br from-indigo-50/90 to-purple-50/80 dark:from-slate-800/90 dark:to-indigo-950/50 border border-indigo-100 dark:border-slate-700 space-y-2.5">
                  <div className="text-3xl">🐾</div>
                  <h3 className="text-sm font-extrabold text-gray-800 dark:text-gray-100">溫馨小家 · 31 隻生物夥伴</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                    使用學校 Google 帳戶登入後，答題賺取金幣領養寵物、提升親密度，還能帶寵物參加「問答對戰」！
                  </p>
                </div>
              )}
              {isSignedInProfile && !isGuest && petChallenge}
            </section>
          </aside>
        </div>
      )}

      <p className="bio-footer text-center text-xs text-gray-400 dark:text-gray-600 mt-5 pb-2">
        © Hinhinstudywithyou. All Rights Reserved.
      </p>
    </div>
  );
}

const starterCatalog = [
  { name: '糯米', art: 'mochi', rightFacing: true, coat: '奶油白貓' },
  { name: '蜜柑', art: 'mikan', rightFacing: true, coat: '橘色虎斑' },
  { name: '黑芝麻', art: 'goma', rightFacing: true, coat: '紫黑貓' },
  { name: '櫻花', art: 'sakura', rightFacing: true, coat: '三花貓' },
  { name: '小空', art: 'sora', rightFacing: true, coat: '薄荷綠虎斑' },
  { name: '大福', art: 'daifuku', rightFacing: true, coat: '薰衣草紫貓' },
  { name: '紅豆', art: 'azuki', rightFacing: true, coat: '赤豆紅白貓' },
  { name: '雪花', art: 'yuki', rightFacing: true, coat: '冰藍單斑貓' },
  { name: '杏子', art: 'anzu', rightFacing: true, coat: '蜜桃斑點貓' },
  { name: '紫菫', art: 'sumire', rightFacing: true, coat: '靛紫背心貓' },
  { name: '黃豆粉', art: 'kinako', rightFacing: true, coat: '金黃虎斑貓' },
  { name: '波子汽水', art: 'ramune', rightFacing: true, coat: '汽水藍雙色貓' },
  { name: '茶茶', art: 'dog-chacha', dog: true, rightFacing: true, coat: '赤柴犬' },
  { name: '麻糬', art: 'dog-mallow', dog: true, rightFacing: true, coat: '黑棕垂耳狗' },
  { name: '曲奇', art: 'dog-cookie', dog: true, rightFacing: true, coat: '奶油斑點狗' },
  { name: '蜜桃', art: 'dog-peach', dog: true, rightFacing: true, coat: '金橘柯基' }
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
  { name: '雪球', art: 'penguin-snow', species: '企鵝', rightFacing: true, coat: '藍黑小企鵝' },
  { name: '雪糕', art: 'polarbear-snowcream', species: '北極熊', rightFacing: true, coat: '雪白北極熊' },
  { name: '布甸', art: 'platypus-pudding', species: '鴨嘴獸', rightFacing: true, coat: '焦糖鴨嘴獸' },
  { name: '麥芽', art: 'kangaroo-malt', species: '袋鼠', rightFacing: true, coat: '麥芽色袋鼠' },
  { name: '尤加利', art: 'koala-yukari', species: '考拉', rightFacing: true, coat: '灰藍考拉' },
  { name: '榛子', art: 'squirrel-hazelnut', species: '松鼠', rightFacing: true, coat: '榛子色松鼠' },
  { name: '抹茶', art: 'sloth-matcha', species: '樹懶', rightFacing: true, coat: '抹茶色樹懶' },
  { name: '溫泉', art: 'capybara-onsen', species: '水豚', rightFacing: true, coat: '溫泉水豚' }
];

function mountCatRoomPreview(root, userName, requestRoom, onWalletChange, getProfileLevel = () => 1, showPet = () => {}, quizTools) {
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
    sprite.dataset.art = cat.art;
    sprite.setAttribute('aria-hidden', 'true');
    sprite.style.backgroundImage = `url("src/cat-room-art/${cat.art}.png?v=126")`;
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
    const learning = readLearning('bio_learning_v1:' + userName);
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
    showPet({owner:userName, coins, roomLayout:state.roomLayout, roomOwned:state.roomOwned,
      roomTeacher:state.roomTeacher, changeRoom:change=>syncRoom('decorate',change), art:activeCat.art, name:petName(activeCat), peak:peakBond(selected), best:Math.max(...bonds.map((_,i)=>peakBond(i))), activity});
    const trophyCounts = bonds.map((_, index) =>
      trophies.filter(([goal]) => peakBond(index) >= goal).length);
    const trophyCount = trophyCounts[selected];
    const totalTrophies = trophyCounts.reduce((sum, count) => sum + count, 0);
    const trophyIcons = index => trophies.map(([goal, name, icon]) => {
      const earned = peakBond(index) >= goal;
      const status = earned ? '已獲得' : '未獲得';
      const rewardNote = goal === 100 ? '（達成獲 +200 金幣）' : '';
      return `<span class="cat-preview-trophy" data-earned="${earned}" title="${name} · 親密度 ${goal}${rewardNote} · ${status}"><span aria-hidden="true">${icon}</span><span class="cat-preview-trophy-label"><strong>${name}</strong><small>${status} · ${goal}</small></span></span>`;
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
          ${learning.encouragement ? `<p class="text-sm">${escapeText(petName(activeCat))}：${escapeText(learning.encouragement)}</p>` : ''}
          ${learning.decorations?.length ? `<p class="text-xs" title="同一輪同章至少三題全對，解鎖章節盆栽">窗台花園 · ${learning.decorations.map((ch,i) => ['🌱','🌷','🌵','🌻'][i%4] + ' ' + escapeText(ch)).join('　')}</p>` : ''}
          ${state.planStreak ? `<p class="text-xs font-bold">${state.studyTrophy ? '🏆 七日同行 · ' : ''}${escapeText(petName(activeCat))}陪你連續完成了 ${Number(state.planStreak)} 日計劃！</p>` : ''}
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
              ${question.id ? '<div data-pet-question-tools></div>' : ''}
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
                return `<button type="button" data-action="portrait-${i}" data-portrait="${i}" data-locked="${locked}" aria-label="${label}" title="${label}" aria-pressed="${i === collectionCatIndex}">${locked ? '<span class="cat-preview-lock-badge" aria-hidden="true">？</span>' : ''}</button>`;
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
    quizTools?.show(state.question,root.querySelector('[data-pet-question-tools]'));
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
    const answeredAt = Date.now();
    const focusedArt = cats[collectionIndex]?.art;
    try {
      const response = await requestRoom({ command, ...(command==='decorate'?rename:{}), petId, newName: rename?.name,
        answer: command === 'answer' ? Number(argument) : undefined,
        questionId: command === 'answer' ? state.question?.id : undefined, version: state.version });
      if (closed) return;
      buyPending = '';
      const { room, message, applied } = response;
      if (command==='answer' && applied && state.question) quizTools?.answer(state.question, Number(argument), answeredAt, !room.question);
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
      render([reaction, adoptMessage, message].filter(Boolean).join(' '), activity, action === 'get' || command==='decorate' ? '' : action);
      if (action !== 'get' && previousCoins !== room.coins) onWalletChange?.();
      return response;
    } catch {
      if (closed) return;
      buyPending = '';
      const waiting = pendingCare.length;
      pendingCare.length = 0;
      const message = '暫時無法同步寵物。請重試或重新登入。' +
        (waiting ? '等候中的互動已取消。' : '');
      if (ready) render(message);
      else {
        const status = document.createElement('div');
        status.setAttribute('role', 'status');
        status.textContent = message + ' ';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.action = 'get';
        btn.textContent = '重試';
        status.appendChild(btn);
        root.replaceChildren(status);
      }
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
        const prevBond = state.bonds[state.selected];
        const prevPeak = state.peakBonds?.[state.selected] ?? prevBond;
        const points = Math.min(20, 100 - prevBond);
        state.bonds[state.selected] += points;
        message = `餵食成功！${petName(cats[state.selected])}親密度 +${points}。`;
        if (prevPeak < 100 && state.bonds[state.selected] >= 100) {
          state.coins += 200;
          state.peakBonds = state.bonds.map((b, i) => Math.max(b, state.peakBonds?.[i] ?? 0));
          message += ' 🎉 達成 100 親密度，獲得 200 金幣！';
        }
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
          const prevBond = state.bonds[index];
          const prevPeak = state.peakBonds?.[index] ?? prevBond;
          const points = Math.min(surpriseReward, 100 - prevBond);
          state.bonds[index] += points;
          let bonus = '';
          if (prevPeak < 100 && state.bonds[index] >= 100) {
            state.coins += 200;
            state.peakBonds = state.bonds.map((b, i) => Math.max(b, state.peakBonds?.[i] ?? 0));
            bonus = '（達成 100 親密度 +200 金幣）';
          }
          return `${petName(cats[index])} +${points} 親密度${bonus}`;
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

function PetRoom({ questionById, form, userName, demo, profileLevel, onWalletChange, learning, decorate, openGuide, pet, showPet }) {
  const root = React.useRef(null);
  const [panel,setPanel]=React.useState(null);
  const bank=React.useRef(questionById);
  bank.current=questionById;
  const refreshWallet = React.useRef(onWalletChange);
  const currentLevel = React.useRef(profileLevel);
  currentLevel.current = profileLevel;
  refreshWallet.current = onWalletChange;
  React.useEffect(() => {
    const requestRoom = demo ? null : payload => postCheckedMainApi_({ action: 'pet_room', ...payload });
    let id, started, sessionId, lastChoice;
    const tools={
      show(q,target) {
        if (q?.id!==id) {
          id=q?.id; started=Date.now(); sessionId=crypto.randomUUID(); lastChoice=null;
        }
        setPanel(target && q ? {target,question:bank.current?.get(String(id)) || q,index:lastChoice} : null);
      },
      answer(q,choice,answeredAt,correct) {
        const original=bank.current?.get(String(q.id));
        recordAnswer({question:original || {...q,question:q.prompt},mode:'pet_room',sessionId,
          selectedIndex:choice,correctIndex:correct?choice:resolveCorrectIndex(original?.correctIndex),
          started,answeredAt,retry:lastChoice!=null});
        lastChoice=choice; started=Date.now();
        if (correct) void flushAnswers();
      }
    };
    const close=mountCatRoomPreview(root.current, userName, requestRoom, () => refreshWallet.current?.(), () => currentLevel.current, showPet,tools);
    return ()=>{close();void flushAnswers()};

  }, [demo, userName, showPet]);
  return <>
    <div ref={root} />
    {panel && createPortal(<><OptionFeedback question={panel.question} index={panel.index}/>
      <QuestionReport question={panel.question} mode="pet_room" selectedIndex={panel.index}/></>,panel.target)}
    {pet && <PetHabitat guest={demo} form={form} pet={pet} learning={learning} decorate={decorate} openGuide={openGuide}/>}
  </>;
}

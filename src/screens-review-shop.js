function WrongBookScreen({ onBack, onStartReview, wrongBook, onUpdateNote, questionPool = [] }) {
  const questionById = useMemo(() => {
    const map = {};
    for (const q of questionPool) {
      const id = getQuestionId(q);
      if (id) map[id] = q;
    }
    return map;
  }, [questionPool]);

  const [expanded, setExpanded] = useState(null);
  const [noteInput, setNoteInput] = useState('');
  const [filterChapter, setFilterChapter] = useState('all');
  const [filterSort, setFilterSort]     = useState('recent');   // recent | wrongCount | addedAt
  const [deathMatchMode, setDeathMatchMode] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState(null);

  const now = Date.now();

  const allEntries = useMemo(() => {
    return Object.entries(wrongBook)
      .map(([id, data]) => ({ id, ...data }));
  }, [wrongBook]);

  // 所有章節清單（用於篩選器）
  const chapters = useMemo(() => {
    const set = new Set();
    allEntries.forEach(e => {
      const q = questionById[e.id];
      const cat = q ? (q.category || '') : '';
      if (cat) set.add(cat);
    });
    return Array.from(set).sort();
  }, [allEntries]);

  // 魔王題（死穴題）：wrongCount >= 3 或 correctStreak === 0（且至少答錯過一次）
  const deathMatchEntries = useMemo(() => {
    return allEntries.filter(e => e.wrongCount >= 3 || (e.correctStreak === 0 && e.wrongCount > 0));
  }, [allEntries]);

  const filteredEntries = useMemo(() => {
    let list = deathMatchMode ? deathMatchEntries : allEntries;

    if (filterChapter !== 'all') {
      list = list.filter(e => (questionById[e.id]?.category || '') === filterChapter);
    }

    if (filterSort === 'wrongCount') {
      list = [...list].sort((a, b) => (b.wrongCount || 0) - (a.wrongCount || 0));
    } else if (filterSort === 'addedAt') {
      list = [...list].sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
    } else {
      // recent: 最近答錯的在前
      list = [...list].sort((a, b) => (b.lastWrongAt || b.addedAt || 0) - (a.lastWrongAt || a.addedAt || 0));
    }
    return list;
  }, [allEntries, deathMatchEntries, deathMatchMode, filterChapter, filterSort]);

  const handleExpandToggle = (id) => {
    const next = expanded === id ? null : id;
    setExpanded(next);
    if (next) {
      const entry = wrongBook[next];
      setNoteInput(entry ? (entry.note || '') : '');
      setEditingNoteId(null);
    }
  };

  const handleSaveNote = (id) => {
    const entry = wrongBook[id];
    if (!entry || !onUpdateNote) return;
    onUpdateNote(id, noteInput, entry.tags || []);
    setEditingNoteId(null);
  };

  const handleToggleTag = (entryId, tagId) => {
    const entry = wrongBook[entryId];
    if (!entry || !onUpdateNote) return;
    const currentTags = entry.tags || [];
    const newTags = currentTags.includes(tagId)
      ? currentTags.filter(t => t !== tagId)
      : [...currentTags, tagId];
    onUpdateNote(entryId, entry.note || '', newTags);
  };

  const isDecayed = (entry) => {
    const lastReview = entry.lastReviewAt || entry.addedAt || 0;
    return (now - lastReview) > SPACED_REP_DAYS * 24 * 60 * 60 * 1000;
  };

  return (
    <div className="w-full max-w-3xl px-4 pb-10">
      <div className="glass-panel p-6 rounded-2xl shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between mb-4 border-b border-gray-200 dark:border-gray-700 pb-4">
          <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
            <i className="fas fa-book-bookmark text-red-500 dark:text-red-400"></i>
            錯題簿
            <span className="ml-2 text-sm bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300 px-3 py-1 rounded-full">
              共 {allEntries.length} 題
            </span>
            {deathMatchMode && (
              <span className="text-sm bg-red-600 text-white px-3 py-1 rounded-full animate-pulse">
                💀 魔王模式
              </span>
            )}
          </h2>
        </div>

        {/* Rule hint */}
        <div className="bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-800 rounded-lg p-3 mb-3 text-sm text-indigo-700 dark:text-indigo-300">
          <i className="fas fa-info-circle mr-1"></i>
          規則：連續答對 <span className="font-bold">{CONFIG.WRONG_BOOK_MASTERY_THRESHOLD}</span> 次後，題目會自動從錯題簿中移除。若答錯則進度歸零。
        </div>

        <div className="mb-4 text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1">
          <i className="fas fa-cloud text-green-500"></i>
          <span>錯題簿已啟用雲端同步，換裝置登入後也能繼續複習</span>
        </div>

        {allEntries.length === 0 ? (
          <div className="text-center py-12">
            <i className="fas fa-smile-beam text-5xl text-green-400 dark:text-green-500 mb-4"></i>
            <p className="text-lg font-bold text-gray-700 dark:text-gray-200 mb-1">錯題簿空空如也～</p>
            <p className="text-sm text-gray-500 dark:text-gray-400">繼續練習時，答錯的題目會自動加入這裡。</p>
          </div>
        ) : (
          <>
            {/* ── 篩選工具列 ── */}
            <div className="flex flex-wrap gap-2 mb-4 items-center">
              {/* 章節篩選 */}
              <select
                value={filterChapter}
                onChange={e => setFilterChapter(e.target.value)}
                className="text-xs border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-400"
              >
                <option value="all">📚 所有章節</option>
                {chapters.map(ch => (
                  <option key={ch} value={ch}>{ch}</option>
                ))}
              </select>

              {/* 排序 */}
              <select
                value={filterSort}
                onChange={e => setFilterSort(e.target.value)}
                className="text-xs border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-400"
              >
                <option value="recent">🕐 最近答錯</option>
                <option value="wrongCount">🔢 答錯次數多</option>
                <option value="addedAt">📅 最早加入</option>
              </select>

              {/* 魔王模式切換 */}
              <button
                onClick={() => setDeathMatchMode(v => !v)}
                className={`text-xs px-3 py-1.5 rounded-lg font-bold border transition-all ${
                  deathMatchMode
                    ? 'bg-red-600 text-white border-red-700 shadow-lg'
                    : 'bg-white dark:bg-gray-800 text-red-600 dark:text-red-400 border-red-300 dark:border-red-700 hover:bg-red-50 dark:hover:bg-red-900/20'
                }`}
              >
                💀 弱點突破模式 {deathMatchMode ? `(${deathMatchEntries.length} 題)` : ''}
              </button>
            </div>

            {/* 顯示筆數提示 */}
            {filteredEntries.length !== allEntries.length && (
              <div className="text-xs text-gray-400 dark:text-gray-500 mb-2">
                顯示 {filteredEntries.length} / {allEntries.length} 題
              </div>
            )}

            {/* ── 主要操作按鈕 ── */}
            <button
              onClick={() => onStartReview(deathMatchMode ? deathMatchEntries.map(e => questionById[e.id]).filter(Boolean) : null)}
              className={`w-full mb-4 text-white font-bold py-3 px-6 rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 ${
                deathMatchMode
                  ? 'bg-gradient-to-r from-red-700 to-rose-600 hover:from-red-800 hover:to-rose-700'
                  : 'bg-gradient-to-r from-red-500 to-pink-500 hover:from-red-600 hover:to-pink-600'
              }`}
            >
              <i className={`fas ${deathMatchMode ? 'fa-skull' : 'fa-book-open'}`}></i>
              <span>{deathMatchMode ? `💀 開始魔王題特訓（${deathMatchEntries.length} 題）` : `開始複習錯題（${filteredEntries.length} 題）`}</span>
              <i className="fas fa-arrow-right"></i>
            </button>

            {/* ── 題目列表 ── */}
            <div className="space-y-2 max-h-[50vh] overflow-y-auto custom-scrollbar pr-1">
              {filteredEntries.map((entry, idx) => {
                const decayed = isDecayed(entry);
                return (
                  <div key={entry.id} className={`bg-white dark:bg-gray-800 border rounded-lg overflow-hidden transition-all ${
                    entry.wrongCount >= 3 ? 'border-red-300 dark:border-red-700' : 'border-gray-200 dark:border-gray-700'
                  }`}>
                    <div className="flex items-start p-3 gap-2">
                      <span className="flex-shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-full bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-400 text-xs font-bold">
                        {idx + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                          <span className="text-[10px] bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded-full font-bold">
                            {questionById[entry.id]?.category || '—'}
                          </span>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full ${
                            entry.wrongCount >= 3
                              ? 'bg-red-200 dark:bg-red-900/60 text-red-800 dark:text-red-300 font-bold'
                              : 'bg-orange-100 dark:bg-orange-900/50 text-orange-700 dark:text-orange-300'
                          }`}>
                            答錯 {entry.wrongCount} 次{entry.wrongCount >= 3 ? ' 💀' : ''}
                          </span>
                          <span className="text-[10px] bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300 px-2 py-0.5 rounded-full">
                            進度 {entry.correctStreak || 0}/{CONFIG.WRONG_BOOK_MASTERY_THRESHOLD} ⭐
                          </span>
                          {decayed && (
                            <span className="text-[10px] bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-2 py-0.5 rounded-full border border-red-200 dark:border-red-800">
                              ⚠️ 超過 {SPACED_REP_DAYS} 天未複習
                            </span>
                          )}
                          {/* 已選標籤預覽 */}
                          {(entry.tags || []).map(tid => {
                            const t = ERROR_TAGS.find(x => x.id === tid);
                            return t ? (
                              <span key={tid} className={`text-[10px] px-2 py-0.5 rounded-full border ${t.color}`}>{t.label}</span>
                            ) : null;
                          })}
                        </div>
                        <p className="text-sm text-gray-800 dark:text-gray-100 break-words line-clamp-2">
                          {formatText((() => { const q = questionById[entry.id]; return q ? (q.title || q.question) : null; })() || '(題目已從題庫移除)')}
                        </p>
                        {/* 筆記預覽（非展開狀態）*/}
                        {entry.note && expanded !== entry.id && (
                          <p className="mt-1 text-xs text-amber-700 dark:text-amber-400 italic truncate">
                            📝 {entry.note}
                          </p>
                        )}
                      </div>
                      <button onClick={() => handleExpandToggle(entry.id)}
                        className="text-xs text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 px-2 py-1 rounded flex-shrink-0">
                        <i className={`fas fa-chevron-${expanded === entry.id ? 'up' : 'down'}`}></i>
                      </button>
                    </div>

                    <AnimatePresence>
                      {expanded === entry.id && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden bg-gray-50 dark:bg-gray-900/30 border-t border-gray-200 dark:border-gray-700">
                          <div className="p-3 text-sm space-y-3">
                            {/* 選項與答案 */}
                            {questionById[entry.id] && resolveOptions(questionById[entry.id]).length > 0 && (
                              <div className="space-y-1">
                                {resolveOptions(questionById[entry.id]).map((opt, i) => (
                                  <div key={i} className={`flex items-start gap-2 ${i === resolveCorrectIndex(questionById[entry.id].correctIndex) ? 'text-green-700 dark:text-green-400 font-semibold' : 'text-gray-600 dark:text-gray-300'}`}>
                                    <span className="flex-shrink-0">{String.fromCharCode(65 + i)}.</span>
                                    <span className="break-words">{formatText(opt)}{i === resolveCorrectIndex(questionById[entry.id].correctIndex) && ' ✓'}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                            {questionById[entry.id]?.explanation && (
                              <div className="p-2 bg-blue-50 dark:bg-blue-900/30 rounded text-xs text-blue-800 dark:text-blue-300">
                                <i className="fas fa-lightbulb mr-1"></i>
                                {formatText(questionById[entry.id].explanation)}
                              </div>
                            )}

                            {/* ── 錯誤類型標籤 ── */}
                            <div>
                              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">🏷️ 錯誤類型：</p>
                              <div className="flex flex-wrap gap-1.5">
                                {ERROR_TAGS.map(tag => {
                                  const active = (entry.tags || []).includes(tag.id);
                                  return (
                                    <button
                                      key={tag.id}
                                      onClick={() => handleToggleTag(entry.id, tag.id)}
                                      className={`text-[11px] px-2.5 py-1 rounded-full border transition-all font-medium ${
                                        active
                                          ? tag.color + ' ring-2 ring-offset-1 ring-current'
                                          : 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-600 hover:bg-gray-200 dark:hover:bg-slate-500'
                                      }`}
                                    >
                                      {tag.label} {active ? '✓' : ''}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* ── 我的筆記 ── */}
                            <div>
                              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">📝 我的筆記：</p>
                              {editingNoteId === entry.id ? (
                                <div className="space-y-2">
                                  <textarea
                                    value={noteInput}
                                    onChange={e => setNoteInput(e.target.value)}
                                    placeholder="例：把 Mitosis 跟 Meiosis 搞混了！或：看漏了 NOT 這個字"
                                    rows={3}
                                    className="w-full text-xs border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 text-gray-800 dark:text-gray-100 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-amber-400 resize-none"
                                  />
                                  <div className="flex gap-2">
                                    <button onClick={() => handleSaveNote(entry.id)}
                                      className="flex-1 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold py-1.5 rounded-lg transition-colors">
                                      💾 儲存筆記
                                    </button>
                                    <button onClick={() => setEditingNoteId(null)}
                                      className="px-3 bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 text-xs rounded-lg hover:bg-gray-300 dark:hover:bg-slate-500 transition-colors">
                                      取消
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div
                                  onClick={() => { setEditingNoteId(entry.id); setNoteInput(entry.note || ''); }}
                                  className={`w-full text-xs rounded-lg px-3 py-2 cursor-pointer border transition-all ${
                                    entry.note
                                      ? 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/30'
                                      : 'bg-gray-100 dark:bg-gray-700 border-dashed border-gray-300 dark:border-gray-600 text-gray-400 dark:text-gray-500 hover:bg-gray-200 dark:hover:bg-slate-500'
                                  }`}
                                >
                                  {entry.note || '點擊新增筆記…'}
                                </div>
                              )}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </>
        )}

        <button onClick={onBack} className="w-full mt-6 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-slate-500 text-gray-700 dark:text-gray-200 font-bold py-3 rounded-xl transition-colors">
          <i className="fas fa-arrow-left mr-2"></i> 返回主頁
        </button>
      </div>
    </div>
  );
}

const ITEM_COLOR_CLASSES = {
  blue:   { border: 'border-blue-100 dark:border-blue-800',     btn: 'bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-blue-800',     badge: 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300' },
  purple: { border: 'border-purple-100 dark:border-purple-800', btn: 'bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 hover:bg-purple-200 dark:hover:bg-purple-800', badge: 'bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300' },
  green:  { border: 'border-green-100 dark:border-green-800',   btn: 'bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300 hover:bg-green-200 dark:hover:bg-green-800',   badge: 'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300' },
  orange: { border: 'border-orange-100 dark:border-orange-800', btn: 'bg-orange-100 dark:bg-orange-900/50 text-orange-700 dark:text-orange-300 hover:bg-orange-200 dark:hover:bg-orange-800', badge: 'bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300' },
  red:    { border: 'border-red-100 dark:border-red-800',       btn: 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300 hover:bg-red-200 dark:hover:bg-red-800',             badge: 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300' },
  yellow: { border: 'border-yellow-100 dark:border-yellow-800', btn: 'bg-yellow-100 dark:bg-yellow-900/50 text-yellow-700 dark:text-yellow-300 hover:bg-yellow-200 dark:hover:bg-yellow-800', badge: 'bg-yellow-50 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300' },
  pink:   { border: 'border-pink-100 dark:border-pink-800',     btn: 'bg-pink-100 dark:bg-pink-900/50 text-pink-700 dark:text-pink-300 hover:bg-pink-200 dark:hover:bg-pink-800',         badge: 'bg-pink-50 dark:bg-pink-900/30 text-pink-700 dark:text-pink-300' },
  indigo: { border: 'border-indigo-100 dark:border-indigo-800', btn: 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-200 dark:hover:bg-indigo-800', badge: 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300' }
};

function ShopScreen({ onBack, userName, leaderboardData, fetchLeaderboard, isOnline }) {
  const toast = useToast();
  const [buying, setBuying] = useState(false);

  // 🆕 [C5 修復] 用 ref 做同步鎖，避免快速雙擊在 setState 生效前送出第二次請求
  const buyingRef = useRef(false);

  const user = findUser(leaderboardData, userName) || { coins: 0, shields: 0, doubleXP: 0, skipCards: 0 };
  const isAccountReady = !!leaderboardData;

  const getOwned = (item) => user[item.userField] || 0;

  const handleBuy = async (item) => {
    // 🆕 [C5 修復] 同步鎖：第一行就攔截重複呼叫
    if (buyingRef.current) {
      console.log('[Shop] 上一筆購買還在進行中，已攔截重複點擊');
      return;
    }

    if (!isOnline) return toast("目前離線中，無法購買！請檢查網路連線後再試。", "warning", 4000);
    if (!isAccountReady) return toast("帳號資料還在載入,請稍候幾秒再購買。", "info", 3000);
    if (user.coins < item.price) return toast("金幣不足！多答對幾題再來吧。", "warning", 3000);
    if (item.maxOwn && getOwned(item) >= item.maxOwn) return toast(item.maxOwnMsg, "warning", 4000);

    // 🆕 立即鎖定（同步生效），再更新 UI 狀態
    buyingRef.current = true;
    setBuying(true);

    try {
      const result = await api.buyItem({ name: getCanonicalName(userName), item: item.id, cost: item.price });
      if (result.success || result.result === "success") {
        await fetchLeaderboard();
        toast("🎉 購買成功！裝備已放入背包。", "success", 3000);
      } else {
        toast("購買失敗：" + (result.error || result.message || "餘額不足或伺服器發生錯誤"), "error", 4000);
      }
    } catch (e) {
      console.error(e);
      toast("連線失敗,請確保 Apps Script 已發佈最新版本。", "error", 4000);
    } finally {
      // 🆕 同時釋放 ref 鎖與 UI 狀態
      buyingRef.current = false;
      setBuying(false);
    }
  };

  return (
    <div className="w-full max-w-2xl px-4 pb-10">
      <div className="glass-panel p-6 rounded-2xl shadow-xl relative">
        <div className="flex justify-between items-center mb-6 border-b border-gray-200 dark:border-gray-700 pb-4">
          <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
            <i className="fas fa-store text-indigo-600 dark:text-indigo-400"></i> 生物補給站
          </h2>
          <div className="bg-yellow-100 dark:bg-yellow-900/50 text-yellow-700 dark:text-yellow-300 px-4 py-2 rounded-full font-bold flex items-center gap-2">
            <i className="fas fa-coins text-yellow-500 dark:text-yellow-400"></i>
            {isAccountReady ? `${user.coins} 金幣` : <span className="text-xs"><i className="fas fa-spinner fa-spin mr-1"></i>載入中</span>}
          </div>
        </div>

        {!isAccountReady && (
          <div className="mb-4 p-3 bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-800 rounded-lg text-sm text-indigo-700 dark:text-indigo-300">
            <i className="fas fa-info-circle mr-1"></i>帳號資料還在載入，商品預覽可以先瀏覽；資料載入完成後即可購買。
          </div>
        )}

        <div className="flex gap-4 mb-6 text-sm flex-wrap">
          {SHOP_ITEMS.map(item => {
            const c = ITEM_COLOR_CLASSES[item.color] || ITEM_COLOR_CLASSES.blue;
            const owned = getOwned(item);
            const countText = item.maxOwn
              ? `${owned}/${item.maxOwn}`
              : `${owned}${item.unit ? ' ' + item.unit : ''}`;
            return (
              <div key={item.id} className={`${c.badge} px-3 py-1 rounded-lg font-medium shadow-sm`}>
                {item.badgeLabel}: {item.icon} {countText}
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          {SHOP_ITEMS.map(item => {
            const c = ITEM_COLOR_CLASSES[item.color] || ITEM_COLOR_CLASSES.blue;
            const isOverLimit = item.maxOwn && getOwned(item) >= item.maxOwn;
            const isBroke = isAccountReady && user.coins < item.price;
            const disabled = buying || isOverLimit || isBroke || !isOnline || !isAccountReady;
            return (
              <div key={item.id} className={`border-2 ${c.border} bg-white dark:bg-gray-800 rounded-xl p-4 relative overflow-hidden flex flex-col justify-between`}>
                <div>
                  <div className="text-3xl mb-2">{item.icon}</div>
                  <h3 className="font-bold text-lg text-gray-800 dark:text-gray-100">{item.name}</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">{item.desc}</p>
                </div>
                <button onClick={() => handleBuy(item)} disabled={disabled}
                  className={`w-full py-2 rounded-lg font-bold transition flex justify-center items-center gap-2 ${
                    disabled ? 'bg-gray-200 dark:bg-gray-700 text-gray-400 dark:text-gray-500 cursor-not-allowed' : c.btn
                  }`}>
                  {buying ? <i className="fas fa-spinner fa-spin"></i> : <i className="fas fa-coins"></i>} {item.price} 購買
                </button>
              </div>
            );
          })}
        </div>

        <button onClick={onBack} disabled={buying} className="w-full bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-slate-500 text-gray-700 dark:text-gray-200 font-bold py-3 rounded-xl transition-colors">
          <i className="fas fa-arrow-left mr-2"></i> 返回大廳
        </button>
      </div>
    </div>
  );
}

function WrongBookScreen({ onBack, onStartReview, wrongBook, onUpdateNote, onRemove, questionPool = [] }) {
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
  const [filterStatus, setFilterStatus]   = useState('all');    // all | almost | progress | fresh | decayed | death
  const [filterSort, setFilterSort]       = useState('streakDesc'); // streakDesc | recent | wrongCount | addedAt
  const [editingNoteId, setEditingNoteId] = useState(null);
  const toast = useToast();

  const now = Date.now();
  const threshold = CONFIG.WRONG_BOOK_MASTERY_THRESHOLD;

  const isDecayed = useCallback((entry) => {
    const lastReview = entry.lastReviewAt || entry.addedAt || 0;
    return lastReview > 0 && (now - lastReview) > SPACED_REP_DAYS * 24 * 60 * 60 * 1000;
  }, [now]);

  const allEntries = useMemo(() => {
    return Object.entries(wrongBook || {})
      .map(([id, data]) => ({ id, ...data }));
  }, [wrongBook]);

  // 清零進度統計
  const summary = useMemo(() => {
    const almost = [];
    const progress = [];
    const fresh = [];
    const decayed = [];
    const death = [];
    const sureWrong = [];
    let earnedStars = 0;

    for (const e of allEntries) {
      const streak = Math.min(threshold, e.correctStreak || 0);
      earnedStars += streak;
      if (streak >= threshold - 1) almost.push(e);
      else if (streak >= 1) progress.push(e);
      else fresh.push(e);
      if (isDecayed(e)) decayed.push(e);
      if ((e.wrongCount || 0) >= 3 || (streak === 0 && (e.wrongCount || 0) > 0)) death.push(e);
      if (Array.isArray(e.tags) && e.tags.includes('sure_wrong')) sureWrong.push(e);
    }

    const totalStars = allEntries.length * threshold;
    const clearPct = totalStars > 0 ? Math.round((earnedStars / totalStars) * 100) : 100;
    return { almost, progress, fresh, decayed, death, sureWrong, earnedStars, totalStars, clearPct };
  }, [allEntries, threshold, isDecayed]);

  // 所有章節清單（用於篩選器）
  const chapters = useMemo(() => {
    const set = new Set();
    allEntries.forEach(e => {
      const q = questionById[e.id];
      const cat = q ? (q.category || '') : '';
      if (cat) set.add(cat);
    });
    return Array.from(set).sort();
  }, [allEntries, questionById]);

  const filteredEntries = useMemo(() => {
    let list = allEntries;
    if (filterStatus === 'almost') list = summary.almost;
    else if (filterStatus === 'progress') list = summary.progress;
    else if (filterStatus === 'fresh') list = summary.fresh;
    else if (filterStatus === 'decayed') list = summary.decayed;
    else if (filterStatus === 'death') list = summary.death;
    else if (filterStatus === 'sure_wrong') list = summary.sureWrong;

    if (filterChapter !== 'all') {
      list = list.filter(e => (questionById[e.id]?.category || '') === filterChapter);
    }

    if (filterSort === 'streakDesc') {
      list = [...list].sort((a, b) => (b.correctStreak || 0) - (a.correctStreak || 0) || (b.wrongCount || 0) - (a.wrongCount || 0));
    } else if (filterSort === 'wrongCount') {
      list = [...list].sort((a, b) => (b.wrongCount || 0) - (a.wrongCount || 0));
    } else if (filterSort === 'addedAt') {
      list = [...list].sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
    } else {
      list = [...list].sort((a, b) => (b.lastWrongAt || b.addedAt || 0) - (a.lastWrongAt || a.addedAt || 0));
    }
    return list;
  }, [allEntries, summary, filterStatus, filterChapter, filterSort, questionById]);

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

  const launchReviewFor = (entries, label = '') => {
    const qs = entries.map(e => questionById[e.id] || e.question).filter(Boolean);
    onStartReview(qs.length ? qs : null, label);
  };

  const dueEntries = allEntries.filter(entry => reviewDueAt(entry) <= now && (questionById[entry.id] || entry.question));
  const printFilteredWrongBook = () => {
    const win = window.open('', '_blank', 'width=880,height=720');
    if (!win) return toast('請允許開啟彈出視窗以列印錯題溫習單。', 'warning', 3500);
    const doc = win.document;
    doc.title = '軒軒陪你溫Bio · 錯題溫習清單';
    const style = doc.createElement('style');
    style.textContent = 'body{font-family:-apple-system,BlinkMacSystemFont,"Noto Sans TC",sans-serif;max-width:820px;margin:24px auto;padding:0 16px;color:#111827;line-height:1.5}h1{font-size:20px;margin:0 0 4px}.meta{color:#4b5563;font-size:12px;margin-bottom:16px}.card{border:1px solid #d1d5db;border-radius:10px;padding:12px 14px;margin-bottom:12px;break-inside:avoid}.qhead{font-weight:700;font-size:13px;margin-bottom:6px}.stem{white-space:pre-line;margin:0 0 6px;font-size:14px}.ans{color:#047857;font-weight:700;font-size:13px}.note{background:#fef3c7;padding:6px 8px;border-radius:6px;margin-top:6px;font-size:12px;white-space:pre-wrap}.exp{background:#eff6ff;padding:6px 8px;border-radius:6px;margin-top:6px;font-size:12px;white-space:pre-wrap}';
    doc.head.appendChild(style);
    const h1 = doc.createElement('h1');
    h1.textContent = '錯題清零溫習單';
    const meta = doc.createElement('p');
    meta.className = 'meta';
    meta.textContent = `匯出題數：${filteredEntries.length} 題 · 生成時間：${new Date().toLocaleString('zh-HK', { timeZone: 'Asia/Hong_Kong' })}`;
    doc.body.append(h1, meta);
    filteredEntries.forEach((entry, idx) => {
      const q = questionById[entry.id] || entry.question;
      const card = doc.createElement('section');
      card.className = 'card';
      const head = doc.createElement('div');
      head.className = 'qhead';
      head.textContent = `${idx + 1}. [${q?.category || '未分類'}]（錯 ${entry.wrongCount || 1} 次 · 掌握 ${Math.min(threshold, entry.correctStreak || 0)}/${threshold}）`;
      card.appendChild(head);
      const stem = doc.createElement('p');
      stem.className = 'stem';
      stem.textContent = q ? formatText(q.title || q.question || '（圖片題目）') : `題目編號 ${entry.id}（題庫已下架）`;
      card.appendChild(stem);
      if (q) {
        const opts = resolveOptions(q);
        const ci = resolveCorrectIndex(q.correctIndex);
        if (ci != null && ci < opts.length) {
          const ans = doc.createElement('div');
          ans.className = 'ans';
          ans.textContent = `正確答案：${String.fromCharCode(65 + ci)}. ${String(opts[ci] || '圖片選項').trim()}`;
          card.appendChild(ans);
        }
        if (q.explanation) {
          const exp = doc.createElement('div');
          exp.className = 'exp';
          exp.textContent = `詳解：${formatText(q.explanation)}`;
          card.appendChild(exp);
        }
      }
      if (entry.note) {
        const note = doc.createElement('div');
        note.className = 'note';
        note.textContent = `個人筆記：${entry.note}`;
        card.appendChild(note);
      }
      doc.body.appendChild(card);
    });
    win.focus();
    win.print();
  };
  const motivateMsg = summary.almost.length > 0
    ? `🔥 有 ${summary.almost.length} 題只差最後 1 次答對就能徹底消滅！記得到期再試！`
    : summary.decayed.length > 0
      ? `⏰ 有 ${summary.decayed.length} 題超過 ${SPACED_REP_DAYS} 天未重溫，快趁遺忘前搶救回來！`
      : summary.clearPct >= 50
        ? `💪 整體清零進度已達 ${summary.clearPct}%，距離清空錯題本越來越近！`
        : `🎯 按時重溫答對 ${threshold} 次即可永久消滅一題，逐個擊破提升最快！`;

  return (
    <div className="w-full max-w-4xl px-2 sm:px-4 pb-10">
      <div className="glass-panel p-4 sm:p-6 rounded-3xl shadow-xl border border-white/70 dark:border-slate-700/60">
        {/* Header */}
        <div className="flex items-center justify-between mb-4 border-b border-gray-200 dark:border-gray-700 pb-4 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={onBack} className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-600 dark:text-gray-300 text-sm font-bold transition-colors shrink-0">
              <i className="fas fa-arrow-left"></i>
              <span className="hidden sm:inline">返回</span>
            </button>
            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl font-extrabold text-gray-800 dark:text-gray-100 flex items-center gap-2 flex-wrap">
                <i className="fas fa-book-bookmark text-rose-500 dark:text-rose-400"></i>
                <span>錯題清零本</span>
                <span className="text-xs sm:text-sm bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 px-2.5 py-0.5 rounded-full font-extrabold">
                  剩餘 {allEntries.length} 題
                </span>
              </h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 flex items-center gap-1">
                <i className="fas fa-cloud text-emerald-500"></i>
                <span>到期答對 +1 金幣 · 完成 {threshold} 次額外 +5 金幣</span>
              </p>
            </div>
          </div>
        </div>

        {!!allEntries.length && <div className="my-3 text-sm text-slate-700 dark:text-slate-200">
          <p>首次答對後，隔 1、3、7、14 日再溫。提早答對不加進度，答錯重新開始。</p>
          <button type="button" className="my-2 min-h-11 w-full rounded-xl bg-indigo-700 text-white disabled:opacity-60"
            disabled={!dueEntries.length} onClick={() => launchReviewFor(dueEntries, '到期重溫')}>
            {dueEntries.length ? '重溫已到期的 ' + dueEntries.length + ' 題' : '暫時沒有到期題目'}
          </button>
        </div>}
        {allEntries.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border border-emerald-200 dark:border-emerald-800">
            <div className="text-5xl mb-3">🏆</div>
            <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 mb-1">錯題已全部清零！</p>
            <p className="text-sm text-emerald-600/90 dark:text-emerald-400 max-w-md mx-auto">
              太棒了！目前沒有待突破的錯題。繼續練習新章節時，答錯的題目會自動收錄到這裡幫你精準補漏。
            </p>
          </div>
        ) : (
          <>
            {/* 🏆 錯題清零進度儀表板 */}
            <div className="mb-4 p-4 rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-teal-950 text-white shadow-lg border border-white/10 space-y-3.5">
              <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-teal-300 font-bold mb-0.5">
                    錯題消滅總進度
                  </div>
                  <div className="text-sm sm:text-base font-bold text-white/95">{motivateMsg}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-2xl sm:text-3xl font-black font-mono text-emerald-300 leading-none">
                    {summary.clearPct}%
                  </div>
                  <div className="text-[11px] text-white/70 font-mono mt-0.5">
                    已累積 {summary.earnedStars} / {summary.totalStars} 顆掌握星
                  </div>
                </div>
              </div>

              {/* 總進度條 */}
              <div className="review-progress-track w-full h-3 rounded-full overflow-hidden p-0.5">
                <div
                  className="review-progress-fill h-full rounded-full transition-all duration-700 relative"
                  style={{ width: `${Math.max(4, summary.clearPct)}%` }}
                />
              </div>

              {/* 四大狀態篩選卡（點擊即篩選） */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'almost',   label: '🔥 只差1次消滅', count: summary.almost.length,   cls: 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200', activeCls: 'bg-emerald-500 text-slate-950 border-emerald-300 ring-2 ring-emerald-300/60' },
                  { id: 'progress', label: '⚡ 進行中', count: summary.progress.length, cls: 'bg-amber-500/20 border-amber-400/40 text-amber-200',     activeCls: 'bg-amber-500 text-slate-950 border-amber-300 ring-2 ring-amber-300/60' },
                  { id: 'fresh',    label: '🎯 待突破 (0/5)', count: summary.fresh.length,    cls: 'bg-rose-500/20 border-rose-400/40 text-rose-200',        activeCls: 'bg-rose-500 text-slate-950 border-rose-300 ring-2 ring-rose-300/60' },
                  { id: 'decayed',  label: `⏰ 超過${SPACED_REP_DAYS}天`, count: summary.decayed.length, cls: 'bg-sky-500/20 border-sky-400/40 text-sky-200', activeCls: 'bg-sky-500 text-slate-950 border-sky-300 ring-2 ring-sky-300/60' }
                ].map(bucket => {
                  const isActive = filterStatus === bucket.id;
                  return (
                    <button
                      key={bucket.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setFilterStatus(isActive ? 'all' : bucket.id)}
                      className={`px-2.5 py-2 rounded-xl border text-left transition-all active:scale-95 ${isActive ? bucket.activeCls : bucket.cls} hover:brightness-110`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold truncate">{bucket.label}</span>
                        <span className="text-base font-black font-mono ml-1">{bucket.count}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* 🔥 臨門一腳快捷清零橫幅 */}
              {summary.almost.length > 0 && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10 flex-wrap">
                  <span className="text-xs text-emerald-200 font-medium">
                    先消滅「只差 1 次」的題目，立即減少錯題數！
                  </span>
                  <button
                    type="button"
                    onClick={() => launchReviewFor(summary.almost, '🔥 臨門一腳清零特訓開始')}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-xs shadow transition active:scale-95 flex items-center gap-1.5"
                  >
                    <i className="fas fa-bolt"></i>
                    <span>一鍵清走這 {summary.almost.length} 題</span>
                  </button>
                </div>
              )}
            </div>

            {/* ── 篩選工具列 ── */}
            <div className="flex flex-wrap gap-2 mb-3 items-center">
              <select
                value={filterChapter}
                onChange={e => setFilterChapter(e.target.value)}
                className="text-xs border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 rounded-xl px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-400"
              >
                <option value="all">📚 所有章節 ({allEntries.length})</option>
                {chapters.map(ch => (
                  <option key={ch} value={ch}>{ch}</option>
                ))}
              </select>

              <select
                value={filterSort}
                onChange={e => setFilterSort(e.target.value)}
                className="text-xs border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 rounded-xl px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-400"
              >
                <option value="streakDesc">🔥 最快可消滅優先</option>
                <option value="wrongCount">💀 答錯次數最多</option>
                <option value="recent">🕐 最近答錯</option>
                <option value="addedAt">📅 最早加入</option>
              </select>

              <button
                type="button"
                onClick={() => setFilterStatus(filterStatus === 'death' ? 'all' : 'death')}
                className={`text-xs px-3 py-1.5 rounded-xl font-bold border transition-all ${
                  filterStatus === 'death'
                    ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
                    : 'bg-white dark:bg-gray-800 text-rose-600 dark:text-rose-400 border-rose-300 dark:border-rose-700 hover:bg-rose-50 dark:hover:bg-rose-900/20'
                }`}
              >
                💀 死穴弱點 ({summary.death.length})
              </button>

              {summary.sureWrong.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFilterStatus(filterStatus === 'sure_wrong' ? 'all' : 'sure_wrong')}
                  className={`text-xs px-3 py-1.5 rounded-xl font-bold border transition-all ${
                    filterStatus === 'sure_wrong'
                      ? 'bg-pink-600 text-white border-pink-700 shadow-sm'
                      : 'bg-white dark:bg-gray-800 text-pink-600 dark:text-pink-400 border-pink-300 dark:border-pink-700 hover:bg-pink-50 dark:hover:bg-pink-900/20'
                  }`}
                >
                  ⚠️ 自信誤區 ({summary.sureWrong.length})
                </button>
              )}

              {(filterStatus !== 'all' || filterChapter !== 'all') && (
                <button
                  type="button"
                  onClick={() => { setFilterStatus('all'); setFilterChapter('all'); }}
                  className="text-xs px-2.5 py-1.5 rounded-xl text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 font-bold"
                >
                  ✕ 重設篩選
                </button>
              )}
              {filteredEntries.length > 0 && (
                <button
                  type="button"
                  onClick={printFilteredWrongBook}
                  className="ml-auto text-xs px-3 py-1.5 rounded-xl font-bold border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-gray-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-all"
                >
                  🖨️ 列印／另存溫習單
                </button>
              )}
            </div>

            {/* ── 主要複習按鈕（針對當前篩選範圍） ── */}
            {(() => {
              const dueInFilter = filteredEntries.filter(e => reviewDueAt(e) <= now).length;
              return (
                <>
                  <button
                    type="button"
                    disabled={filteredEntries.length === 0}
                    onClick={() => launchReviewFor(
                      filteredEntries,
                      filterStatus === 'almost' ? '🔥 臨門一腳清零特訓開始' : filterStatus === 'death' ? '💀 死穴弱點特訓開始' : ''
                    )}
                    className={`w-full mb-1.5 text-white font-extrabold py-3 px-6 rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.99] ${
                      filterStatus === 'almost'
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700'
                        : filterStatus === 'death'
                          ? 'bg-gradient-to-r from-red-700 to-rose-600 hover:from-red-800 hover:to-rose-700'
                          : 'bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700'
                    }`}
                  >
                    <i className={`fas ${filterStatus === 'almost' ? 'fa-fire' : filterStatus === 'death' ? 'fa-skull' : 'fa-play'}`}></i>
                    <span>
                      {filterStatus === 'almost'
                        ? `🔥 立即練習這 ${filteredEntries.length} 題（其中 ${dueInFilter} 題已到期）`
                        : filterStatus === 'death'
                          ? `💀 開始死穴弱點特訓（${filteredEntries.length} 題 · 到期 ${dueInFilter} 題）`
                          : filterStatus !== 'all' || filterChapter !== 'all'
                            ? `複習已篩選錯題（${filteredEntries.length} 題 · 到期 ${dueInFilter} 題）`
                            : `自由重溫全部錯題（${filteredEntries.length} 題 · 到期 ${dueInFilter} 題）`}
                    </span>
                    <i className="fas fa-arrow-right"></i>
                  </button>
                  {filteredEntries.length > dueInFilter && (
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3 text-center">
                      僅「已到期」題目答對會推進掌握 ⭐ 進度及加金幣；未到期題目可自由重溫鞏固。
                    </p>
                  )}
                </>
              );
            })()}

            {/* ── 題目列表 ── */}
            {filteredEntries.length === 0 ? (
              <div className="text-center py-8 text-sm text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/50 rounded-2xl border border-dashed border-gray-300 dark:border-gray-700">
                目前篩選條件下沒有符合的題目。
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[54vh] overflow-y-auto custom-scrollbar pr-1">
                {filteredEntries.map((entry, idx) => {
                  const decayed = isDecayed(entry);
                  const streak = Math.min(threshold, entry.correctStreak || 0);
                  const remaining = Math.max(1, threshold - streak);
                  const isAlmost = streak >= threshold - 1;
                  const qObj = questionById[entry.id];
                  const sims = getSimulationsForCategory(qObj?.category);

                  return (
                    <div key={entry.id} className={`bg-white dark:bg-gray-800 border rounded-2xl overflow-hidden transition-all shadow-xs ${
                      isAlmost
                        ? 'border-emerald-300 dark:border-emerald-700/80 ring-1 ring-emerald-200/60 dark:ring-emerald-800/40'
                        : entry.wrongCount >= 3
                          ? 'border-rose-300 dark:border-rose-700'
                          : 'border-gray-200 dark:border-gray-700'
                    }`}>
                      <div className="p-3.5 flex items-start gap-3">
                        <span className={`flex-shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-xl text-xs font-extrabold ${
                          isAlmost
                            ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300'
                        }`}>
                          {idx + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          {/* Top metadata + visual 3-step mastery bar */}
                          <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] bg-indigo-50 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full font-bold">
                                {qObj?.category || '—'}
                              </span>
                              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                                entry.wrongCount >= 3
                                  ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300'
                                  : 'bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300'
                              }`}>
                                錯 {entry.wrongCount} 次{entry.wrongCount >= 3 ? ' 💀' : ''}
                              </span>
                              {decayed && (
                                <span className="text-[10px] bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 px-2 py-0.5 rounded-full border border-sky-200 dark:border-sky-800 font-bold">
                                  ⏰ 超過 {SPACED_REP_DAYS} 天
                                </span>
                              )}
                              {(entry.tags || []).map(tid => {
                                const t = ERROR_TAGS.find(x => x.id === tid);
                                return t ? (
                                  <span key={tid} className={`text-[10px] px-2 py-0.5 rounded-full border ${t.color}`}>{t.label}</span>
                                ) : null;
                              })}
                            </div>

                            <small className="text-xs text-sky-700 dark:text-sky-300">
                              {reviewDueAt(entry) <= now ? '今日可重溫' : '下次 ' + new Date(reviewDueAt(entry)).toLocaleString('zh-HK',{timeZone:'Asia/Hong_Kong',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}
                            </small>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <div className="flex items-center gap-1" aria-label={`掌握進度 ${streak}/${threshold}`}>
                                {Array.from({ length: threshold }).map((_, stepIdx) => (
                                  <span
                                    key={stepIdx}
                                    className={`h-2 w-5 rounded-full transition-colors ${
                                      stepIdx < streak
                                        ? (isAlmost ? 'bg-emerald-500' : 'bg-amber-400')
                                        : 'bg-gray-200 dark:bg-gray-700'
                                    }`}
                                  />
                                ))}
                              </div>
                              <span className={`text-[10px] font-extrabold ${
                                isAlmost
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : streak > 0
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-gray-400 dark:text-gray-500'
                              }`}>
                                {isAlmost ? '🔥 再對1次消滅' : `差 ${remaining} 次`}
                              </span>
                            </div>
                          </div>

                          <p className="text-sm text-gray-800 dark:text-gray-100 break-words line-clamp-2 font-medium">
                            {formatText((qObj ? (qObj.title || qObj.question) : null) || '(題目已從題庫移除)')}
                          </p>
                          {!qObj && onRemove && (
                            <button
                              type="button"
                              onClick={() => onRemove(entry.id)}
                              className="mt-1.5 text-[11px] px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-bold hover:bg-rose-100 dark:hover:bg-rose-900/50 transition"
                            >
                              移除此已下架題目
                            </button>
                          )}
                          {entry.note && expanded !== entry.id && (
                            <p className="mt-1 text-xs text-amber-700 dark:text-amber-400 italic truncate">
                              📝 {entry.note}
                            </p>
                          )}
                        </div>
                        <button type="button" aria-expanded={expanded === entry.id} aria-label="展開或收合錯題詳解" onClick={() => handleExpandToggle(entry.id)}
                          className="text-xs text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 px-2 py-1.5 rounded-lg flex-shrink-0">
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
                            <div className="p-3.5 text-sm space-y-3">
                              {qObj && resolveOptions(qObj).length > 0 && (
                                <div className="space-y-1">
                                  {resolveOptions(qObj).map((opt, i) => (
                                    <div key={i} className={`flex items-start gap-2 ${i === resolveCorrectIndex(qObj.correctIndex) ? 'text-green-700 dark:text-green-400 font-semibold' : 'text-gray-600 dark:text-gray-300'}`}>
                                      <span className="flex-shrink-0">{String.fromCharCode(65 + i)}.</span>
                                      <span className="break-words">{formatText(opt)}{i === resolveCorrectIndex(qObj.correctIndex) && ' ✓'}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                              {qObj?.explanation && (
                                <div className="p-2.5 bg-blue-50 dark:bg-blue-900/30 rounded-xl text-xs text-blue-800 dark:text-blue-200 leading-relaxed">
                                  <i className="fas fa-lightbulb text-amber-500 mr-1.5"></i>
                                  {formatText(qObj.explanation)}
                                </div>
                              )}
                              {sims.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 mr-1">
                                    <i className="fas fa-flask mr-1"></i>相關互動模擬：
                                  </span>
                                  {sims.map(sim => (
                                    <a
                                      key={sim.path}
                                      href={encodeURI(sim.path)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 transition"
                                    >
                                      <span>{sim.title}</span>
                                      <i className="fas fa-arrow-up-right-from-square text-[10px]"></i>
                                    </a>
                                  ))}
                                </div>
                              )}

                              {/* ── 錯誤類型標籤 ── */}
                              <div>
                                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">🏷️ 標記錯誤類型（將同步至個人統計診斷）：</p>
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
                                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">📝 我的反思筆記：</p>
                                {editingNoteId === entry.id ? (
                                  <div className="space-y-2">
                                    <textarea
                                      value={noteInput}
                                      onChange={e => setNoteInput(e.target.value)}
                                      placeholder="例：把 Mitosis 跟 Meiosis 搞混了！或：看漏了 NOT 這個字"
                                      rows={3}
                                      className="w-full text-xs border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 text-gray-800 dark:text-gray-100 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-amber-400 resize-none"
                                    />
                                    <div className="flex gap-2">
                                      <button onClick={() => handleSaveNote(entry.id)}
                                        className="flex-1 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold py-1.5 rounded-xl transition-colors">
                                        💾 儲存筆記
                                      </button>
                                      <button onClick={() => setEditingNoteId(null)}
                                        className="px-3 bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 text-xs rounded-xl hover:bg-gray-300 dark:hover:bg-slate-500 transition-colors">
                                        取消
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div
                                    onClick={() => { setEditingNoteId(entry.id); setNoteInput(entry.note || ''); }}
                                    className={`w-full text-xs rounded-xl px-3 py-2 cursor-pointer border transition-all ${
                                      entry.note
                                        ? 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/30'
                                        : 'bg-gray-100 dark:bg-gray-700 border-dashed border-gray-300 dark:border-gray-600 text-gray-400 dark:text-gray-500 hover:bg-gray-200 dark:hover:bg-slate-500'
                                    }`}
                                  >
                                    {entry.note || '點擊寫下錯因筆記，加深記憶…'}
                                  </div>
                                )}
                              </div>
                              {qObj && <QuestionReport question={qObj} mode="review"/>}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        <button onClick={onBack} className="w-full mt-5 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-gray-200 font-bold py-3 rounded-2xl transition-colors">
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

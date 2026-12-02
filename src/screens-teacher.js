function TeacherStatsScreen({ onBack, leaderboardData, currentUserName, questionPool = [] }) {
  const [sortBy, setSortBy] = useState('todayQuestions');
  const [sortDir, setSortDir] = useState('desc');
  const [selectedForm, setSelectedForm] = useState('All');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [trendDays, setTrendDays] = useState(14);

  const todayStr = useMemo(() => getHKDateString(), []);
  const weekStartStr = useMemo(() => getWeekStartHK(), []);

  // 🆕 題庫對照表：用題目 ID 反查完整題目（錯題本本身不存題目文字）
  const questionById = useMemo(() => {
    const map = {};
    for (const q of questionPool) {
      const id = getQuestionId(q);
      if (id) map[id] = q;
    }
    return map;
  }, [questionPool]);

  const studentsData = useMemo(() => {
    const records = leaderboardData?.records || [];
    const users   = leaderboardData?.users   || [];
    // 🆕 每人「當前 form」(以最新一筆記錄為準)
    const formMap = buildStudentFormMap(records);
    const map = new Map();  // key = normalizeNameForMatch

    for (let i = 0; i < users.length; i++) {
      const u = users[i];
      const rawName = String(u[0] || '').trim();
      if (!rawName || isTeacher(rawName)) continue;
      const key = normalizeNameForMatch(rawName);
      if (!key) continue;

      // form 優先用最新記錄,退回 Users 表名字
      const form = resolveStudentForm(rawName, formMap) || getStudentForm(rawName);
      const totalQ = parseInt(u[1]) || 0;

      const existing = map.get(key);
      if (existing) {
        // Users 表若殘留新舊兩列 → 合併,保留較新資料
        existing.totalQuestions = Math.max(existing.totalQuestions, totalQ);
        if (form) existing.form = form;
        if (u[2] && (!existing.lastLogin || String(u[2]) > String(existing.lastLogin))) {
          existing.lastLogin = u[2];
        }
        continue;
      }

      map.set(key, {
        name: shortenName(rawName), rawName: rawName,
        form: form,
        totalQuestions: totalQ,
        lastLogin: u[2] || null,
        records: [],
        totalCorrect: 0, totalAttempted: 0, attempts: 0,
        todayQuestions: 0, todayCorrect: 0, todayAttempts: 0,
        weekQuestions: 0, weekCorrect: 0, weekAttempts: 0,
        lastPracticeDate: null,
        activeDaysSet: new Set()
      });
    }

    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const rawName = String(r[1] || '').trim();
      if (!rawName || rawName === '訪客 (未登入)' || rawName === 'Guest') continue;
      if (isTeacher(rawName)) continue;
      const mode = String(r[6] || '').toLowerCase();
      if (!mode.includes('mc')) continue;

      const key = normalizeNameForMatch(rawName);
      if (!key) continue;
      let s = map.get(key);
      if (!s) {
        // 只在記錄中出現(未在 Users 表)→ 用最新記錄的 form 與顯示名
        const info = formMap.get(key);
        const displayRaw = (info && info.displayName) || rawName;
        s = {
          name: shortenName(displayRaw), rawName: displayRaw,
          form: (info && info.form) || getStudentForm(rawName),
          totalQuestions: 0, lastLogin: null, records: [],
          totalCorrect: 0, totalAttempted: 0, attempts: 0,
          todayQuestions: 0, todayCorrect: 0, todayAttempts: 0,
          weekQuestions: 0, weekCorrect: 0, weekAttempts: 0,
          lastPracticeDate: null, activeDaysSet: new Set()
        };
        map.set(key, s);
      }
      const st = parseScoreTotal(r);
      if (!st) continue;

      s.records.push(r);
      s.totalCorrect   += st.score;
      s.totalAttempted += st.total;
      s.attempts       += 1;

      const recDateStr = extractRecordDateStr(r);
      if (recDateStr) {
        if (!s.lastPracticeDate || recDateStr > s.lastPracticeDate) {
          s.lastPracticeDate = recDateStr;
        }
        s.activeDaysSet.add(recDateStr);

        if (recDateStr === todayStr) {
          s.todayQuestions += st.total;
          s.todayCorrect   += st.score;
          s.todayAttempts  += 1;
        }
        if (recDateStr >= weekStartStr) {
          s.weekQuestions += st.total;
          s.weekCorrect   += st.score;
          s.weekAttempts  += 1;
        }
      }
    }

    const out = [];
    map.forEach(s => {
      const acc = s.totalAttempted > 0
        ? Math.max(0, Math.min(100, (s.totalCorrect / s.totalAttempted * 100))) : 0;
      const todayAcc = s.todayQuestions > 0
        ? Math.round(s.todayCorrect / s.todayQuestions * 100) : 0;
      const weekAcc = s.weekQuestions > 0
        ? Math.round(s.weekCorrect / s.weekQuestions * 100) : 0;
      const wbAll = leaderboardData?.wrongBookAll || {};
      const studentWrongBook = wbAll[s.rawName] || {};
      out.push({
        ...s, accuracy: acc, todayAcc, weekAcc,
        activeDaysCount: s.activeDaysSet.size,
        chapterStats: computeChapterStats(s.records, studentWrongBook)
      });
    });
    return out;
  }, [leaderboardData, todayStr, weekStartStr]);

  const filteredStudentsData = useMemo(() => {
    if (selectedForm === 'All') return studentsData;
    return studentsData.filter(s => s.form === selectedForm);
  }, [studentsData, selectedForm]);

  const totalStudents = filteredStudentsData.length;
  const activeStudents = filteredStudentsData.filter(s => s.attempts > 0).length;
  const inactiveStudents = useMemo(
    () => filteredStudentsData.filter(s => s.attempts === 0), [filteredStudentsData]);

  /* 🆕 今日數據 */
  const todayActive = useMemo(
    () => filteredStudentsData.filter(s => s.todayAttempts > 0), [filteredStudentsData]);
  const todayNotPracticed = useMemo(
    () => filteredStudentsData.filter(s => s.todayAttempts === 0 && s.attempts > 0), [filteredStudentsData]);
  const todayTotalQuestions = todayActive.reduce((sum, s) => sum + s.todayQuestions, 0);
  const todayAvgAcc = todayActive.length > 0
    ? todayActive.reduce((sum, s) => sum + (s.todayQuestions > 0 ? s.todayCorrect / s.todayQuestions * 100 : 0), 0) / todayActive.length
    : 0;
  const todayTotalAttempts = todayActive.reduce((sum, s) => sum + s.todayAttempts, 0);

  const laggingStudents = useMemo(() => {
    const [ty, tm, td] = todayStr.split('-').map(Number);
    const todayTime = new Date(ty, tm - 1, td).getTime();
    return filteredStudentsData.filter(s => {
      if (!s.lastPracticeDate || s.attempts === 0) return false;
      const [ly, lm, ld] = s.lastPracticeDate.split('-').map(Number);
      if (!ly) return false;
      const diff = Math.floor((todayTime - new Date(ly, lm - 1, ld).getTime()) / 86400000);
      return diff >= 3;
    });
  }, [filteredStudentsData, todayStr]);

  const activeStudentsWithData = useMemo(
    () => filteredStudentsData.filter(s => s.totalAttempted > 0), [filteredStudentsData]);
  const classAvgAcc = activeStudentsWithData.length > 0
    ? activeStudentsWithData.reduce((sum, s) => sum + s.accuracy, 0) / activeStudentsWithData.length : 0;
  const totalAttemptsClass = filteredStudentsData.reduce((sum, s) => sum + s.attempts, 0);

  /* 🆕 每日趨勢資料（依當前 form 篩選） */
  const dailyTrendData = useMemo(() => {
    const filteredKeys = new Set(filteredStudentsData.map(s => normalizeNameForMatch(s.rawName)));
    const records = (leaderboardData?.records || []).filter(r => {
      return filteredKeys.has(normalizeNameForMatch(String(r[1] || '')));
    });
    return computeDailyTrend(records, trendDays);
  }, [leaderboardData, filteredStudentsData, trendDays]);

  const distData = useMemo(() => {
    const bins = CLASS_DIST_BINS.map(b => ({ ...b, count: 0 }));
    for (let i = 0; i < activeStudentsWithData.length; i++) {
      const acc = activeStudentsWithData[i].accuracy;
      for (let j = 0; j < bins.length; j++) {
        const b = bins[j];
        if (acc >= b.min && acc < b.max) { b.count++; break; }
      }
    }
    let mx = 1;
    for (let i = 0; i < bins.length; i++) if (bins[i].count > mx) mx = bins[i].count;
    return bins.map(b => ({
      label: b.label, value: Math.round(b.count / mx * 100),
      valueLabel: `${b.count} 人`, color: b.color
    }));
  }, [activeStudentsWithData]);

  const classChapterStats = useMemo(() => {
    const allRecords = [];
    for (let i = 0; i < filteredStudentsData.length; i++) {
      const rs = filteredStudentsData[i].records;
      for (let j = 0; j < rs.length; j++) allRecords.push(rs[j]);
    }
    return computeChapterStats(allRecords);
  }, [filteredStudentsData]);

  const weakestChapters = useMemo(() =>
    classChapterStats.filter(c => c.reliability !== 'low').slice()
      .sort((a, b) => a.accuracy - b.accuracy).slice(0, 5), [classChapterStats]);

  const allChapters = useMemo(() => classChapterStats.map(c => c.chapter), [classChapterStats]);

  const sortedStudents = useMemo(() => {
    const arr = filteredStudentsData.slice();
    arr.sort((a, b) => {
      let av, bv;
      if (sortBy === 'name') { av = a.name; bv = b.name; }
      else if (sortBy === 'totalQ')         { av = a.totalQuestions;  bv = b.totalQuestions; }
      else if (sortBy === 'attempts')       { av = a.attempts;        bv = b.attempts; }
      else if (sortBy === 'todayQuestions') { av = a.todayQuestions;  bv = b.todayQuestions; }
      else if (sortBy === 'weekQuestions')  { av = a.weekQuestions;   bv = b.weekQuestions; }
      else                                   { av = a.accuracy;        bv = b.accuracy; }
      if (typeof av === 'string') return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      return sortDir === 'asc' ? av - bv : bv - av;
    });
    return arr;
  }, [filteredStudentsData, sortBy, sortDir]);

  const handleSort = useCallback((col) => {
    if (sortBy === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortBy(col); setSortDir(col === 'name' ? 'asc' : 'desc'); }
  }, [sortBy]);

  const SortIcon = ({ col }) => sortBy !== col
    ? <i className="fas fa-sort text-gray-300 dark:text-gray-600 ml-1"></i>
    : <i className={`fas fa-sort-${sortDir === 'asc' ? 'up' : 'down'} text-indigo-500 ml-1`}></i>;

  if (selectedStudent) {
    return <StatsScreen onBack={() => setSelectedStudent(null)} userName={selectedStudent}
                        leaderboardData={leaderboardData} wrongBookCount={0} />;
  }

  const todayParticipationRate = totalStudents > 0
    ? Math.round(todayActive.length / totalStudents * 100) : 0;

  return (
    <div className="w-full max-w-6xl px-4 pb-10">
      <div className="glass-panel p-4 md:p-6 rounded-2xl shadow-xl">
        <div className="flex items-center justify-between mb-6 border-b border-gray-200 dark:border-gray-700 pb-4 flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <button onClick={onBack}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-slate-500 text-gray-600 dark:text-gray-300 text-sm font-medium transition-colors flex-shrink-0"
              title="返回主頁">
              <i className="fas fa-arrow-left"></i>
              <span className="hidden sm:inline">返回</span>
            </button>
            <h2 className="text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
              <i className="fas fa-chalkboard-teacher text-amber-600 dark:text-amber-400"></i>
              教師儀表板
            </h2>
          </div>
          <span className="text-xs md:text-sm bg-gradient-to-r from-amber-100 to-orange-100 dark:from-amber-900/50 dark:to-orange-900/50 text-amber-800 dark:text-amber-300 px-3 py-1 rounded-full font-bold">
            <i className="fas fa-user-tie mr-1"></i>{shortenName(currentUserName)}
          </span>
        </div>

        {/* 班級篩選 */}
        <div className="flex gap-2 mb-4 overflow-x-auto custom-scrollbar pb-2">
          {FORM_TABS.map(form => (
            <button key={form.id} onClick={() => setSelectedForm(form.id)}
              className={`px-4 py-1.5 rounded-full text-sm font-bold transition-all whitespace-nowrap flex items-center gap-2 ${
                selectedForm === form.id
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-indigo-50 dark:hover:bg-slate-600'
              }`}>
              {selectedForm === form.id && <i className="fas fa-check-circle"></i>}
              {form.label}
            </button>
          ))}
        </div>

        {/* 🆕 板塊 1：今日學習動態（最高優先級，預設展開） */}
        <CollapsibleSection
          title={`今日學習動態（${todayStr}）`}
          icon="fa-calendar-day" iconColor="text-amber-500"
          badge={`${todayActive.length}/${totalStudents} 人活躍`}
          badgeColor={todayParticipationRate >= 50 ? 'green' : todayParticipationRate >= 25 ? 'orange' : 'red'}
          defaultOpen={true}
          hint="今日的即時數據，幫助你追蹤每位學生今天的完成情況。建議每天課前/課後各看一次。">

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            <KPICard icon="🟢" label="今日活躍學生"
              value={`${todayActive.length}`}
              sub={`參與率 ${todayParticipationRate}%`}
              color={todayParticipationRate >= 50 ? 'green' : todayParticipationRate >= 25 ? 'orange' : 'red'} />
            <KPICard icon="📝" label="今日總答題數" value={todayTotalQuestions} color="blue" />
            <KPICard icon="🔁" label="今日總練習局數" value={todayTotalAttempts} color="purple" />
            <KPICard icon="🎯" label="今日平均正確率"
              value={todayActive.length > 0 ? `${todayAvgAcc.toFixed(1)}%` : '—'}
              color={todayAvgAcc >= 75 ? 'green' : todayAvgAcc >= 60 ? 'orange' : 'red'} />
          </div>

          {/* 今日已練習名單 */}
          {todayActive.length > 0 && (
            <div className="mb-3">
              <div className="text-xs font-bold text-green-700 dark:text-green-300 mb-2 flex items-center gap-1">
                <i className="fas fa-circle-check"></i>
                今日已練習（{todayActive.length} 人，按今日題數排序）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {todayActive.slice().sort((a, b) => b.todayQuestions - a.todayQuestions).map((s, i) => (
                  <button key={i} onClick={() => setSelectedStudent(s.rawName)}
                    title={`點擊查看 ${s.name} 的詳細統計`}
                    className="text-xs bg-green-50 dark:bg-green-900/30 hover:bg-green-100 dark:hover:bg-green-900/50 text-green-700 dark:text-green-300 px-2 py-1 rounded-md border border-green-200 dark:border-green-800 transition flex items-center gap-1.5">
                    <span className="font-medium">{s.name}</span>
                    <span className="font-mono bg-white dark:bg-green-900/60 px-1.5 rounded text-[10px]">{s.todayQuestions}題</span>
                    <span className={`font-mono text-[10px] ${s.todayAcc >= 80 ? 'text-green-600' : s.todayAcc >= 60 ? 'text-yellow-600 dark:text-yellow-400' : 'text-red-600 dark:text-red-400'}`}>
                      {s.todayAcc}%
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 今日尚未練習（曾經練習過但今天還沒做） */}
          {todayNotPracticed.length > 0 && (
            <div className="mb-3 p-3 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-lg">
              <div className="text-xs font-bold text-orange-700 dark:text-orange-300 mb-2 flex items-center gap-1">
                <i className="fas fa-clock"></i>
                今日尚未練習（{todayNotPracticed.length} 人，建議提醒）
              </div>
              <div className="flex flex-wrap gap-1">
                {todayNotPracticed.slice(0, 30).map((s, i) => (
                  <span key={i} className="text-xs bg-white dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 px-2 py-0.5 rounded border border-orange-200 dark:border-orange-800">
                    {s.name}
                  </span>
                ))}
                {todayNotPracticed.length > 30 && (
                  <span className="text-xs text-orange-600 dark:text-orange-400">…等 {todayNotPracticed.length} 人</span>
                )}
              </div>
            </div>
          )}

          {todayActive.length === 0 && (
            <div className="text-center text-gray-400 dark:text-gray-500 py-6 text-sm">
              <i className="fas fa-moon mr-1"></i>今天還沒有學生開始練習
            </div>
          )}
        </CollapsibleSection>

        {/* 🆕 板塊 2：每日活躍趨勢圖 */}
        <CollapsibleSection
          title="每日活躍趨勢"
          icon="fa-chart-line" iconColor="text-blue-500"
          defaultOpen={true}
          hint="每日活躍學生數與答題量的雙軸折線。線條若往下走 → 全班動力下降；只題數下降但人數穩定 → 部分學生在減少練習量。"
          headerExtra={
            <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
              {[7, 14, 30].map(d => (
                <button key={d} onClick={(e) => { e.stopPropagation(); setTrendDays(d); }}
                  className={`px-2 py-0.5 text-[11px] rounded font-medium transition ${
                    trendDays === d ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                  }`}>{d}天</button>
              ))}
            </div>
          }>
          <DailyTrendChart data={dailyTrendData} />
        </CollapsibleSection>

        {/* 板塊 3：班級概覽 KPI */}
        <CollapsibleSection
          title="班級總覽"
          icon="fa-gauge-high" iconColor="text-indigo-500"
          defaultOpen={true}>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <KPICard icon="👥" label="學生總數" value={totalStudents} color="blue" />
            <KPICard icon="✅" label="累計活躍學生"
              value={`${activeStudents}/${totalStudents}`} color="green"
              sub={`參與率 ${totalStudents > 0 ? Math.round(activeStudents / totalStudents * 100) : 0}%`} />
            <KPICard icon="🎯" label="班級平均正確率"
              value={activeStudentsWithData.length > 0 ? `${classAvgAcc.toFixed(1)}%` : '—'}
              color={classAvgAcc >= 75 ? 'green' : classAvgAcc >= 60 ? 'orange' : 'red'} />
            <KPICard icon="📚" label="累計總答題" value={totalAttemptsClass} color="purple" />
          </div>
        </CollapsibleSection>

        {/* 板塊 4：需要關注的學生 */}
        {(inactiveStudents.length > 0 || laggingStudents.length > 0) && (
          <CollapsibleSection
            title="需要關注的學生"
            icon="fa-bell" iconColor="text-red-500"
            badge={`${inactiveStudents.length + laggingStudents.length} 人`}
            badgeColor="red" defaultOpen={true}>
            <div className="space-y-3">
              {inactiveStudents.length > 0 && (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <i className="fas fa-user-xmark text-red-500"></i>
                    <span className="font-bold text-red-700 dark:text-red-300 text-sm">尚未開始（{inactiveStudents.length} 人）</span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-1.5">
                    {inactiveStudents.slice(0, 80).map((s, i) => (
                      <button key={i} onClick={() => setSelectedStudent(s.rawName)}
                        title={`查看 ${s.name} 的統計`}
                        className="text-[11px] leading-none truncate bg-white dark:bg-red-900/40 text-red-700 dark:text-red-300 px-1.5 py-1.5 rounded border border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/60 transition text-center">
                        {s.name}
                      </button>
                    ))}
                    {inactiveStudents.length > 80 && (
                      <span className="text-[11px] text-red-600 dark:text-red-400 self-center">…等 {inactiveStudents.length} 人</span>
                    )}
                  </div>
                </div>
              )}
              {laggingStudents.length > 0 && (
                <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-xl p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <i className="fas fa-exclamation-circle text-yellow-500"></i>
                    <span className="font-bold text-yellow-700 dark:text-yellow-300 text-sm">
                      連續 3 天以上未練習（{laggingStudents.length} 人）
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-1.5">
                    {laggingStudents.map((s, i) => (
                      <button key={i} onClick={() => setSelectedStudent(s.rawName)}
                        title={`${s.name}　最後練習：${s.lastPracticeDate || '—'}`}
                        className="text-[11px] leading-none bg-white dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-300 px-1.5 py-1.5 rounded border border-yellow-200 dark:border-yellow-800 hover:bg-yellow-100 dark:hover:bg-yellow-900/60 transition flex items-center justify-between gap-1">
                        <span className="truncate">{s.name}</span>
                        <span className="text-[9px] text-yellow-500 font-mono flex-shrink-0">
                          {s.lastPracticeDate ? String(s.lastPracticeDate).slice(5) : '—'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </CollapsibleSection>
        )}

        {/* 板塊 5：班級正確率分布 */}
        <CollapsibleSection
          title="班級正確率分布"
          icon="fa-chart-column" iconColor="text-purple-500"
          defaultOpen={false}
          hint="若分布集中在低分區 → 全班普遍偏低；若兩端都有 → 分化嚴重，建議分層教學。">
          {activeStudentsWithData.length === 0
            ? <div className="text-center text-gray-400 dark:text-gray-500 py-6 text-sm">暫無足夠數據</div>
            : <BarChart data={distData} />}
        </CollapsibleSection>

        {/* 板塊 6：教學熱點 */}
        <CollapsibleSection
          title="教學熱點：全班最弱章節"
          icon="fa-fire" iconColor="text-red-500"
          badge={weakestChapters.length > 0 ? `Top ${weakestChapters.length}` : null}
          badgeColor="red" defaultOpen={false}
          hint="優先在課堂上重點講解這些章節（僅列出可信度「中」或「高」的章節）。">
          {weakestChapters.length === 0 ? (
            <div className="text-center text-gray-400 dark:text-gray-500 py-6 text-sm">暫無足夠可信的章節資料</div>
          ) : (
            <div className="space-y-2">
              {weakestChapters.map((c, i) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-900/50">
                  <span className="text-2xl flex-shrink-0">{['🔥','⚠️','💡','📌','🎯'][i]}</span>
                  <div className="flex-1">
                    <div className="font-bold text-gray-700 dark:text-gray-200">{c.chapter}</div>
                    <div className="text-[11px] text-gray-500 dark:text-gray-400">
                      累計作答 ≈{c.total} 題 · 可信度 {c.reliability === 'high' ? '高' : '中'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-bold text-red-600 dark:text-red-400">{c.accuracy}%</div>
                    <div className="text-[10px] text-red-500 dark:text-red-300">平均正確率</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CollapsibleSection>

        {/* 板塊 7：章節掌握矩陣 */}
        <CollapsibleSection
          title="章節掌握矩陣"
          icon="fa-th" iconColor="text-indigo-500"
          defaultOpen={false}
          hint="紅色方格 = 該學生在此章節較弱；可左右滑動查看，點「查看」進入單一學生統計。">
          <div className="flex gap-3 mb-3 text-xs flex-wrap">
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-green-500"></span>≥80%</span>
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-yellow-400"></span>60-80%</span>
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-red-400"></span>&lt;60%</span>
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-gray-200 dark:bg-slate-500"></span>無數據</span>
          </div>
          <MasteryMatrix students={sortedStudents} chapters={allChapters}
                         selectedStudent={selectedStudent} setSelectedStudent={setSelectedStudent} />
        </CollapsibleSection>

        {/* 🆕 板塊 8：學生名單（新增「今日 / 本週」欄位） */}
        <CollapsibleSection
          title="學生名單與表現"
          icon="fa-users" iconColor="text-green-500"
          badge={`共 ${totalStudents} 位`} badgeColor="green"
          defaultOpen={true}
          hint="點擊欄位標題可排序。「今日題數」是追蹤每天完成進度的最關鍵欄位。">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-sm min-w-[760px]">
              <thead>
                <tr className="text-gray-500 dark:text-gray-400 border-b-2 border-gray-200 dark:border-gray-700 text-xs">
                  <th className="text-left py-2 px-2 cursor-pointer hover:text-indigo-500" onClick={() => handleSort('name')}>
                    學生<SortIcon col="name" />
                  </th>
                  <th className="text-right py-2 px-2 cursor-pointer hover:text-indigo-500 bg-amber-50 dark:bg-amber-900/20" onClick={() => handleSort('todayQuestions')}>
                    今日題數<SortIcon col="todayQuestions" />
                  </th>
                  <th className="text-right py-2 px-2 cursor-pointer hover:text-indigo-500" onClick={() => handleSort('weekQuestions')}>
                    本週題數<SortIcon col="weekQuestions" />
                  </th>
                  <th className="text-right py-2 px-2 cursor-pointer hover:text-indigo-500" onClick={() => handleSort('totalQ')}>
                    累計題數<SortIcon col="totalQ" />
                  </th>
                  <th className="text-right py-2 px-2 cursor-pointer hover:text-indigo-500" onClick={() => handleSort('accuracy')}>
                    總正確率<SortIcon col="accuracy" />
                  </th>
                  <th className="text-right py-2 px-2">最後練習</th>
                  <th className="text-center py-2 px-2">操作</th>
                </tr>
              </thead>
              <tbody>
                {sortedStudents.length === 0 ? (
                  <tr><td colSpan="7" className="text-center text-gray-400 dark:text-gray-500 py-6">暫無學生數據</td></tr>
                ) : sortedStudents.map((s, i) => (
                  <tr key={i} className="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-slate-600/50">
                    <td className="py-2 px-2 font-medium text-gray-800 dark:text-gray-100">{s.name}</td>
                    <td className="py-2 px-2 text-right bg-amber-50/50 dark:bg-amber-900/10">
                      {s.todayQuestions > 0 ? (
                        <div className="flex flex-col items-end">
                          <span className="font-bold text-amber-700 dark:text-amber-300 font-mono">{s.todayQuestions}</span>
                          <span className={`text-[10px] font-mono ${s.todayAcc >= 80 ? 'text-green-600' : s.todayAcc >= 60 ? 'text-yellow-600' : 'text-red-600'}`}>
                            {s.todayAcc}%
                          </span>
                        </div>
                      ) : <span className="text-gray-300 dark:text-gray-600">—</span>}
                    </td>
                    <td className="py-2 px-2 text-right">
                      {s.weekQuestions > 0 ? (
                        <div className="flex flex-col items-end">
                          <span className="font-bold text-purple-700 dark:text-purple-300 font-mono">{s.weekQuestions}</span>
                          <span className="text-[10px] text-gray-500">{s.weekAttempts} 局</span>
                        </div>
                      ) : <span className="text-gray-300 dark:text-gray-600">—</span>}
                    </td>
                    <td className="py-2 px-2 text-right text-gray-600 dark:text-gray-300 font-mono">{s.totalQuestions}</td>
                    <td className="py-2 px-2 text-right">
                      {s.attempts > 0 ? (
                        <span className={`font-bold ${s.accuracy >= 80 ? 'text-green-600 dark:text-green-400' : s.accuracy >= 60 ? 'text-yellow-600 dark:text-yellow-400' : 'text-red-600 dark:text-red-400'}`}>
                          {s.accuracy.toFixed(1)}%
                        </span>
                      ) : <span className="text-gray-400">—</span>}
                    </td>
                    <td className="py-2 px-2 text-right text-[11px] text-gray-500 dark:text-gray-400">
                      {s.lastPracticeDate ? (() => {
                        const [ty, tm, td] = todayStr.split('-').map(Number);
                        const [ly, lm, ld] = s.lastPracticeDate.split('-').map(Number);
                        if (!ly) return '—';
                        const diff = Math.round((new Date(ty,tm-1,td) - new Date(ly,lm-1,ld)) / 86400000);
                        if (diff === 0) return <span className="text-green-600 dark:text-green-400 font-bold">今天</span>;
                        if (diff === 1) return '昨天';
                        if (diff < 7) return `${diff} 天前`;
                        if (diff < 30) return `${Math.floor(diff/7)} 週前`;
                        return <span className="text-red-500">{Math.floor(diff/30)} 月前</span>;
                      })() : <span className="text-red-400">未開始</span>}
                    </td>
                    <td className="py-2 px-2 text-center">
                      <button onClick={() => setSelectedStudent(s.rawName)}
                        className="text-[10px] px-2 py-1 rounded bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-200 dark:hover:bg-indigo-800 transition">
                        查看
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CollapsibleSection>

        {/* 🆕 板塊：班級易錯題排行榜（數據來源：各學生雲端錯題本） */}
        <CollapsibleSection
          title="班級易錯題 Top 10"
          icon="fa-skull" iconColor="text-red-500"
          defaultOpen={false}
          hint="統計全班（或所選年級）所有同學的錯題本，找出最多人共同擁有的易錯題，讓老師一鍵掌握全班共同弱點。">
          {(() => {
            const wbAll = leaderboardData?.wrongBookAll || {};

            // 🆕 用多重索引反查題目：id / composite / 純標題
            const byId = {};
            const byComposite = {};
            const byTitle = {};
            for (const q of questionPool) {
              const idKey = getQuestionId(q);
              if (idKey) byId[idKey] = q;
              const t = String(q.title || q.question || '').trim().toLowerCase();
              if (t) {
                byTitle[t] = q;
                byComposite[`${q.category || ''}::${String(q.title || q.question || '').slice(0, 80)}`] = q;
              }
            }
            const resolveQ = (qId) => {
              if (byId[qId]) return byId[qId];
              if (byComposite[qId]) return byComposite[qId];
              if (typeof qId === 'string' && qId.includes('::')) {
                const titlePart = qId.split('::').slice(1).join('::').trim().toLowerCase();
                if (byTitle[titlePart]) return byTitle[titlePart];
                for (const q of questionPool) {
                  const t = String(q.title || q.question || '').trim().toLowerCase();
                  if (t && (t.startsWith(titlePart) || titlePart.startsWith(t.slice(0, 80)))) return q;
                }
              }
              return null;
            };

            const countMap = {};
            let unresolved = 0;

            Object.entries(wbAll).forEach(([studentName, wb]) => {
              if (!wb || typeof wb !== 'object') return;
              const form = getStudentForm(studentName);
              if (selectedForm !== 'All' && form !== selectedForm) return;

              Object.entries(wb).forEach(([qId, entry]) => {
                if (!entry) return;
                const wc = Number(entry.wrongCount) || 0;
                if (wc <= 0) return; // 沒真正答錯過的不列入

                const q = resolveQ(qId);
                if (!q) unresolved++;

                if (!countMap[qId]) {
                  countMap[qId] = {
                    qId,
                    question: q,          // 可能為 null
                    totalWrong: 0,
                    studentCount: 0,
                    students: []
                  };
                }
                countMap[qId].totalWrong += wc;
                countMap[qId].studentCount += 1;
                countMap[qId].students.push(shortenName(studentName));
              });
            });

            const sorted = Object.values(countMap)
              .sort((a, b) => b.studentCount - a.studentCount || b.totalWrong - a.totalWrong)
              .slice(0, 10);

            if (sorted.length === 0) {
              return (
                <div className="text-center py-6 text-gray-400 dark:text-gray-500 text-sm">
                  <i className="fas fa-book-open text-3xl mb-2 block"></i>
                  暫無數據（此年級同學的錯題本目前沒有答錯過的題目）
                </div>
              );
            }
            return (
              <div className="space-y-2">
                {unresolved > 0 && (
                  <div className="text-[11px] text-amber-600 dark:text-amber-400 mb-1">
                    <i className="fas fa-triangle-exclamation mr-1"></i>
                    有 {unresolved} 筆錯題無法對應到題庫（題目可能已被編輯或移除），以下用題目編號顯示。
                  </div>
                )}
                {sorted.map((item, i) => {
                  const q = item.question;
                  const titleText = q
                    ? formatText(q.title || q.question || '（無題目文字）')
                    : `⚠️ 找不到題目（編號：${item.qId}）`;
                  const cat = q ? (q.category || '') : '';
                  const opts = q ? resolveOptions(q) : [];
                  const correctIdx = q ? resolveCorrectIndex(q.correctIndex) : -1;
                  return (
                    <div key={i} className="bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-700 rounded-lg p-3">
                      <div className="flex items-start gap-3">
                        <span className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-white shadow ${i === 0 ? 'bg-red-600' : i === 1 ? 'bg-red-500' : i === 2 ? 'bg-red-400' : 'bg-gray-400'}`}>
                          {i + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className={`text-sm font-medium leading-snug mb-1 ${q ? 'text-gray-800 dark:text-gray-100' : 'text-amber-700 dark:text-amber-400'}`}>
                            {titleText}
                          </p>

                          {q && q.question_img && (
                            <div className="my-2 inline-flex bg-white dark:bg-gray-800 rounded-lg p-1 border border-gray-100 dark:border-gray-600 max-w-full">
                              <LoadingImage src={q.question_img} alt="題目圖片"
                                className="max-h-40 object-contain rounded" minHeight="min-h-[80px]" />
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2 text-xs text-gray-500 dark:text-gray-400">
                            <span className="text-red-600 dark:text-red-400 font-bold">
                              <i className="fas fa-users mr-1"></i>{item.studentCount} 位同學
                            </span>
                            <span>・總錯 {item.totalWrong} 次</span>
                            {cat && (
                              <span className="bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full">
                                {cat}
                              </span>
                            )}
                          </div>

                          {q && opts.length > 0 && (
                            <details className="mt-2 group">
                              <summary className="cursor-pointer list-none select-none text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1">
                                <i className="fas fa-chevron-right transition-transform group-open:rotate-90"></i>
                                查看選項與答案
                              </summary>
                              <div className="mt-2 space-y-1">
                                {opts.map((opt, oi) => (
                                  <div key={oi} className={`flex items-start gap-2 text-xs p-1.5 rounded ${
                                    oi === correctIdx
                                      ? 'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 font-semibold border border-green-200 dark:border-green-800'
                                      : 'text-gray-600 dark:text-gray-300'
                                  }`}>
                                    <span className="flex-shrink-0 font-bold">{String.fromCharCode(65 + oi)}.</span>
                                    <span className="flex-1 break-words">{formatText(opt)}</span>
                                    {q[`opt_${oi}_img`] && (
                                      <LoadingImage src={q[`opt_${oi}_img`]} alt="選項圖片"
                                        className="max-h-16 object-contain rounded ml-1" minHeight="min-h-[40px]" />
                                    )}
                                    {oi === correctIdx && <span className="flex-shrink-0">✓</span>}
                                  </div>
                                ))}
                                {q.explanation && (
                                  <div className="p-2 bg-blue-50 dark:bg-blue-900/30 rounded text-xs text-blue-800 dark:text-blue-300 mt-1">
                                    <i className="fas fa-lightbulb mr-1"></i>
                                    {formatText(q.explanation)}
                                  </div>
                                )}
                              </div>
                            </details>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </CollapsibleSection>

        <button onClick={onBack} className="w-full bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-slate-500 text-gray-700 dark:text-gray-200 font-bold py-3 rounded-xl transition-colors">
          <i className="fas fa-arrow-left mr-2"></i>返回主頁
        </button>
      </div>
    </div>
  );
}

const ERROR_TAGS = [
  { id: 'careless',  label: '#粗心大意', color: 'bg-yellow-100 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-300 border-yellow-300 dark:border-yellow-700' },
  { id: 'concept',   label: '#概念模糊', color: 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 border-red-300 dark:border-red-700' },
  { id: 'vocab',     label: '#名詞忘記', color: 'bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-700' },
  { id: 'diagram',   label: '#圖表看不懂', color: 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700' },
  { id: 'trap',      label: '#題目陷阱', color: 'bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 border-orange-300 dark:border-orange-700' },
];

const SPACED_REP_DAYS = 7; // 超過幾天算記憶衰退

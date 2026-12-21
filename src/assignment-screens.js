/* ============================================================================
 * 🆕 老師任務管理畫面
 * ============================================================================ */
function AssignmentAdminScreen({ onBack, leaderboardData, currentUserName, onViewReport, onRefresh }) {
  const toast = useToast();
  const [title, setTitle] = useState('本週任務');
  const [count, setCount] = useState(20);
  const [dueDate, setDueDate] = useState('');
  const [creating, setCreating] = useState(false);
  // 🆕 自動循環設定
  const [recurrence, setRecurrence] = useState('none');
  const [recurrenceEndDate, setRecurrenceEndDate] = useState('');
  // 🆕 任務類型
  const [taskType, setTaskType] = useState('standard');         // standard | speedrun
  const [timeLimitMin, setTimeLimitMin] = useState(10);         // 限時（分鐘）
  const [targetCorrect, setTargetCorrect] = useState(15);       // 目標答對題數

  /* 🆕 範圍選擇器（仿主頁 UI） */
  const [enableCore, setEnableCore]             = useState(true);
  const [selectedChapters, setSelectedChapters] = useState([25]);
  const [enableElective, setEnableElective]     = useState(false);
  const [selectedElectives, setSelectedElectives] = useState([]);

 /* 🆕 目標學生選擇 */
  const [targetType, setTargetType]               = useState('All'); // All | F4 | F5 | F6 | Individual
  const [selectedStudents, setSelectedStudents]   = useState([]);
  const [studentSearch, setStudentSearch]         = useState('');
  const [studentFormFilter, setStudentFormFilter] = useState('All'); // 🆕 'All' | '4' | '5' | '6'

  /* 🆕 本地 assignments 狀態（樂觀更新用，立刻反映到 UI） */
  const [localAssignments, setLocalAssignments] = useState(
    () => (leaderboardData && leaderboardData.assignments) || []
  );

  /* 🆕 編輯模式：null = 建立新任務；object = 正在編輯現有任務 */
  const [editingAssignment, setEditingAssignment] = useState(null);

  /* 當雲端資料更新時同步本地狀態 */
  useEffect(() => {
    if (leaderboardData && leaderboardData.assignments) {
      setLocalAssignments(leaderboardData.assignments);
    }
  }, [leaderboardData]);

  const assignments = localAssignments;

  /* 全校學生清單（排除訪客與老師） */
 const allStudents = useMemo(() => {
    const users = (leaderboardData && leaderboardData.users) || [];
    const seen = new Map(); // canonicalKey → 顯示名(取遇到的最後一個)
    for (let i = 0; i < users.length; i++) {
      const n = String(users[i][0] || '').trim();
      if (!n || n === '訪客 (未登入)' || isTeacher(n)) continue;
      const key = normalizeNameForMatch(n);
      if (!key) continue;
      seen.set(key, n);
    }
    return Array.from(seen.values()).sort();
  }, [leaderboardData]);

  /* 依年級分組學生（顯示用）*/
  const studentsByForm = useMemo(() => {
    const groups = { '4': [], '5': [], '6': [], 'other': [] };
    for (let i = 0; i < allStudents.length; i++) {
      const s = allStudents[i];
      const f = getStudentForm(s);
      if (f === '4' || f === '5' || f === '6') groups[f].push(s);
      else groups.other.push(s);
    }
    return groups;
  }, [allStudents]);

  const filteredStudents = useMemo(() => {
    let list = allStudents;

    // 🆕 先依年級過濾
    if (studentFormFilter !== 'All') {
      list = list.filter(s => getStudentForm(s) === studentFormFilter);
    }

    // 再依關鍵字過濾
    if (studentSearch.trim()) {
      const kw = studentSearch.toLowerCase();
      list = list.filter(s =>
        String(s).toLowerCase().includes(kw) ||
        shortenName(s).toLowerCase().includes(kw)
      );
    }
    return list;
  }, [allStudents, studentSearch, studentFormFilter]);

  const toggleChapter = useCallback((num) => {
    setSelectedChapters(prev =>
      prev.includes(num) ? prev.filter(c => c !== num) : [...prev, num].sort((a, b) => a - b)
    );
  }, []);

  const toggleElective = useCallback((code) => {
    setSelectedElectives(prev =>
      prev.includes(code) ? prev.filter(c => c !== code) : [...prev, code].sort()
    );
  }, []);

  const toggleStudent = useCallback((name) => {
    setSelectedStudents(prev =>
      prev.includes(name) ? prev.filter(s => s !== name) : [...prev, name]
    );
  }, []);

  const selectFormStudents = useCallback((form) => {
    const list = studentsByForm[form] || [];
    setSelectedStudents(prev => {
      const set = new Set(prev);
      for (let i = 0; i < list.length; i++) set.add(list[i]);
      return Array.from(set);
    });
  }, [studentsByForm]);

  const buildScope = () => {
    const parts = [];
    if (enableCore && selectedChapters.length > 0) {
      parts.push(selectedChapters.map(c => `Ch.${c}`).join(','));
    }
    if (enableElective && selectedElectives.length > 0) {
      parts.push(selectedElectives.join(','));
    }
    return parts.join('|');
  };

  const buildTargetDesc = () => {
    if (targetType === 'All') return '全校';
    if (targetType === 'F4') return '中四 (F.4)';
    if (targetType === 'F5') return '中五 (F.5)';
    if (targetType === 'F6') return '中六 (F.6)';
    if (targetType === 'Individual') return `${selectedStudents.length} 位指定學生`;
    return '全校';
  };

  const handleCreate = async () => {
    if (!title.trim()) return toast('請輸入任務標題', 'warning', 3000);
    const scopeStr = buildScope();
    if (!scopeStr) return toast('請至少選擇一個章節或選修單元', 'warning', 3000);
    const cnt = Number(count);
    if (!cnt || cnt < 1 || cnt > 100) return toast('題數必須介於 1-100', 'warning', 3000);
    if (targetType === 'Individual' && selectedStudents.length === 0) {
      return toast('請至少選擇一位學生', 'warning', 3000);
    }

    let targetForm = 'All';
    let targetStudentList = [];
    if (targetType === 'F4') targetForm = '4';
    else if (targetType === 'F5') targetForm = '5';
    else if (targetType === 'F6') targetForm = '6';
    else if (targetType === 'Individual') targetStudentList = selectedStudents;

    setCreating(true);
    try {
      const result = await api.createAssignment({
        title: title.trim(),
        scope: scopeStr,
        questionCount: cnt,
        dueDate,
        createdBy: currentUserName,
        targetForm,
        targetStudents: targetStudentList,
        recurrence,
        recurrenceEndDate,
        // 🆕 任務類型欄位
        taskType,
        timeLimitMin: taskType === 'speedrun' ? Number(timeLimitMin) : null,
        targetCorrect: taskType === 'speedrun' ? Number(targetCorrect) : null
      });
      if (result.success) {
        toast(`🎉 任務成功！派給：${buildTargetDesc()}`, 'success', 4000);

        /* 🆕 樂觀更新：立即把新任務加進本地清單 */
        const optimistic = {
          id: result.id || `tmp_${Date.now()}`,
          title: title.trim(),
          scope: scopeStr,
          questionCount: cnt,
          dueDate,
          createdBy: currentUserName,
          targetForm,
          targetStudents: targetStudentList,
          active: true
        };
        setLocalAssignments(prev => [optimistic, ...prev]);

        // 重置表單
        setTitle('本週任務');
        setSelectedChapters([25]);
        setSelectedElectives([]);
        setEnableCore(true);
        setEnableElective(false);
        setCount(20);
        setDueDate('');
        setTargetType('All');
        setSelectedStudents([]);
        setRecurrence('none');         // 🆕
        setRecurrenceEndDate('');      // 🆕

        // 🆕 延遲拉雲端資料（給 Google Sheets 寫入時間）
        setTimeout(() => onRefresh(), 1800);
      } else {
        toast('任務失敗：' + (result.error || '未知錯誤'), 'error', 4000);
      }
    } catch (e) {
      console.error(e);
      toast('任務失敗，請檢查網路或 Apps Script 部署', 'error', 4000);
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (a) => {
    if (!confirm(`確定要停用任務「${a.title}」嗎？\n停用後學生將看不到此任務。`)) return;
    try {
      await api.toggleAssignment(a.id, false);
      toast('已停用任務', 'info', 2500);

      /* 🆕 樂觀更新：立即從本地清單移除 */
      setLocalAssignments(prev => prev.filter(x => x.id !== a.id));

      setTimeout(() => onRefresh(), 1500);
    } catch (e) {
      toast('操作失敗', 'error', 3000);
    }
  };

  /* 🆕 點擊「編輯」：把該任務資料填入表單 */
  const handleEdit = (a) => {
    setEditingAssignment(a);
    setTitle(a.title || '');
    setCount(a.questionCount || 20);
    setDueDate(a.dueDate ? String(a.dueDate).slice(0, 10) : '');
    setRecurrence(a.recurrence || 'none');
    setRecurrenceEndDate(a.recurrenceEndDate ? String(a.recurrenceEndDate).slice(0, 10) : '');
    setTaskType(a.taskType || 'standard');
    setTimeLimitMin(a.timeLimitMin || 10);
    setTargetCorrect(a.targetCorrect || 15);

    // 解析 scope → 章節 + 選修（兼容純選修任務如 "E3"）
    const tokens = parseScopeChapters(a.scope || '');
    const chapters = tokens
      .map(t => t.match(/^Ch\.\s*(\d+)$/i)?.[1])
      .filter(Boolean)
      .map(Number);
    const electives = tokens
      .filter(t => /^E\d+$/i.test(t))
      .map(t => t.toUpperCase());
    setEnableCore(chapters.length > 0);
    setSelectedChapters(chapters.length > 0 ? chapters : [25]);
    setEnableElective(electives.length > 0);
    setSelectedElectives(electives);

    // 解析 targetType
    if (a.targetStudents && Array.isArray(a.targetStudents) && a.targetStudents.length > 0) {
      setTargetType('Individual'); setSelectedStudents(a.targetStudents);
    } else if (a.targetForm === '4') { setTargetType('F4'); setSelectedStudents([]); }
    else if (a.targetForm === '5') { setTargetType('F5'); setSelectedStudents([]); }
    else if (a.targetForm === '6') { setTargetType('F6'); setSelectedStudents([]); }
    else { setTargetType('All'); setSelectedStudents([]); }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* 🆕 取消編輯：重置表單回預設 */
  const cancelEdit = () => {
    setEditingAssignment(null);
    setTitle('本週任務'); setCount(20); setDueDate('');
    setTargetType('All'); setSelectedStudents([]);
    setRecurrence('none'); setRecurrenceEndDate('');
    setTaskType('standard'); setTimeLimitMin(10); setTargetCorrect(15);
    setSelectedChapters([25]); setSelectedElectives([]);
    setEnableCore(true); setEnableElective(false);
  };

  /* 🆕 更新現有任務 */
  const handleUpdate = async () => {
    if (!title.trim()) return toast('請輸入任務標題', 'warning', 3000);
    const scopeStr = buildScope();
    if (!scopeStr) return toast('請至少選擇一個章節或選修單元', 'warning', 3000);
    const cnt = Number(count);
    if (!cnt || cnt < 1 || cnt > 100) return toast('題數必須介於 1-100', 'warning', 3000);
    if (targetType === 'Individual' && selectedStudents.length === 0)
      return toast('請至少選擇一位學生', 'warning', 3000);

    let targetForm = 'All', targetStudentList = [];
    if (targetType === 'F4') targetForm = '4';
    else if (targetType === 'F5') targetForm = '5';
    else if (targetType === 'F6') targetForm = '6';
    else if (targetType === 'Individual') targetStudentList = selectedStudents;

    setCreating(true);
    try {
      const result = await api.updateAssignment({
        assignmentId: editingAssignment.id,
        title: title.trim(), scope: scopeStr, questionCount: cnt,
        dueDate, targetForm, targetStudents: targetStudentList,
        recurrence, recurrenceEndDate, taskType,
        timeLimitMin: taskType === 'speedrun' ? Number(timeLimitMin) : null,
        targetCorrect: taskType === 'speedrun' ? Number(targetCorrect) : null
      });
      if (result.success) {
        toast('✅ 任務已更新！', 'success', 3000);
        setLocalAssignments(prev => prev.map(x =>
          x.id === editingAssignment.id
            ? { ...x, title: title.trim(), scope: scopeStr, questionCount: cnt,
                dueDate, targetForm, targetStudents: targetStudentList }
            : x
        ));
        cancelEdit();
        setTimeout(() => onRefresh(), 1800);
      } else {
        toast('更新失敗：' + (result.error || '未知錯誤'), 'error', 4000);
      }
    } catch (e) {
      console.error(e);
      toast('更新失敗，請檢查網路或 Apps Script 部署', 'error', 4000);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="w-full max-w-3xl px-4 pb-10">
      <div className="glass-panel p-6 rounded-2xl shadow-xl">
        <div className="flex items-center justify-between mb-4 border-b border-gray-200 dark:border-gray-700 pb-4">
          
          <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
            <i className="fas fa-paper-plane text-pink-500"></i>任務管理
          </h2>
          <span className="text-xs bg-pink-100 dark:bg-pink-900/40 text-pink-700 dark:text-pink-300 px-3 py-1 rounded-full font-bold">
            <i className="fas fa-user-tie mr-1"></i><PlayerAvatar name={currentUserName}/> {shortenName(currentUserName)}
          </span>
        </div>

        <div className={`mb-6 p-4 rounded-xl border ${editingAssignment ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800' : 'bg-pink-50 dark:bg-pink-900/20 border-pink-200 dark:border-pink-800'}`}>
          <h3 className="font-bold text-gray-800 dark:text-gray-100 mb-3 flex items-center gap-2">
            {editingAssignment
              ? <><i className="fas fa-edit text-blue-500"></i>編輯任務：{editingAssignment.title}</>
              : <><i className="fas fa-plus-circle text-pink-500"></i>建立新任務</>}
          </h3>

          {/* 任務標題 / 題數 / 截止日 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
            <div className="md:col-span-2">
              <label className="text-xs font-medium text-gray-600 dark:text-gray-300 block mb-1">任務標題</label>
              <input className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 text-sm"
                placeholder="例：第三週 Ch.25 練習" value={title} onChange={e => setTitle(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-gray-300 block mb-1">題數</label>
              <input type="number" min="1" max="100"
                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 text-sm"
                value={count} onChange={e => setCount(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-gray-300 block mb-1">截止日期 <span className="text-gray-400">(選填)</span></label>
              <input type="date"
                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 text-sm"
                value={dueDate} onChange={e => setDueDate(e.target.value)} />
            </div>
          </div>

          {/* 🆕 自動循環設定 */}
          <div className="mb-3 border rounded-xl p-3 bg-white dark:bg-gray-800 border-cyan-200 dark:border-cyan-800">
            <label className="font-bold text-gray-800 dark:text-gray-100 text-sm flex items-center gap-2 mb-2">
              <i className="fas fa-repeat text-cyan-500"></i>自動循環
              <span className="text-xs font-normal text-gray-400">（系統會自動派發新一輪任務）</span>
            </label>
            <div className="flex gap-2 flex-wrap mb-2">
              {[
                { id: 'none',    label: '不循環', icon: '🚫' },
                { id: 'daily',   label: '每日',   icon: '📅' },
                { id: 'weekly',  label: '每週',   icon: '🗓️' },
                { id: 'monthly', label: '每月',   icon: '📆' }
              ].map(opt => (
                <button key={opt.id} onClick={() => setRecurrence(opt.id)}
                  className={`text-xs py-2 px-3 rounded-md transition-all font-medium flex items-center gap-1 ${
                    recurrence === opt.id
                      ? 'bg-cyan-500 text-white shadow-md'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-cyan-100 dark:hover:bg-gray-600'
                  }`}>
                  <span>{opt.icon}</span>{opt.label}
                </button>
              ))}
            </div>
            {recurrence !== 'none' && (
              <div className="mt-2 pt-2 border-t border-cyan-200">
                <label className="text-xs font-medium text-gray-600 dark:text-gray-300 block mb-1">
                  循環結束日 <span className="text-gray-400">(選填，留白則持續循環)</span>
                </label>
                <input type="date"
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm"
                  value={recurrenceEndDate} onChange={e => setRecurrenceEndDate(e.target.value)} />
                <div className="mt-2 text-xs text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-900/20 p-2 rounded">
                  <i className="fas fa-info-circle mr-1"></i>
                  系統將每{recurrence === 'daily' ? '日' : recurrence === 'weekly' ? '週' : '月'}自動建立同樣設定的新任務
                  {recurrenceEndDate && `，至 ${recurrenceEndDate} 為止`}
                </div>
              </div>
            )}
          </div>

          {/* 🆕 任務類型選擇 */}
          <div className="mb-3 border rounded-xl p-3 bg-white dark:bg-gray-800 border-rose-200 dark:border-rose-800">
            <label className="font-bold text-gray-800 dark:text-gray-100 text-sm flex items-center gap-2 mb-2">
              <i className="fas fa-flag-checkered text-rose-500"></i>任務類型
            </label>
            <div className="flex gap-2 flex-wrap mb-2">
              <button onClick={() => setTaskType('standard')}
                className={`flex-1 min-w-[140px] text-left p-3 rounded-lg border-2 transition-all ${
                  taskType === 'standard'
                    ? 'bg-rose-50 dark:bg-rose-900/30 border-rose-400 dark:border-rose-600 shadow-sm'
                    : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:border-rose-200'
                }`}>
                <div className="font-bold text-sm text-gray-800 dark:text-gray-100">📝 標準練習</div>
                <div className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">完成指定題數即可</div>
              </button>
              <button onClick={() => setTaskType('speedrun')}
                className={`flex-1 min-w-[140px] text-left p-3 rounded-lg border-2 transition-all ${
                  taskType === 'speedrun'
                    ? 'bg-rose-50 dark:bg-rose-900/30 border-rose-400 dark:border-rose-600 shadow-sm'
                    : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:border-rose-200'
                }`}>
                <div className="font-bold text-sm text-gray-800 dark:text-gray-100">⏱️ 限時答對</div>
                <div className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">在時限內答對指定題數</div>
              </button>
            </div>

            {taskType === 'speedrun' && (
              <div className="mt-2 pt-2 border-t border-rose-200 grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-600 dark:text-gray-300 block mb-1">時間限制（分鐘）</label>
                  <input type="number" min="1" max="120" value={timeLimitMin}
                    onChange={e => setTimeLimitMin(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-600 dark:text-gray-300 block mb-1">目標答對題數</label>
                  <input type="number" min="1" max="100" value={targetCorrect}
                    onChange={e => setTargetCorrect(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm" />
                </div>
                <div className="col-span-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-900/20 p-2 rounded">
                  <i className="fas fa-stopwatch mr-1"></i>
                  學生需在 <b>{timeLimitMin} 分鐘</b>內答對 <b>{targetCorrect} 題</b>才算過關
                </div>
              </div>
            )}
          </div>

          {/* 🆕 範圍選擇器（核心課題） */}
          <div className={`mb-3 border rounded-xl p-3 transition-all ${enableCore ? 'bg-white dark:bg-gray-800 border-indigo-200 dark:border-indigo-700' : 'bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700'}`}>
            <label className="flex items-center justify-between cursor-pointer mb-2">
              <div className="flex items-center space-x-2">
                <input type="checkbox" checked={enableCore}
                  onChange={(e) => setEnableCore(e.target.checked)}
                  className="w-5 h-5 text-indigo-600 rounded focus:ring-indigo-500"/>
                <span className="font-bold text-gray-800 dark:text-gray-100 text-sm">核心課題 (Core)</span>
              </div>
              <span className="text-xs bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 px-2 py-1 rounded-full">
                Ch.{CONFIG.CHAPTER_RANGE.start} - {CONFIG.CHAPTER_RANGE.end}
              </span>
            </label>
            {enableCore && (
              <div className="mt-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                <div className="flex justify-between items-center mb-2">
                  <span className={`text-xs ${selectedChapters.length < 1 ? 'text-red-500 font-bold' : 'text-gray-500'}`}>
                    已選: {selectedChapters.length} 課
                  </span>
                  <div className="space-x-2">
                    <button onClick={() => setSelectedChapters([...ALL_CHAPTERS])} className="text-xs text-indigo-600 hover:underline">全選</button>
                    <span className="text-gray-300">|</span>
                    <button onClick={() => setSelectedChapters([])} className="text-xs text-gray-500 hover:underline">清空</button>
                  </div>
                </div>
                <div className="grid grid-cols-5 gap-1.5 max-h-32 overflow-y-auto pr-1 custom-scrollbar">
                  {ALL_CHAPTERS.map(num => (
                    <button key={num} onClick={() => toggleChapter(num)}
                      className={`text-xs py-1.5 rounded-md transition-all ${
                        selectedChapters.includes(num)
                          ? 'bg-indigo-600 text-white shadow-md transform scale-105'
                          : 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-300 hover:bg-gray-200'
                      }`}>
                      Ch.{num}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 🆕 範圍選擇器（選修單元） */}
          <div className={`mb-3 border rounded-xl p-3 transition-all ${enableElective ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800' : 'bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700'}`}>
            <label className="flex items-center justify-between cursor-pointer mb-2">
              <div className="flex items-center space-x-2">
                <input type="checkbox" checked={enableElective}
                  onChange={(e) => setEnableElective(e.target.checked)}
                  className="w-5 h-5 text-green-600 rounded focus:ring-green-500"/>
                <span className="font-bold text-gray-800 dark:text-gray-100 text-sm">選修單元 (Elective)</span>
              </div>
              <span className="text-xs bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300 px-2 py-1 rounded-full">
                {CONFIG.ELECTIVES.join(', ')}
              </span>
            </label>
            {enableElective && (
              <div className="mt-2 pt-2 border-t border-green-200/50">
                <div className="flex gap-2 flex-wrap">
                  {CONFIG.ELECTIVES.map(code => (
                    <button key={code} onClick={() => toggleElective(code)}
                      className={`text-sm py-2 px-4 rounded-md transition-all font-medium ${
                        selectedElectives.includes(code)
                          ? 'bg-green-600 text-white shadow-md transform scale-105'
                          : 'bg-white dark:bg-gray-800 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-400 hover:bg-green-100 dark:hover:bg-gray-700'
                      }`}>
                      {code}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 🆕 目標學生選擇 */}
          <div className="mb-3 border rounded-xl p-3 bg-white dark:bg-gray-800 border-amber-200 dark:border-amber-800">
            <label className="font-bold text-gray-800 dark:text-gray-100 text-sm flex items-center gap-2 mb-2">
              <i className="fas fa-bullseye text-amber-500"></i>任務對象
            </label>
            <div className="flex gap-2 flex-wrap mb-2">
              {[
                { id: 'All', label: '全校' },
                { id: 'F4',  label: '中四 (F.4)' },
                { id: 'F5',  label: '中五 (F.5)' },
                { id: 'F6',  label: '中六 (F.6)' },
                { id: 'Individual', label: '個別學生' }
              ].map(opt => (
                <button key={opt.id} onClick={() => setTargetType(opt.id)}
                  className={`text-xs py-2 px-3 rounded-md transition-all font-medium ${
                    targetType === opt.id
                      ? 'bg-amber-500 text-white shadow-md'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-amber-100 dark:hover:bg-gray-600'
                  }`}>
                  {opt.label}
                </button>
              ))}
            </div>

            {targetType === 'Individual' && (
              <div className="mt-2 pt-2 border-t border-amber-200">
                <input type="text" value={studentSearch} onChange={e => setStudentSearch(e.target.value)}
                  placeholder="🔍 搜尋學生姓名..."
                  className="w-full px-3 py-1.5 mb-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm" />

                {/* 🆕 年級過濾頁籤 */}
                <div className="flex gap-1 mb-2 flex-wrap">
                  {[
                    { id: 'All', label: '全部', count: allStudents.length },
                    { id: '4',   label: '中四同學', count: studentsByForm['4'].length },
                    { id: '5',   label: '中五同學', count: studentsByForm['5'].length },
                    { id: '6',   label: '中六同學', count: studentsByForm['6'].length }
                  ].map(f => (
                    <button key={f.id} onClick={() => setStudentFormFilter(f.id)}
                      className={`px-3 py-1 text-xs rounded-full font-medium transition-all flex items-center gap-1 ${
                        studentFormFilter === f.id
                          ? 'bg-blue-500 text-white shadow-sm'
                          : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-blue-100 dark:hover:bg-gray-600'
                      }`}>
                      {f.label}
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                        studentFormFilter === f.id
                          ? 'bg-white/30'
                          : 'bg-white dark:bg-gray-800'
                      }`}>
                        {f.count}
                      </span>
                    </button>
                  ))}
                </div>

                {/* 🆕 快捷操作（依當前過濾結果操作）*/}
                <div className="flex gap-2 flex-wrap mb-2 text-xs items-center">
                  <button
                    onClick={() => {
                      setSelectedStudents(prev => {
                        const set = new Set(prev);
                        for (let i = 0; i < filteredStudents.length; i++) set.add(filteredStudents[i]);
                        return Array.from(set);
                      });
                    }}
                    className="px-2 py-1 bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 rounded hover:bg-green-200 font-medium">
                    <i className="fas fa-check-double mr-1"></i>全選當前 {filteredStudents.length} 人
                  </button>
                  <button
                    onClick={() => {
                      setSelectedStudents(prev => {
                        const removeSet = new Set(filteredStudents);
                        return prev.filter(s => !removeSet.has(s));
                      });
                    }}
                    className="px-2 py-1 bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 rounded hover:bg-orange-200">
                    取消當前
                  </button>
                  <button onClick={() => setSelectedStudents([])} className="px-2 py-1 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded hover:bg-gray-200">
                    全部清空
                  </button>
                  <span className={`ml-auto px-2 py-1 rounded font-bold ${selectedStudents.length === 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                    已選 {selectedStudents.length} 人
                  </span>
                </div>

                <div className="max-h-48 overflow-y-auto custom-scrollbar grid grid-cols-2 md:grid-cols-3 gap-1 p-2 bg-gray-50 dark:bg-gray-900/30 rounded-lg border border-gray-200 dark:border-gray-700">
                  {filteredStudents.length === 0 ? (
                    <div className="col-span-full text-center text-gray-400 text-xs py-4">沒有符合的學生</div>
                  ) : filteredStudents.map(s => (
                    <button key={s} onClick={() => toggleStudent(s)}
                      className={`text-left text-xs px-2 py-1 rounded transition-all truncate ${
                        selectedStudents.includes(s)
                          ? 'bg-amber-500 text-white font-bold'
                          : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-amber-50 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700'
                      }`}>
                      {selectedStudents.includes(s) && <i className="fas fa-check mr-1"></i>}
                      <PlayerAvatar name={s}/> {shortenName(s)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 p-2 rounded">
              <i className="fas fa-info-circle mr-1"></i>
              此任務將派給：<b>{buildTargetDesc()}</b>
            </div>
          </div>

          <div className="flex gap-2 mt-2">
            {editingAssignment && (
              <button onClick={cancelEdit} disabled={creating}
                className="flex-1 py-2.5 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 font-bold rounded-lg transition flex items-center justify-center gap-2">
                <i className="fas fa-times"></i>取消編輯
              </button>
            )}
            <button onClick={editingAssignment ? handleUpdate : handleCreate} disabled={creating}
              className={`flex-1 py-2.5 disabled:opacity-50 text-white font-bold rounded-lg transition flex items-center justify-center gap-2 ${editingAssignment ? 'bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600' : 'bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600'}`}>
              {creating
                ? <><i className="fas fa-spinner fa-spin"></i>{editingAssignment ? '更新中...' : '建立中...'}</>
                : editingAssignment
                  ? <><i className="fas fa-save"></i>儲存更新</>
                  : <><i className="fas fa-paper-plane"></i>派發任務</>}
            </button>
          </div>
        </div>

        <h3 className="font-bold text-gray-800 dark:text-gray-100 mb-3 flex items-center gap-2">
          <i className="fas fa-list text-indigo-500"></i>已派發的任務
          <span className="text-xs bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full">
            {assignments.length} 份
          </span>
          <button onClick={() => onRefresh()} title="手動刷新"
            className="ml-auto text-xs text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 px-2 py-1 rounded">
            <i className="fas fa-sync-alt mr-1"></i>刷新
          </button>
        </h3>

        {assignments.length === 0 ? (
          <div className="text-center py-8 text-gray-400 dark:text-gray-500">
            <i className="fas fa-inbox text-3xl mb-2"></i>
            <p className="text-sm">尚未建立任何任務</p>
          </div>
        ) : (
          <div className="space-y-2 mb-4">
            {assignments.map(a => {
              let targetLabel = '全校';
              if (a.targetStudents && Array.isArray(a.targetStudents) && a.targetStudents.length > 0) {
                targetLabel = `${a.targetStudents.length} 位指定學生`;
              } else if (a.targetForm && a.targetForm !== 'All') {
                targetLabel = `中${{'4':'四','5':'五','6':'六'}[a.targetForm] || a.targetForm}`;
              }
              return (
                <div key={a.id} className="flex items-center justify-between bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-200 dark:border-gray-700 hover:shadow-md transition">
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-gray-800 dark:text-gray-100 truncate">{a.title}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 flex items-center gap-1 flex-wrap">
                      <span className="font-mono truncate max-w-xs" title={a.scope}>
                        {formatScopeShort(a.scope)}
                      </span>
                      <span>· {a.questionCount} 題</span>
                      <span>·</span>
                      <span className="text-amber-600 dark:text-amber-400">
                        <i className="fas fa-bullseye mr-0.5"></i>{targetLabel}
                      </span>
                      {a.dueDate && (
                        <span className="text-red-500">
                          <i className="fas fa-clock mr-0.5"></i>{String(a.dueDate).slice(0, 10)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <button onClick={() => onViewReport(a)}
                      className="px-3 py-1.5 bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold rounded transition">
                      <i className="fas fa-chart-bar mr-1"></i>成績單
                    </button>
                    <button onClick={() => handleEdit(a)} title="編輯此任務"
                      className="px-2 py-1.5 bg-blue-100 dark:bg-blue-900/40 hover:bg-blue-200 dark:hover:bg-blue-800 text-blue-600 dark:text-blue-300 text-xs rounded transition">
                      <i className="fas fa-edit"></i>
                    </button>
                    <button onClick={() => handleToggle(a)} title="停用此任務"
                      className="px-2 py-1.5 bg-gray-100 dark:bg-gray-700 hover:bg-red-100 dark:hover:bg-red-900/40 text-gray-500 hover:text-red-500 text-xs rounded transition">
                      <i className="fas fa-trash"></i>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <button onClick={onBack} className="w-full bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 font-bold py-3 rounded-xl transition-colors">
          <i className="fas fa-arrow-left mr-2"></i>返回主頁
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * 🆕 任務成績單畫面
 * ============================================================================ */
function AssignmentReportScreen({ assignment, onBack, leaderboardData }) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.getAssignmentReport(assignment.id)
      .then(d => setReport(d.submissions || []))
      .catch(() => setReport([]))
      .finally(() => setLoading(false));
  }, [assignment.id]);

 const allStudents = useMemo(() => {
    const users = (leaderboardData && leaderboardData.users) || [];
    const seen = new Map();
    for (let i = 0; i < users.length; i++) {
      const n = String(users[i][0] || '').trim();
      if (!n || n === '訪客 (未登入)' || isTeacher(n)) continue;
      const key = normalizeNameForMatch(n);
      if (!key) continue;
      seen.set(key, n);
    }
    let candidates = Array.from(seen.values());

    // 🆕 依任務目標過濾「應交名單」(全部用 canonical key 比對)
    if (assignment.targetStudents && Array.isArray(assignment.targetStudents) && assignment.targetStudents.length > 0) {
      const targetSet = new Set(
        assignment.targetStudents.map(t => normalizeNameForMatch(String(t || '')))
      );
      candidates = candidates.filter(n => targetSet.has(normalizeNameForMatch(n)));
    } else if (assignment.targetForm && assignment.targetForm !== 'All') {
      candidates = candidates.filter(n => getStudentForm(n) === String(assignment.targetForm));
    }
    return candidates;
  }, [leaderboardData, assignment]);

  if (loading) {
    return (
      <div className="w-full max-w-4xl px-4 pb-10">
        <div className="glass-panel p-10 rounded-2xl shadow-xl text-center">
          <i className="fas fa-spinner fa-spin text-3xl text-indigo-500 mb-3"></i>
          <p className="text-gray-600 dark:text-gray-300">成績單載入中...</p>
        </div>
      </div>
    );
  }

const submittedNames = new Set((report || []).map(r => normalizeNameForMatch(r.studentName)));
  const notSubmitted = allStudents.filter(n => !submittedNames.has(normalizeNameForMatch(n)));
  const sorted = (report || []).slice().sort((a, b) => b.accuracy - a.accuracy);
  const avgAcc = sorted.length > 0 ? sorted.reduce((s, r) => s + r.accuracy, 0) / sorted.length : 0;
  const avgTime = sorted.length > 0 ? sorted.reduce((s, r) => s + r.timeMs, 0) / sorted.length : 0;
  const submittedRate = allStudents.length > 0 ? Math.round(sorted.length / allStudents.length * 100) : 0;

  return (
    <div className="w-full max-w-4xl px-4 pb-10">
      <div className="glass-panel p-6 rounded-2xl shadow-xl">
        <div className="mb-4 border-b border-gray-200 dark:border-gray-700 pb-4">
          <h2 className="text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2 flex-wrap">
            <i className="fas fa-clipboard-check text-indigo-500"></i>{assignment.title}
            <span className="text-sm font-normal text-gray-500 dark:text-gray-400">· 全班成績單</span>
          </h2>
          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            <span className="font-mono break-all" title={assignment.scope}>
              {formatScopeShort(assignment.scope, 6)}
            </span> · {assignment.questionCount} 題
            {assignment.dueDate && <span className="ml-2">· 截止 {String(assignment.dueDate).slice(0, 10)}</span>}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <KPICard icon="✅" label="已交人數" value={`${sorted.length}/${allStudents.length}`} sub={`繳交率 ${submittedRate}%`} color={submittedRate >= 80 ? 'green' : submittedRate >= 50 ? 'orange' : 'red'} />
          <KPICard icon="🎯" label="平均正確率" value={`${avgAcc.toFixed(1)}%`} color={avgAcc >= 75 ? 'green' : avgAcc >= 60 ? 'orange' : 'red'} />
          <KPICard icon="⏱️" label="平均用時" value={formatTime(avgTime)} color="blue" />
          <KPICard icon="❌" label="未交人數" value={notSubmitted.length} color={notSubmitted.length === 0 ? 'green' : 'red'} />
        </div>

        {sorted.length === 0 ? (
          <div className="text-center py-8 bg-gray-50 dark:bg-gray-800/50 rounded-xl mb-4">
            <i className="fas fa-inbox text-3xl text-gray-400 mb-2"></i>
            <p className="text-gray-500 dark:text-gray-400 text-sm">尚未有學生提交</p>
          </div>
        ) : (
          <div className="overflow-x-auto custom-scrollbar mb-6">
            <table className="w-full text-sm min-w-[520px]">
              <thead>
                <tr className="text-gray-500 dark:text-gray-400 border-b-2 border-gray-200 dark:border-gray-700 text-xs">
                  <th className="text-left py-2 px-2 w-10">#</th>
                  <th className="text-left py-2 px-2">學生</th>
                  <th className="text-right py-2 px-2">分數</th>
                  <th className="text-right py-2 px-2">正確率</th>
                  <th className="text-right py-2 px-2">用時</th>
                  <th className="text-right py-2 px-2">提交時間</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((r, i) => (
                  <tr key={i} className="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50">
                    <td className="py-2 px-2 font-bold text-gray-400">{i + 1}</td>
                    <td className="py-2 px-2 font-medium text-gray-800 dark:text-gray-100"><PlayerAvatar name={r.studentName}/> {shortenName(r.studentName)}</td>
                    <td className="py-2 px-2 text-right font-mono">{r.score}/{r.total}
                      {typeof r.speedrunPassed === 'boolean' && (
                        <span className="block text-xs">{r.speedrunPassed ? '達標' : '未達標'}</span>
                      )}</td>
                    <td className={`py-2 px-2 text-right font-bold ${r.accuracy >= 80 ? 'text-green-600 dark:text-green-400' : r.accuracy >= 60 ? 'text-yellow-600 dark:text-yellow-400' : 'text-red-600 dark:text-red-400'}`}>
                      {r.accuracy}%
                    </td>
                    <td className="py-2 px-2 text-right text-gray-600 dark:text-gray-300">{formatTime(r.timeMs)}</td>
                    <td className="py-2 px-2 text-right text-[11px] text-gray-500">
                      {r.submittedAt ? new Date(r.submittedAt).toLocaleString('zh-HK', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {notSubmitted.length > 0 && (
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3 mb-4">
            <div className="font-bold text-red-700 dark:text-red-300 mb-2 text-sm flex items-center gap-1">
              <i className="fas fa-exclamation-circle"></i>尚未繳交（{notSubmitted.length} 人）
            </div>
            <div className="flex flex-wrap gap-1">
              {notSubmitted.map((n, i) => (
                <span key={i} className="text-xs bg-white dark:bg-red-900/40 text-red-700 dark:text-red-300 px-2 py-0.5 rounded border border-red-200 dark:border-red-800">
                  <PlayerAvatar name={n}/> {shortenName(n)}
                </span>
              ))}
            </div>
          </div>
        )}

        <button onClick={onBack} className="w-full bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 font-bold py-3 rounded-xl transition-colors">
          <i className="fas fa-arrow-left mr-2"></i>返回任務管理
        </button>
      </div>
    </div>
  );
}

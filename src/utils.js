/* ============================================================================
 * 【區塊 2】UTILITIES
 * ============================================================================ */

const { useState, useEffect, useMemo, useRef, useCallback, useContext, createContext, memo } = React;
const MotionLib = window.Motion || { motion: { div: 'div' }, AnimatePresence: ({children}) => children };
const { motion, AnimatePresence } = MotionLib;

function formatText(text) {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '    ');
}

function decodeJwtResponse(token) {
  const base64Url = token.split('.')[1];
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const jsonPayload = decodeURIComponent(
    atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')
  );
  return JSON.parse(jsonPayload);
}

function getHKDateString(dateObj) {
  const baseDate = dateObj || new Date();
  const utc = baseDate.getTime() + (baseDate.getTimezoneOffset() * 60000);
  const hk = new Date(utc + (3600000 * 8));
  const y = hk.getFullYear();
  const m = String(hk.getMonth() + 1).padStart(2, '0');
  const d = String(hk.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatTime(ms) {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function getQuestionId(q) {
  if (!q) return null;
  if (q.id !== undefined && q.id !== null && q.id !== '') return String(q.id);
  const title = q.title || q.question || '';
  if (!title) return null;
  return `${q.category || ''}::${String(title).slice(0, 80)}`;
}

// Legacy MCQ_Pool chapter names (40 -> 32) mapped to canonical names on read.
const LEGACY_CATEGORY_MAP = {
  'Ch.3 物質穿越細胞膜的活動': 'Ch.3 物質穿越細胞膜',
  'Ch.8 人體內物質的轉運': 'Ch.8 人體內的物質轉運',
  'Ch.8 人體體內物質的轉運': 'Ch.8 人體內的物質轉運',
  'Ch.11 細胞週期與分裂': 'Ch.11 細胞週期和分裂',
  'Ch.12 植物的生殖': 'Ch.12 有花植物的生殖',
  'Ch.13 人的生殖': 'Ch.13 人體的生殖',
  'Ch.27 生物科技': 'Ch.27 生物工程',
  'E4 生物工程的應用': 'E4 生物科技'
};

function normalizeCategoryName(category) {
  if (category === null || category === undefined) return '';
  const raw = String(category).trim();
  if (!raw) return '';
  const compact = raw
    .replace(/^Ch\.\s*(\d+)\s*/i, (_, num) => `Ch.${Number(num)} `)
    .replace(/^(E\d+)\s*/i, (_, code) => `${code.toUpperCase()} `)
    .replace(/\s+/g, ' ')
    .trim();
  return LEGACY_CATEGORY_MAP[compact] || LEGACY_CATEGORY_MAP[raw] || raw;
}

function isDseQuestion(q) {
  if (!q || typeof q !== 'object') return false;
  const id = String(q.id || '');
  const stem = String(q.title || q.question || '');
  const src = String(q.source || '');
  return /(?:^|[_\-\s])(?:hk)?dse(?:[_\-\s]|\d|$)/i.test(id)
    || /\b(?:HK)?DSE[\s\-_]*(?:20)?\d{2}/i.test(stem)
    || /\((?:HK)?DSE[^)]*\)/i.test(stem)
    || /\b(?:HK)?DSE\b/i.test(src);
}

function shortenName(fullName) {
  if (!fullName) return '';
  return String(fullName)
    .replace(/^\s*[4-6][A-Z]\d+\s*/i, '')
    .replace(/\s*\([\d\-]+\)(\s*[A-Za-z0-9]+)?\s*$/, '')
    .trim();
}

// 傳入該學生最近一次活動的日期字串 (YYYY-MM-DD)
function isGraduated(fullName, lastActiveDateStr) {
  if (getStudentForm(fullName) !== '6') return false;

  const now = new Date();
  const hkt = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Hong_Kong' }));

  const y = hkt.getFullYear();
  const gradYear = hkt.getMonth() >= 8 ? y + 1 : y;
  const gradDeadline = new Date(gradYear, 4, 31);

  if (hkt < gradDeadline) return false;

  if (lastActiveDateStr) {
    const [ly, lm, ld] = lastActiveDateStr.split('-').map(Number);
    if (ly) {
      const last = new Date(ly, lm - 1, ld);
      if (last >= gradDeadline) return false;
    }
  }
  return true;
}

function getStudentForm(fullName) {
  if (!fullName) return null;
  const match = String(fullName).match(/([4-6])[A-Z]\d+/i);
  return match ? match[1] : null;
}

// 從全名提取純英文姓名部分作為永久識別 key
function getCanonicalName(fullName) {
  if (!fullName) return fullName;
  return String(fullName).replace(/^[4-6][A-Z]\d+\s*/i, '').trim() || fullName;
}

function normalizeNameForMatch(name) {
  if (!name) return '';
  return shortenName(name)
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ');
}

/* ============================================================================
 * 🆕 跨學年身份 → 當前 form 對照
 * 以「最新一筆記錄」的班號決定學生現在屬於哪個 form,
 * 解決同一人有新舊兩種班號記錄時被算成兩個 form 的問題。
 * key 使用 normalizeNameForMatch,與後端 canonicalKey_ 完全一致。
 * ============================================================================ */
function buildStudentFormMap(records) {
  const latest = new Map(); // key → { form, displayName, dateStr }
  for (let i = 0; i < (records || []).length; i++) {
    const r = records[i];
    const rawName = String(r[1] || '').trim();
    if (!rawName || rawName === '訪客 (未登入)' || rawName === 'Guest') continue;

    const key = normalizeNameForMatch(rawName);
    if (!key) continue;

    const form = getStudentForm(rawName);
    const dateStr = extractRecordDateStr(r);
    const prev = latest.get(key);

    if (!prev) {
      latest.set(key, { form, displayName: rawName, dateStr: dateStr || '' });
    } else if (dateStr && dateStr >= prev.dateStr) {
      // 較新的記錄 → 更新 form 與顯示名(form 缺失時保留舊值)
      latest.set(key, {
        form: form || prev.form,
        displayName: rawName,
        dateStr
      });
    } else if (!prev.form && form) {
      // 舊記錄但補上先前缺失的 form
      prev.form = form;
    }
  }
  return latest;
}

// 查某人的「當前 form」:優先用記錄推導的最新 form,退回直接判斷
function resolveStudentForm(name, formMap) {
  if (!name) return null;
  if (formMap) {
    const hit = formMap.get(normalizeNameForMatch(name));
    if (hit && hit.form) return hit.form;
  }
  return getStudentForm(name);
}

/* 預先正規化老師名稱清單（模組載入時一次） */
const TEACHER_NORMALIZED_SET = new Set(CONFIG.TEACHER_NAMES.map(normalizeNameForMatch));

function isTeacher(name) {
  if (!name || name === '訪客 (未登入)') return false;
  const normalized = normalizeNameForMatch(name);
  return !!normalized && TEACHER_NORMALIZED_SET.has(normalized);
}

function getWeekStartHK(dateObj) {
  const baseDate = dateObj || new Date();
  const utc = baseDate.getTime() + (baseDate.getTimezoneOffset() * 60000);
  const hk = new Date(utc + (3600000 * 8));
  const day = hk.getDay();
  const diff = day === 0 ? 6 : day - 1;
  hk.setDate(hk.getDate() - diff);
  const y = hk.getFullYear();
  const m = String(hk.getMonth() + 1).padStart(2, '0');
  const d = String(hk.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const BATTLE_STD_TIME_PER_Q_MS = 30 * 1000;

function parseScopeCount(scopeStr) {
  if (!scopeStr || typeof scopeStr !== 'string' || !scopeStr.trim()) return 1;
  let count = 0;
  const parts = scopeStr.split('|');
  for (let i = 0; i < parts.length; i++) {
    const items = parts[i].trim().split(',');
    for (let j = 0; j < items.length; j++) {
      if (items[j].trim().length > 0) count++;
    }
  }
  return Math.max(1, count);
}

function parseScopeChapters(scopeStr) {
  if (!scopeStr || typeof scopeStr !== 'string') return [];
  return scopeStr.split('|').flatMap(p =>
    p.split(',').map(s => s.trim()).filter(Boolean)
  );
}

/* 🆕 縮短 scope 顯示，避免章節過多撐爆 UI */
function formatScopeShort(scopeStr, maxItems = 4) {
  if (!scopeStr) return '';
  const items = scopeStr.split('|').flatMap(p =>
    p.split(',').map(s => s.trim()).filter(Boolean)
  );
  if (items.length === 0) return '';
  if (items.length <= maxItems) return items.join(', ');
  return `${items.slice(0, maxItems).join(', ')} …等 ${items.length} 項`;
}

function calculateBattlePoint(correct, total, timeMs, scopeStr) {
  if (!total || total <= 0 || correct < 0) return 0;
  const baseScore       = correct * 100;
  const accuracy        = correct / total;
  const numCourses      = parseScopeCount(scopeStr);
  const scopeMultiplier = 1 + (numCourses - 1) * 0.15;
  const avgTimePerQMs   = timeMs / total;
  const speedMultiplier = avgTimePerQMs <= 0
    ? 1.5
    : Math.min(1.5, Math.max(1.0, BATTLE_STD_TIME_PER_Q_MS / avgTimePerQMs));
  return Math.round(baseScore * accuracy * scopeMultiplier * speedMultiplier);
}

function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}

/* 🆕 精簡版 safeDateStr */
function safeDateStr(raw) {
  if (raw === null || raw === undefined) return "";
  const s = String(raw).trim();
  if (!s) return "";

  let d = new Date(s);
  if (!isNaN(d.getTime())) return getHKDateString(d);

  const m1 = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (m1) {
    d = new Date(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
    if (!isNaN(d.getTime())) return getHKDateString(d);
  }

  const m2 = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (m2) {
    d = new Date(Number(m2[3]), Number(m2[2]) - 1, Number(m2[1]));
    if (!isNaN(d.getTime())) return getHKDateString(d);
  }
  return "";
}

/* 🆕 共用 helper：解析一筆紀錄的 score/total 並做範圍驗證 */
function parseScoreTotal(r) {
  const score = parseFloat(String(r[2] || '0').replace(/[^\d.]/g, '').trim()) || 0;
  const total = parseFloat(String(r[3] || '0').replace(/[^\d.]/g, '').trim()) || 0;
  if (total <= 0 || score < 0 || score > total) return null;
  return { score, total };
}

/* 🆕 共用 helper：從記錄物件解析出 HK 日期字串 */
function extractRecordDateStr(r) {
  const rawDate = String(r[7] || '').trim();
  if (rawDate) {
    const ds = safeDateStr(rawDate);
    if (ds) return ds;
  }
  if (r[0]) {
    const parsed = new Date(r[0]);
    if (!isNaN(parsed.getTime())) return getHKDateString(parsed);
  }
  return '';
}

function getLevelInfo(totalQuestions) {
  const { baseXp, increment, maxLevel } = CONFIG.LEVEL;
  let level = 1;
  let currentBoundary = 0;
  let nextBoundary = baseXp;

  while (totalQuestions >= nextBoundary && level < maxLevel) {
    level++;
    currentBoundary = nextBoundary;
    nextBoundary += baseXp + (level - 1) * increment;
  }

  const currentExp = totalQuestions - currentBoundary;
  const expNeeded = nextBoundary - currentBoundary;
  const progressPercent = level >= maxLevel ? 100 : Math.round((currentExp / expNeeded) * 100);
  const questionsToNextLevel = nextBoundary - totalQuestions;

  const tier = LEVEL_TITLES.find(t => level >= t.min);
  const titleName = tier ? tier.name : '生物新手';

  return {
    level,
    title: `Lv.${level} ${titleName}`,
    currentExp,
    expNeeded,
    progressPercent,
    questionsToNextLevel
  };
}

function parseUserData(userArr) {
  if (!userArr) return null;
  const base = {
    name: userArr[0],
    totalQuestions: parseInt(userArr[1]) || 0,
    lastLogin: userArr[2],
    storedStreak: parseInt(userArr[3]) || 0,
    coins: parseInt(userArr[4]) || 0,
  };
  for (let i = 0; i < SHOP_ITEMS.length; i++) {
    const item = SHOP_ITEMS[i];
    base[item.userField] = parseInt(userArr[item.col]) || 0;
  }
  return base;
}

// 🆕 用 normalizeNameForMatch 比對(與後端 canonicalKey_ 一致),跨學年改名也找得到
function findUser(leaderboardData, userName) {
  if (!leaderboardData || !leaderboardData.users || !userName) return null;
  const target = normalizeNameForMatch(userName);
  if (!target) return null;
  const u = leaderboardData.users.find(
    row => normalizeNameForMatch(String(row[0] || '').trim()) === target
  );
  return parseUserData(u);
}

function calculateActiveStreak(user, todayStr, yesterdayStr) {
  if (!user) return 0;
  const lastStr = safeDateStr(user.lastLogin);
  if (!lastStr) return 0;

  if (lastStr === todayStr || lastStr === yesterdayStr) return user.storedStreak;

  const [ty, tm, td] = todayStr.split("-").map(Number);
  const [ly, lm, ld] = lastStr.split("-").map(Number);
  if (!ly) return 0;
  const dToday = new Date(ty, tm - 1, td);
  const dLast  = new Date(ly, lm - 1, ld);
  const diffDays = Math.round(Math.abs(dToday - dLast) / (1000 * 3600 * 24));
  if (diffDays > 1 && user.shields >= (diffDays - 1)) return user.storedStreak;
  return 0;
}

function filterTodayMCQRecords(records, todayStr) {
  if (!records) return [];
  const out = [];
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const name = String(r[1] || "").trim();
    if (!name || name === "訪客 (未登入)" || name === "Guest") continue;
    const mode = String(r[6] || "").toLowerCase();
    if (!mode.includes('mc')) continue;

    const rowDateStr = String(r[7] || "").trim() === todayStr
      ? todayStr
      : extractRecordDateStr(r);
    if (rowDateStr !== todayStr) continue;

    const acc   = Number(r[5]);
    const time  = Number(r[4]);
    const total = Number(r[3]) || CONFIG.QUESTIONS_PER_SESSION;
    const score = Number(r[2]) || Math.round(acc / 100 * total);
    const scope = String(r[8] || '');
    const battlePoint = calculateBattlePoint(score, total, time, scope);
    out.push({ name, acc, time, score, total, scope, battlePoint });
  }
  return out;
}

function computeRankings(leaderboardData, currentUserName, currentRunRecord, currentRunSubmittedAt) {
  const records = (leaderboardData && leaderboardData.records) || [];
  const users   = (leaderboardData && leaderboardData.users)   || [];
  const todayStr  = getHKDateString();
  const weekStart = getWeekStartHK();

  const userTotalMap = new Map();
  for (let i = 0; i < users.length; i++) {
    const u = users[i];
    if (u[0]) userTotalMap.set(u[0], parseInt(u[1]) || 0);
  }

  let currentRunAlreadyInRecords = false;
  if (currentRunRecord && currentRunSubmittedAt) {
    const targetName  = currentRunRecord.name;
    const targetScore = currentRunRecord.score;
    const targetTotal = currentRunRecord.total;

    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const rName = String(r[1] || '').trim();
      if (rName !== targetName) continue;

      const rTs = r[0] ? new Date(r[0]).getTime() : 0;
      if (!rTs || Math.abs(rTs - currentRunSubmittedAt) > 90000) continue;

      const st = parseScoreTotal(r);
      if (!st) continue;

      if (st.score === targetScore && st.total === targetTotal) {
        currentRunAlreadyInRecords = true;
        break;
      }
    }
  }

  const candidates = filterTodayMCQRecords(records, todayStr);
  if (currentRunRecord && !currentRunAlreadyInRecords) candidates.push(currentRunRecord);

  const dailyMap = new Map();
  for (let i = 0; i < candidates.length; i++) {
    const rec = candidates[i];
    const old = dailyMap.get(rec.name);
    if (!old || rec.battlePoint > old.battlePoint) dailyMap.set(rec.name, rec);
  }

  const daily = Array.from(dailyMap.values())
    .map(r => ({ ...r, totalQuestions: userTotalMap.get(r.name) || 0 }))
    .sort((a, b) => b.battlePoint - a.battlePoint)
    .slice(0, 20);

  const weeklyMap = new Map();
  const hasServerWeekly = Array.isArray(leaderboardData && leaderboardData.weeklyCorrect);
  if (hasServerWeekly) {
    for (let i = 0; i < leaderboardData.weeklyCorrect.length; i++) {
      const entry = leaderboardData.weeklyCorrect[i];
      const name = String((entry && entry[0]) || "").trim();
      const count = Number(entry && entry[1]) || 0;
      if (!name || name === "訪客 (未登入)" || name === "Guest" || count <= 0) continue;
      weeklyMap.set(name, (weeklyMap.get(name) || 0) + count);
    }
  } else {
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const name = String(r[1] || "").trim();
      if (!name || name === "訪客 (未登入)" || name === "Guest") continue;
      const mode = String(r[6] || "").toLowerCase();
      if (!mode.includes('mc')) continue;

      const rowDateStr = extractRecordDateStr(r);
      if (!rowDateStr || rowDateStr < weekStart) continue;

      const score = Number(r[2]) || 0;
      weeklyMap.set(name, (weeklyMap.get(name) || 0) + score);
    }
  }

  if (currentRunRecord && !currentRunAlreadyInRecords && !hasServerWeekly &&
      currentRunRecord.name !== "訪客 (未登入)" && currentRunRecord.name !== "Guest") {
    weeklyMap.set(
      currentRunRecord.name,
      (weeklyMap.get(currentRunRecord.name) || 0) + (currentRunRecord.score || 0)
    );
  }

  const weeklyRank = Array.from(weeklyMap.entries())
    .map(([name, correctCount]) => ({
      name,
      correctCount,
      totalQuestions: userTotalMap.get(name) || 0
    }))
    .sort((a, b) => b.correctCount - a.correctCount || b.totalQuestions - a.totalQuestions)
    .slice(0, 20);

  return { daily, weeklyRank, todayStr, weekStart, currentRunAlreadyInRecords };
}

function getStudentRecords(records, userName) {
  if (!records || !userName) return [];
  // 🆕 統一用 normalizeNameForMatch 比對,跨學年新舊記錄都撈得到
  const targetKey = normalizeNameForMatch(userName);
  if (!targetKey) return [];

  const out = [];
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const rawName = String(r[1] || '').trim();
    if (normalizeNameForMatch(rawName) !== targetKey) continue;
    const mode = String(r[6] || '').toLowerCase();
    if (!mode.includes('mc')) continue;
    out.push(r);
  }
  return out;
}

function computeChapterStats(records=[], wrongBook, history=[]) {
  const campaign=history.filter(h=>h.event?.startsWith('campaign-') && h.category);
  if (!records?.length && !campaign.length) return [];
  records=records||[];
  const stats = {};
  function normalizeChapterKey(ch) {
    if (!ch) return ch;
    const normalized = normalizeCategoryName(ch);
    const m = normalized.match(/^Ch\.\s*(\d+)/i);
    if (m) return `Ch.${Number(m[1])}`;
    const el = normalized.match(/^(E\d+)\b/i);
    if (el) return el[1].toUpperCase();
    return normalized;
  }

  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const st = parseScoreTotal(r);
    if (!st) continue;
    const { score, total } = st;

    const scope = String(r[8] || '');
    const chapters = parseScopeChapters(scope);
    if (chapters.length === 0) continue;

    const perCorrect = score / chapters.length;
    const perTotal   = total / chapters.length;
    const confidenceWeight = 1 / chapters.length;

    for (let j = 0; j < chapters.length; j++) {
      const ch = normalizeChapterKey(chapters[j]);
      let s = stats[ch];
      if (!s) {
        s = stats[ch] = { correct: 0, total: 0, sessions: 0, confidence: 0 };
      }
      s.correct    += perCorrect;
      s.total      += perTotal;
      s.sessions   += 1;
      s.confidence += confidenceWeight;
    }
  }

  for (const answer of campaign) {
    const key=normalizeChapterKey(answer.category);
    const row=stats[key] ||= {correct:0,total:0,sessions:0,confidence:0};
    row.correct+=Number(answer.correct);
    row.total++;
    row.sessions++;
    row.confidence++;
  }

  if (wrongBook && typeof wrongBook === 'object' && !Array.isArray(wrongBook)) {
    const entries = Object.values(wrongBook);
    for (let k = 0; k < entries.length; k++) {
      const item = entries[k];
      const rawCh = (item.question && (item.question.category || item.question.chapter)) || '';
      const ch = normalizeChapterKey(rawCh);
      if (!ch) continue;

      const wrongCount   = item.wrongCount   || 1;
      const streak       = item.correctStreak || 0;

      const wbWeight = 1.5;
      const wbCorrect = streak * wbWeight;
      const wbTotal   = (streak + wrongCount) * wbWeight;
      const wbConfidence = wbWeight;

      if (stats[ch]) {
        stats[ch].correct    += wbCorrect;
        stats[ch].total      += wbTotal;
        stats[ch].confidence += wbConfidence;
      } else {
        stats[ch] = {
          correct:    wbCorrect,
          total:      wbTotal,
          sessions:   0,
          confidence: wbConfidence
        };
      }
    }
  }

  const result = Object.entries(stats).map(([chapter, s]) => {
    let accuracy = 0;
    if (s.total > 0) {
      accuracy = Math.max(0, Math.min(100, Math.round((s.correct / s.total) * 100)));
    }
    let reliability = 'low';
    if (s.confidence >= 3)      reliability = 'high';
    else if (s.confidence >= 1) reliability = 'medium';

    const m = chapter.match(/Ch\.(\d+)/);
    const chapterNum = m ? parseInt(m[1]) : null;

    return {
      chapter,
      chapterNum,
      accuracy,
      total: Math.round(s.total),
      attempts: s.sessions,
      reliability,
      confidenceScore: Math.round(s.confidence * 10) / 10
    };
  });

  result.sort((a, b) => {
    if (a.chapterNum !== null && b.chapterNum !== null) return a.chapterNum - b.chapterNum;
    if (a.chapterNum !== null) return -1;
    if (b.chapterNum !== null) return 1;
    return a.chapter.localeCompare(b.chapter);
  });

  return result;
}

/* 🆕 computeDailyBestBattle */
function computeDailyBestBattle(records, days) {
  const map = new Map();
  const now = new Date();

  for (let i = 0; i < (records || []).length; i++) {
    const r = records[i];
    const dateStr = extractRecordDateStr(r);
    if (!dateStr) continue;

    const st = parseScoreTotal(r);
    if (!st) continue;

    const timeMs  = Number(r[4]) || 0;
    const scope   = String(r[8] || '');
    const bp      = calculateBattlePoint(st.score, st.total, timeMs, scope);
    const accuracy = st.total > 0
      ? Math.max(0, Math.min(100, Math.round((st.score / st.total) * 100)))
      : 0;

    let s = map.get(dateStr);
    if (!s) {
      s = { battlePoint: -1, accuracy: 0, correct: 0, total: 0, attempts: 0 };
      map.set(dateStr, s);
    }
    s.attempts += 1;
    if (bp > s.battlePoint) {
      s.battlePoint = bp;
      s.accuracy    = accuracy;
      s.correct     = st.score;
      s.total       = st.total;
    }
  }

  const result = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const dStr = getHKDateString(d);
    const s = map.get(dStr);

    result.push({
      date:        dStr,
      label:       `${d.getMonth() + 1}/${d.getDate()}`,
      battlePoint: (s && s.battlePoint >= 0) ? s.battlePoint : null,
      accuracy:    (s && s.battlePoint >= 0) ? s.accuracy    : null,
      attempts:    s ? s.attempts : 0,
      correct:     s ? s.correct  : 0,
      total:       s ? s.total    : 0
    });
  }
  return result;
}

function collectImageUrls(question) {
  if (!question || typeof question !== 'object') return [];
  const urls = [];
  const keys = Object.keys(question);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const val = question[key];
    if (typeof key === 'string' && key.endsWith('_img') && typeof val === 'string' && val.trim()) {
      urls.push(val);
    }
  }
  return urls;
}

/* 🆕 真正的 LRU 圖片快取 */
const imageCache = new Map();
function preloadImage(url) {
  if (!url) return;
  if (imageCache.has(url)) {
    const existing = imageCache.get(url);
    imageCache.delete(url);
    imageCache.set(url, existing);
    return;
  }
  if (imageCache.size >= CONFIG.PRELOAD_CACHE_LIMIT) {
    imageCache.delete(imageCache.keys().next().value);
  }
  const img = new Image();
  img.src = url;
  imageCache.set(url, img);
}
function evictImageCache(url) {
  imageCache.delete(url);
}

/* 🆕 題目內容指紋與去重（確保單次練習絕不出現重複題目） */
function getQuestionFingerprint(q) {
  if (!q || typeof q !== 'object') return '';
  const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const stem = norm(q.title || q.question);
  const qImg = norm(q.question_img);
  const rawOpts = Array.isArray(q.options) && q.options.length
    ? q.options
    : [q.opt_0, q.opt_1, q.opt_2, q.opt_3, q.opt_4, q.opt_5];
  const optTexts = rawOpts.map(norm).filter(Boolean).sort();
  const optImgs = [0, 1, 2, 3, 4, 5].map(i => norm(q[`opt_${i}_img`])).filter(Boolean).sort();
  if (!stem && !qImg && optTexts.length === 0 && optImgs.length === 0) return '';
  return [stem, qImg, optTexts.join('|'), optImgs.join('|')].join('||');
}

function deduplicateQuestions(list) {
  if (!Array.isArray(list) || list.length <= 1) return Array.isArray(list) ? list.slice() : [];
  const seenIds = new Set();
  const seenFps = new Set();
  const unique = [];
  for (let i = 0; i < list.length; i++) {
    const q = list[i];
    if (!q) continue;
    const id = getQuestionId(q);
    const idKey = id ? String(id) : '';
    const fp = getQuestionFingerprint(q);
    if (idKey && seenIds.has(idKey)) continue;
    if (fp && seenFps.has(fp)) continue;
    if (idKey) seenIds.add(idKey);
    if (fp) seenFps.add(fp);
    unique.push(q);
  }
  return unique;
}

/* 🆕 章節對應互動模擬器（連結至 apps/simulation/） */
const CHAPTER_SIMULATIONS = {
  'Ch.2':  [
    { title: '顯微鏡模擬', path: 'apps/simulation/bio sim ch2 microscope simulation.html' },
    { title: '3D 細胞構造圖鑑', path: 'apps/simulation/cell-atlas-3d.html' }
  ],
  'Ch.3':  [
    { title: '3D 細胞構造圖鑑', path: 'apps/simulation/cell-atlas-3d.html' },
    { title: '流動鑲嵌膜模型', path: 'apps/simulation/bio sim ch3 membrane fluid mosaic model.html' },
    { title: '跨越細胞膜的活動', path: 'apps/simulation/bio sim ch3 inter-membrane.html' },
    { title: '滲透作用（薯條）', path: 'apps/simulation/bio sim ch3 osmosis dialysis potato strip.html' },
    { title: '滲透作用（透析管）', path: 'apps/simulation/bio sim ch3 osmosis dialysis tubing exp.html' }
  ],
  'Ch.4':  [{ title: '酵素反應模擬', path: 'apps/simulation/bio sim ch4 enzymatic reaction.html' }],
  'Ch.5':  [{ title: '食物試驗模擬', path: 'apps/simulation/bio sim ch5 food test.html' }],
  'Ch.6':  [{ title: '消化系統 VR', path: 'apps/simulation/Bio sim Ch.6 digestive system VR/index.html' }],
  'Ch.7':  [
    { title: '吸氣與呼氣機制', path: 'apps/simulation/bio sim ch7 inhalation and exhalation.html' },
    { title: '呼吸系統 VR', path: 'apps/simulation/Bio sim Ch.6 digestive system VR/index.html?theme=respiratory-system' }
  ],
  'Ch.10': [{ title: '植物運輸 VR', path: 'apps/simulation/Bio sim Ch.6 digestive system VR/index.html?theme=plant-transport' }],
  'Ch.11': [
    { title: '有絲與減數分裂', path: 'apps/simulation/bio sim ch11 mitosis and meiosis.html' },
    { title: '染色體與 DNA', path: 'apps/simulation/Bio sim Ch.11 ChromosomeToDNA/index.html' }
  ],
  'Ch.12': [{ title: '花的構造與傳粉', path: 'apps/simulation/bio sim ch12 flower simulation.html' }],
  'Ch.13': [{ title: '月經週期模擬', path: 'apps/simulation/bio sim E1 Ch4 Menstral cycle.html' }],
  'Ch.14': [{ title: '次生生長（木質部/韌皮部）', path: 'apps/simulation/bio sim ch14 secondary growth xylem phloem.html' }],
  'Ch.15': [
    { title: '瞳孔與晶狀體調節', path: 'apps/simulation/bio sim ch15 pupill and lens.html' },
    { title: '近視與遠視矯正', path: 'apps/simulation/bio sim ch15 myopia and long sight.html' },
    { title: '紅色邊界（色覺測試）', path: 'apps/simulation/Bio sim red-boundary.html' }
  ],
  'Ch.16': [{ title: '突觸傳遞機制', path: 'apps/simulation/bio sim ch16 synaptic activity.html' }],
  'Ch.17': [{ title: '屈肌與伸肌拮抗', path: 'apps/simulation/bio sim ch16 flexor and extensor .html' }],
  'Ch.18': [{ title: '體內平衡模擬', path: 'apps/simulation/bio sim ch18 homeostasis.html' }],
  'Ch.19': [{ title: '生態系統 VR', path: 'apps/simulation/Bio sim Ch.6 digestive system VR/index.html?theme=ecosystem' }],
  'Ch.20': [{ title: '卡爾文與克雷布斯循環', path: 'apps/simulation/bio sim ch20_21 calvin and kerbs.html' }],
  'Ch.21': [{ title: '卡爾文與克雷布斯循環', path: 'apps/simulation/bio sim ch20_21 calvin and kerbs.html' }],
  'Ch.22': [{ title: '動脈粥樣硬化視覺化', path: 'apps/simulation/Bio sim Ch.24 atherosclerosis-visualization/index.html' }],
  'Ch.23': [{ title: '3D 病毒模型', path: 'apps/simulation/Bio sim Ch.28 3Dvirus/index.html' }],
  'Ch.24': [
    { title: '人體防禦遊戲', path: 'apps/simulation/Bio sim ch24 body defense game.html' },
    { title: '炎症反應模擬', path: 'apps/simulation/Bio sim Ch.26 inflammation-response/index.html' }
  ],
  'Ch.25': [
    { title: '孟德爾遺傳定律', path: 'apps/simulation/bio sim ch25 mendels law chromosome mendel.html' },
    { title: '紅色邊界（色覺遺傳）', path: 'apps/simulation/Bio sim red-boundary.html' }
  ],
  'Ch.26': [
    { title: '染色體與 DNA', path: 'apps/simulation/Bio sim Ch.11 ChromosomeToDNA/index.html' },
    { title: '蛋白質合成模擬', path: 'apps/simulation/bio sim ch26 protein synthesis.html' },
    { title: 'DNA 到胜肽 3D', path: 'apps/simulation/Bio sim ch26 DNAtoPeptideWith3D.html' }
  ],
  'Ch.27': [{ title: '重組 DNA 技術', path: 'apps/simulation/bio sim E4 recombinant DNA.html' }],
  'Ch.28': [{ title: '3D 病毒模型', path: 'apps/simulation/Bio sim Ch.28 3Dvirus/index.html' }],
  'Ch.29': [{ title: '演化與自然選擇', path: 'apps/simulation/bio sim ch29 Evolution.html' }],
  'Ch.30': [{ title: '演化與自然選擇', path: 'apps/simulation/bio sim ch29 Evolution.html' }],
  'E1': [
    { title: '滲透調節 ADH', path: 'apps/simulation/bio sim E1 Ch1 Osmoregulation ADH.html' },
    { title: '超濾與選擇性重吸收', path: 'apps/simulation/bio sim E1 Ch1 Osmoregulation reabsorption.html' },
    { title: '體溫調節', path: 'apps/simulation/bio sim E1 Ch2 Thermoregulation .html' },
    { title: '心輸出量與呼吸調節', path: 'apps/simulation/bio sim E1 Ch3 Cardiac output and respiratory regulation.html' },
    { title: '月經週期模擬', path: 'apps/simulation/bio sim E1 Ch4 Menstral cycle.html' }
  ],
  'E4': [{ title: '重組 DNA 技術', path: 'apps/simulation/bio sim E4 recombinant DNA.html' }]
};

function getSimulationsForCategory(category) {
  if (!category) return [];
  const str = String(category);
  const chMatch = str.match(/Ch\.\s*(\d+)/i);
  if (chMatch) return CHAPTER_SIMULATIONS[`Ch.${Number(chMatch[1])}`] || [];
  const elMatch = str.match(/^(E\d+)\b/i);
  if (elMatch) return CHAPTER_SIMULATIONS[elMatch[1].toUpperCase()] || [];
  return [];
}

/* 🆕 輕量 Web Audio 音效（零外部音檔依賴） */
let __quizAudioCtx = null;
function playQuizSound(kind) {
  try {
    if (localStorage.getItem('bio_sound_fx') === 'false') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!__quizAudioCtx) __quizAudioCtx = new AudioCtx();
    const ctx = __quizAudioCtx;
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    const playTone = (freq, startOffset, duration, type = 'sine', gainVal = 0.09) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };
    if (kind === 'combo') {
      playTone(523.25, 0, 0.11, 'triangle', 0.10);
      playTone(659.25, 0.08, 0.12, 'triangle', 0.10);
      playTone(783.99, 0.16, 0.18, 'triangle', 0.11);
    } else if (kind === 'correct') {
      playTone(587.33, 0, 0.10, 'sine', 0.09);
      playTone(880.0, 0.07, 0.15, 'sine', 0.09);
    } else if (kind === 'wrong') {
      playTone(220, 0, 0.18, 'sawtooth', 0.05);
    }
  } catch (_) {}
}

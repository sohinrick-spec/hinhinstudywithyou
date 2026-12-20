/* ============================================================================
 * 【區塊 1】CONFIG
 * ============================================================================ */

const CONFIG = {
  GOOGLE_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbxYIREG3e8h7tt0t-bWEPUg17yOAnPhWI99eViAW2pZyOzKYa3FbLlsOVbuDFgRpXpcRQ/exec",
  QUESTION_API_URL: "https://script.google.com/macros/s/AKfycbxYIREG3e8h7tt0t-bWEPUg17yOAnPhWI99eViAW2pZyOzKYa3FbLlsOVbuDFgRpXpcRQ/exec?action=questions",
  GOOGLE_CLIENT_ID: "1009693128680-5g65g888ss72cqr8dkdl84ci77rc7qv1.apps.googleusercontent.com",
  ALLOWED_EMAIL_DOMAIN: "@tcss.edu.hk",
  QUESTIONS_PER_SESSION: 20,
  CHAPTER_RANGE: { start: 2, end: 30 },
  ELECTIVES: ['E1', 'E2', 'E3', 'E4'],
  GAME_MODE: '20mc',
  TEACHER_NAMES: ['Chi Hin So','Siu Yi Koo'],
  ANTI_CHEAT: {
  minTimeMs: 30000,
  minTimePerQuestionMs: 800,
  maxTooFastQuestions: 5,
  maxTabSwitches: 3,
  warnOnTabSwitch: true
},
  LEVEL: { baseXp: 40, increment: 20, maxLevel: 100 },
  MAX_SHIELDS: 3,
  PRELOAD_AHEAD: 3,
  PRELOAD_CACHE_LIMIT: 200,
  GOOGLE_SIGNIN_MAX_ATTEMPTS: 100,
  WRONG_BOOK_MASTERY_THRESHOLD: 5,
  STORAGE: {
    username: 'bio_revise_username',
    darkMode: 'bio_revise_dark_mode',
    wrongBookPrefix: 'bio_wrongbook_'
  },
  DAILY_QUESTS: [
    { id: 'quest_60q',    label: '自選挑戰：今日完成 60 題',         icon: '📚', reward: 30,  check: (stats) => stats.todayTotal >= 60 },
    { id: 'quest_perfect', label: '任一測驗達到 100% 正確率', icon: '🎯', reward: 50,  check: (stats) => stats.hadPerfect },
    { id: 'quest_10wrong', label: '到期錯題重溫答對 5 題',          icon: '🗑️', reward: 40,  check: (stats) => (stats.wrongReviewed ?? stats.wrongRemoved ?? 0) >= 5 },
  ]
};

// Numeric levels and experience boundaries are unchanged.
const LEVEL_TITLES = [
  [100,'教科書都要問我'],[90,'細胞界終身教授'],[80,'全校供應 ATP'],
  [70,'生物鐘校時師'],[60,'演化論老行尊'],[50,'食物鏈頂層住戶'],
  [40,'核糖體廠長'],[30,'染色體點算員'],[25,'免疫系統保安隊長'],
  [20,'線粒體發電王'],[15,'有絲分裂咁忙'],[10,'酵素加速中'],
  [7,'葉綠體曬命員'],[5,'顯微鏡調焦師'],[3,'細胞膜看更'],
  [2,'燒杯洗碗工'],[1,'啱啱瞓醒嘅細胞']
].map(([min,name])=>({min,name}));

const SHOP_ITEMS = [
  {
    id: 'shield', userField: 'shields', col: 5, badgeLabel: '持有護盾', unit: '',
    icon: '🛡️', name: '防斷火盾牌', desc: '忘記登入也不怕！結算與寵物小家會自動運用護盾抵銷缺席扣分。',
    price: 500, color: 'blue', maxOwn: CONFIG.MAX_SHIELDS,
    maxOwnMsg: `⚠️ 護盾最多只能持有 ${CONFIG.MAX_SHIELDS} 個喔！`
  },
  {
    id: 'doubleXP', userField: 'doubleXP', col: 6, badgeLabel: '雙倍卡剩餘', unit: '題',
    icon: '✨', name: '雙倍經驗卡', desc: '接下來的 20 題，每題結算時可獲得 2 點 XP（加速升級用）。',
    price: 200, color: 'purple'
  },
  {
    id: 'skip', userField: 'skipCards', col: 7, badgeLabel: '跳題卡', unit: '張',
    icon: '🃏', name: '跳題卡', desc: '遇到不會的題目？單次跳過！',
    price: 200, color: 'green'
  }
];

/* 預建所有可選章節清單，避免每次 render 重建 */
const ALL_CHAPTERS = (() => {
  const arr = [];
  for (let i = CONFIG.CHAPTER_RANGE.start; i <= CONFIG.CHAPTER_RANGE.end; i++) arr.push(i);
  return arr;
})();

// Each title points to a visible count. Old completion thresholds retain
// their IDs and are measured with the original level progress counter.
const ACHIEVEMENT_TIERS = [
  ['first_100','溫咗先瞓','xp',100,'累積 XP'],
  ['first_500','有溫書嘅證人','xp',500,'累積 XP'],
  ['first_1000','題庫常住居民','xp',1000,'累積 XP'],
  ['first_2000','溫書界長跑王','xp',2000,'累積 XP'],
  ['sprout','答啱一題先','mc',1,'MC 答啱題數'],
  ['hundred','百發有中','mc',100,'MC 答啱題數'],
  ['factory','答案製造機','mc',500,'MC 答啱題數'],
  ['legend','題庫見到我都攰','mc',5000,'MC 答啱題數'],
  ['concept','滲透入腦','concepts',1,'曾掌握概念'],
  ['mind','腦容量擴建中','concepts',10,'曾掌握概念'],
  ['scholar','知識多到要分裂','concepts',30,'曾掌握概念'],
  ['steady','星期日都開工','streak',7,'連續完成每日計劃天數'],
  ['month','生物鐘叫我溫書','streak',30,'連續完成每日計劃天數'],
  ['pal','寵物御用按摩師','bond',20,'寵物最高親密度'],
  ['keeper','全職鏟屎官','bond',100,'寵物最高親密度'],
  ['firstHit','路過打一下','peak',1,'BOSS 單日傷害'],
  ['snack','BOSS 當我係蚊','peak',10,'BOSS 單日傷害'],
  ['strong','抗體加班中','peak',100,'BOSS 單日傷害'],
  ['win','免疫系統援軍','wins',1,'有造成傷害嘅討伐勝場'],
  ['hunter','病原體黑名單常客','wins',10,'有造成傷害嘅討伐勝場'],
  ['collector','圖鑑集郵局局長','forms',7,'收集 BOSS 種類'],
  ['rescue','錯題回收員','recovered',10,'已重溫答啱嘅不同錯題'],
  ['recycle','錯題回收站站長','recovered',100,'已重溫答啱嘅不同錯題'],
  ['dna','DNA 拆得掂','dna',1,'曾掌握「核酸與複製」'],
  ['cells','細胞界地產代理','cells',1,'曾掌握「細胞結構」']
];

/* 🆕 班級正確率分布區間提升至模組層級 */
const CLASS_DIST_BINS = [
  { label: '0-40%',   min: 0,  max: 40,      color: 'bg-red-500' },
  { label: '40-60%',  min: 40, max: 60,      color: 'bg-orange-400' },
  { label: '60-75%',  min: 60, max: 75,      color: 'bg-yellow-400' },
  { label: '75-90%',  min: 75, max: 90,      color: 'bg-green-400' },
  { label: '90-100%', min: 90, max: 100.01,  color: 'bg-emerald-500' }
];

/* 🆕 班級表單過濾選項 */
const FORM_TABS = [
  { id: 'All', label: '全校總覽' },
  { id: '4',   label: '中四 (F.4)' },
  { id: '5',   label: '中五 (F.5)' },
  { id: '6',   label: '中六 (F.6)' }
];

/* 🆕 Toast 樣式（提升至模組層級，避免在 Provider 內重建） */
const TOAST_TYPE_STYLE = {
  info:    { bg: 'bg-indigo-500', border: 'border-indigo-600', icon: 'fa-circle-info' },
  success: { bg: 'bg-green-500',  border: 'border-green-600',  icon: 'fa-circle-check' },
  warning: { bg: 'bg-yellow-500', border: 'border-yellow-600', icon: 'fa-triangle-exclamation' },
  error:   { bg: 'bg-red-500',    border: 'border-red-600',    icon: 'fa-circle-xmark' }
};

/* 🆕 KPI 卡片顏色對照（提升至模組層級） */
const KPI_COLOR_MAP = {
  blue:   'from-blue-500 to-cyan-500',
  green:  'from-green-500 to-emerald-500',
  purple: 'from-purple-500 to-pink-500',
  orange: 'from-orange-500 to-amber-500',
  indigo: 'from-indigo-500 to-purple-500',
  red:    'from-red-500 to-pink-500'
};


const ERROR_TAGS = [
  { id: 'careless',  label: '#粗心大意', color: 'bg-yellow-100 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-300 border-yellow-300 dark:border-yellow-700' },
  { id: 'concept',   label: '#概念模糊', color: 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 border-red-300 dark:border-red-700' },
  { id: 'vocab',     label: '#名詞忘記', color: 'bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-700' },
  { id: 'diagram',   label: '#圖表看不懂', color: 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700' },
  { id: 'trap',      label: '#題目陷阱', color: 'bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 border-orange-300 dark:border-orange-700' },
  { id: 'sure_wrong', label: '#自信誤區', color: 'bg-pink-100 dark:bg-pink-900/40 text-pink-700 dark:text-pink-300 border-pink-300 dark:border-pink-700' },
];

const SPACED_REP_DAYS = 7; // 超過幾天算記憶衰退

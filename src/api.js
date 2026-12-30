/* ============================================================================
 * API SERVICE
 * Authenticated calls to the main Apps Script endpoint.
 * A verified school sign-in can issue a revocable 30-day app session.
 * ============================================================================ */

let __ADMIN_TOKEN__ = null;
const GOOGLE_CREDENTIAL_KEY = "hinhin_google_credential";

let inMemoryGoogleCredential_ = null;
const APP_SESSION_KEY = "hinhin_app_session_v1";
let pendingAppSession_ = null;
let nextSessionAttemptAt_ = 0;

function getAppSession_() {
  try {
    const session = JSON.parse(localStorage.getItem(APP_SESSION_KEY));
    if (/^[a-f0-9]{64}$/.test(session?.token) && session.expiresAt > Date.now()) return session;
  } catch (_) {}
  return null;
}

// Older releases stored the token without its verified account name.
async function restoreSessionOwner_() {
  const session = getAppSession_();
  if (!session || session.name) return session;
  const response = await sendMainApi_({action:'get_app_session', appSession: session.token});
  const data = await response.json();
  if (getAppSession_()?.token !== session.token) return null;
  if (data.authRequired) { clearAppSession_(session.token); return null; }
  if (!response.ok || data.result !== 'success' || !data.name) throw new Error('登入狀態暫時未能載入');
  session.name = data.name;
  localStorage.setItem(APP_SESSION_KEY, JSON.stringify(session));
  window.dispatchEvent(new CustomEvent('google-authenticated'));
  return session;
}

function accountCredential_(name) {
  const session = getAppSession_();
  if (session) return session.name?.trim() === name.trim() ? session.token : null;
  const credential = getGoogleCredential_();
  return credential && decodeJwtResponse(credential).name?.trim() === name.trim() ? credential : null;
}

function clearAppSession_(token) {
  try {
    const session = JSON.parse(localStorage.getItem(APP_SESSION_KEY));
    if (session?.token === token) localStorage.removeItem(APP_SESSION_KEY);
  } catch (_) {}
}

function sendMainApi_(payload, keepalive = false) {
  return fetch(CONFIG.GOOGLE_SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
    keepalive
  });
}

function revokeAppSession_(token) {
  if (!token) return;
  void sendMainApi_({ action: "revoke_app_session", appSession: token }, true).catch(() => {});
}

function rememberSchoolSignIn_(googleCredential) {
  if (pendingAppSession_ || getAppSession_() || Date.now() < nextSessionAttemptAt_) return;
  nextSessionAttemptAt_ = Date.now() + 30_000;
  const token = [...crypto.getRandomValues(new Uint8Array(32))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
  pendingAppSession_ = sendMainApi_({ action: "create_app_session", googleCredential, newSession: token })
    .then(async response => {
      const data = await response.json();
      if (!response.ok || data.result !== "success" || !(data.expiresAt > Date.now())) return;
      if (getGoogleCredential_() === googleCredential) {
        try {
          localStorage.setItem(APP_SESSION_KEY, JSON.stringify({ token, name: data.name, expiresAt: data.expiresAt }));
          window.dispatchEvent(new CustomEvent('app-session-ready'));
          return;
        } catch (_) { /* Use the current Google credential if storage is unavailable. */ }
      }
      revokeAppSession_(token);
    })
    .catch(() => {})
    .finally(() => { pendingAppSession_ = null; });
}

function clearStoredGoogleCredential_() {
  inMemoryGoogleCredential_ = null;
  try { localStorage.removeItem(GOOGLE_CREDENTIAL_KEY); } catch (_) {}
  try { sessionStorage.removeItem(GOOGLE_CREDENTIAL_KEY); } catch (_) {}
}

function getGoogleCredential_() {
  let token = inMemoryGoogleCredential_;
  try {
    token = localStorage.getItem(GOOGLE_CREDENTIAL_KEY) || sessionStorage.getItem(GOOGLE_CREDENTIAL_KEY) || token;
  } catch (_) {}
  if (!token) return null;
  try {
    const payload = decodeJwtResponse(token);
    if (Number(payload.exp) * 1000 > Date.now()) {
      try {
        localStorage.setItem(GOOGLE_CREDENTIAL_KEY, token);
        sessionStorage.removeItem(GOOGLE_CREDENTIAL_KEY);
      } catch (_) {}
      return token;
    }
  } catch (_) {}
  clearStoredGoogleCredential_();
  return null;
}

function googleSignInRequired_() {
  const error = new Error("請使用學校 Google 帳戶登入以同步進度。");
  error.authRequired = true;
  return error;
}

async function postMainApi_(payload) {
  const appSession = getAppSession_();
  if (appSession) {
    const response = await sendMainApi_({ ...payload, appSession: appSession.token });
    const result = await response.clone().json().catch(() => null);
    if (!result?.authRequired) return response;
    clearAppSession_(appSession.token);
    const replacement = getAppSession_();
    if (replacement) throw googleSignInRequired_();
    const fallback = getGoogleCredential_();
    if (!fallback || decodeJwtResponse(fallback).name?.trim() !== appSession.name?.trim()) {
      window.dispatchEvent(new CustomEvent('google-auth-cleared'));
      throw googleSignInRequired_();
    }
  }

  const googleCredential = getGoogleCredential_();
  if (!googleCredential) throw googleSignInRequired_();
  rememberSchoolSignIn_(googleCredential);
  const response = await sendMainApi_({ ...payload, googleCredential });
  const result = await response.clone().json().catch(() => null);
  if (result?.authRequired && googleCredential === getGoogleCredential_()) {
    clearStoredGoogleCredential_();
    __ADMIN_TOKEN__ = null;
  }
  if (result?.authRequired) throw googleSignInRequired_();
  return response;
}

async function postCheckedMainApi_(payload) {
  const response = await postMainApi_(payload);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const result = await response.json();
  if (result?.result !== 'success') {
    const error = new Error(result?.message || result?.error || '伺服器未接受請求');
    error.serverRejected = !result?.retryable && !result?.authRequired && !/繁忙|稍後|暫時/.test(error.message);
    throw error;
  }
  return result;
}

window.addEventListener('storage', event => {
  if (![APP_SESSION_KEY, GOOGLE_CREDENTIAL_KEY, null].includes(event.key)) return;
  if (event.key !== APP_SESSION_KEY) {
    inMemoryGoogleCredential_ = null;
    try { sessionStorage.removeItem(GOOGLE_CREDENTIAL_KEY); } catch (_) {}
  }
  __ADMIN_TOKEN__ = null;
  window.dispatchEvent(new CustomEvent(getAppSession_() || getGoogleCredential_() ? "google-authenticated" : "google-auth-cleared"));
});

function mergeQuestionBank(liveQuestions, supplement, questionCorrections) {
  // The deployed question feed can lag behind MCQ_Pool. Prefer live rows when present.
  const liveIds = new Set(liveQuestions.map(question => String(question.id)));
  const corrections = new Map(questionCorrections.map(correction => [correction.id, correction]));
  const applyCorrection = question => {
    const correction = corrections.get(question.id);
    if (!correction) return question;
    const updates = Object.fromEntries(Object.entries(correction.after).filter(
      ([field]) => question[field] === correction.before[field] || (field === 'options' && JSON.stringify(question.options) === JSON.stringify(correction.before.options))
    ));
    return { ...question, ...updates };
  };
  const normalizeCat = typeof normalizeCategoryName === 'function'
    ? normalizeCategoryName
    : value => String(value ?? '').trim();
  const combined = liveQuestions.concat(supplement.filter(question => !liveIds.has(String(question.id))))
    .map(applyCorrection)
    .map(question => question && question.category ? { ...question, category: normalizeCat(question.category) } : question);
  // Remove duplicate entries within the same chapter while keeping intentional cross-chapter tags
  const seenByChapter = new Set();
  const seenIds = new Set();
  return combined.filter(question => {
    if (!question) return false;
    const idKey = question.id != null ? String(question.id) : '';
    if (idKey && seenIds.has(idKey)) return false;
    const fp = typeof getQuestionFingerprint === 'function' ? getQuestionFingerprint(question) : '';
    const chKey = `${String(question.category || '').trim().toLowerCase()}::${fp}`;
    if (fp && seenByChapter.has(chKey)) return false;
    if (idKey) seenIds.add(idKey);
    if (fp) seenByChapter.add(chKey);
    return true;
  });
}

async function parseJsonResponse_(res) {
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message || data?.error || `HTTP ${res.status}`);
  if (!data || typeof data !== 'object') throw new Error('伺服器回應格式異常');
  return data;
}

const api = {
  setGoogleCredential(token) {
    if (!token) return;
    const previous = getAppSession_();
    if (previous) {
      clearAppSession_(previous.token);
      revokeAppSession_(previous.token);
    }
    nextSessionAttemptAt_ = 0;
    inMemoryGoogleCredential_ = token;
    try { localStorage.setItem(GOOGLE_CREDENTIAL_KEY, token); } catch (_) {
      try { sessionStorage.setItem(GOOGLE_CREDENTIAL_KEY, token); } catch (_) {}
    }
    rememberSchoolSignIn_(token);
    window.dispatchEvent(new CustomEvent("google-authenticated"));
  },
  hasGoogleCredential() {
    return !!(getAppSession_() || getGoogleCredential_());
  },
  clearGoogleCredential() {
    const session = getAppSession_();
    clearAppSession_(session?.token);
    revokeAppSession_(session?.token);
    clearStoredGoogleCredential_();
    __ADMIN_TOKEN__ = null;
    window.dispatchEvent(new CustomEvent("google-auth-cleared"));
  },
  async verifyAdmin(password) {
    try {
      const res = await postMainApi_({ action: "verify_admin", password });
      const data = await res.json();
      if (data && data.ok && data.token) {
        __ADMIN_TOKEN__ = data.token;
        return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  },
  isAdminUnlocked() {
    return !!__ADMIN_TOKEN__;
  },
  async fetchQuestions({ onBaseReady, force = false } = {}) {
    const syncKey = 'bio_question_sync_at_v2';
    const syncTtlMs = 2 * 60 * 60 * 1000;
    let lastSyncAt = 0;
    try { lastSyncAt = Number(localStorage.getItem(syncKey)) || 0; } catch {}
    const hasFreshSync = !force && lastSyncAt > 0 && (Date.now() - lastSyncAt) < syncTtlMs;

    const readBank = async () => {
      try {
        const response = await fetch(CONFIG.QUESTION_API_URL, { signal: AbortSignal.timeout?.(20000) });
        if (!response.ok) return null;
        const rows = await response.json();
        return Array.isArray(rows) && rows.some(isQuestionComplete) ? rows.filter(Boolean) : null;
      } catch { return null; }
    };
    const [pastPaperQuestions, questionCorrections] = await Promise.all([
      fetch('./assets/past-paper-mcq/questions.json')
        .then(response => {
          if (!response.ok) throw new Error('Past-paper question snapshot unavailable');
          return response.json();
        })
        .catch(error => {
          console.warn('Past-paper question snapshot unavailable', error);
          return [];
        }),
      fetch('./assets/past-paper-mcq/image-corrections.json')
        .then(response => response.ok ? response.json() : [])
        .catch(() => [])
    ]);
    const cacheKey = './assets/mcq-bank-v1';
    let cache, saved;
    try {
      cache = await caches.open('bio-questions-v1');
      saved = await (await cache.match(cacheKey))?.json();
    } catch { /* Private browsing can disable persistent storage. */ }
    const cached = Array.isArray(saved) ? saved : [];
    const baseSource = cached.length ? cached : pastPaperQuestions;
    const baseBank = baseSource.length ? mergeQuestionBank(cached, pastPaperQuestions, questionCorrections) : [];
    if (baseBank.length) {
      baseBank.source = cached.length ? 'saved' : 'papers';
      if (onBaseReady) onBaseReady(baseBank);
      if (hasFreshSync && cached.length) return baseBank;
    }

    const live = await readBank();
    const liveQuestions = live || cached;
    const supplement = pastPaperQuestions.length ? pastPaperQuestions : cached;
    if (!liveQuestions.length && !supplement.length) throw new Error('題庫暫時無法載入，請連線後重試。');

    const questions = mergeQuestionBank(liveQuestions, supplement, questionCorrections);
    if (live && (pastPaperQuestions.length || !cached.length)) {
      try { await cache?.put(cacheKey, new Response(JSON.stringify(questions))); } catch {}
      try { localStorage.setItem(syncKey, String(Date.now())); } catch {}
    }
    questions.source = live ? 'live' : cached.length ? 'saved' : 'papers';
    return questions;
  },
  async fetchLeaderboard() {
    const res = await postMainApi_({ action: "get_home_data", adminToken: __ADMIN_TOKEN__ });
    const data = await res.json();
    if (!res.ok || data?.result === "error" || data?.success === false ||
        !Array.isArray(data?.users) || !Array.isArray(data?.records)) {
      throw new Error(data?.message || '暫時無法連接進度服務，請稍後再試。');
    }
    return data;
  },
  async submitGame({ name, score, total, time, submissionId, doubleXPActive, scope, dailyPlan }) {
    return postCheckedMainApi_({
      action: "submit_game",
      name, score, total, time, submissionId,
      mode: CONFIG.GAME_MODE,
      doubleXPActive, scope, dailyPlan
    });
  },
  async buyItem({ name, item }) {
    const res = await postMainApi_({ action: "buy_item", name, item });
    return parseJsonResponse_(res);
  },
  useSkipCard() {
    return postCheckedMainApi_({ action: "use_skip_card" });
  },
  syncUser() {
    return this.useSkipCard();
  },
  async claimQuestReward({ questId }) {
    const res = await postMainApi_({ action: "claim_quest_reward", questId });
    return parseJsonResponse_(res);
  },
  async createAssignment(payload) {
    const res = await postMainApi_({ action: "create_assignment", token: __ADMIN_TOKEN__, ...payload });
    return parseJsonResponse_(res);
  },
  async submitAssignment(payload) {
    return postCheckedMainApi_({ action: "submit_assignment", ...payload });
  },
  async getAssignmentReport(assignmentId) {
    const res = await postMainApi_({ action: "get_assignment_report", token: __ADMIN_TOKEN__, assignmentId });
    return parseJsonResponse_(res);
  },
  async toggleAssignment(assignmentId, active) {
    return postCheckedMainApi_({ action: "toggle_assignment", token: __ADMIN_TOKEN__, assignmentId, active });
  },
  async updateAssignment(payload) {
    const res = await postMainApi_({ action: "update_assignment", token: __ADMIN_TOKEN__, ...payload });
    return parseJsonResponse_(res);
  },
  async fetchFlashcards() {
    if (this._flashcardDeckPromise) return this._flashcardDeckPromise;
    this._flashcardDeckPromise = fetch('./assets/flashcards/deck.json')
      .then(async (response) => {
        if (!response.ok) throw new Error('閃卡題庫載入失敗');
        const data = await response.json();
        if (!data || !Array.isArray(data.cards)) throw new Error('閃卡資料格式異常');
        return data;
      })
      .catch((err) => {
        this._flashcardDeckPromise = null;
        throw err;
      });
    return this._flashcardDeckPromise;
  },
  async getFlashcardProgress() {
    return postCheckedMainApi_({ action: "flashcard_get" });
  },
  async syncFlashcardReviews({ reviews, completeRound = false, scope = '', durationMs = 0 }) {
    return postCheckedMainApi_({
      action: "flashcard_sync",
      reviews,
      completeRound,
      scope,
      durationMs
    });
  }
};

/* ============================================================================
 * API SERVICE
 * Authenticated calls to the main Apps Script endpoint.
 * The Google credential is shared by tabs until Google’s original expiry.
 * ============================================================================ */

let __ADMIN_TOKEN__ = null;
const GOOGLE_CREDENTIAL_KEY = "hinhin_google_credential";

let inMemoryGoogleCredential_ = null;
const appSessionEndpoint_ = document.querySelector('meta[name="hinhin-session-proxy"][content="enabled"]') ? '/api/study' : null;
const APP_SESSION_STATE_KEY_ = 'hinhin_app_session_state';
let rememberedAppSession_ = null;
let pendingAppSession_ = null;
let appSessionGeneration_ = 0;

function appSessionRequest_(action, fields = {}) {
  return fetch(appSessionEndpoint_, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...fields }),
    signal: AbortSignal.timeout(10000)
  }).then(response => response.json());
}

function restoreAppSession_() {
  if (!appSessionEndpoint_) return null;
  if (pendingAppSession_) return pendingAppSession_;
  try { if (localStorage.getItem(APP_SESSION_STATE_KEY_) === 'signed-out') return null; } catch (_) {}
  const generation = appSessionGeneration_;
  const pending = appSessionRequest_('get_app_session').then(data => {
    if (generation === appSessionGeneration_ && data.result === 'success') rememberedAppSession_ = data;
  }).catch(() => {}).finally(() => {
    if (pendingAppSession_ === pending) pendingAppSession_ = null;
  });
  pendingAppSession_ = pending;
  return pending;
}

function getAppAuth_() {
  if (rememberedAppSession_?.expiresAt > Date.now()) {
    return { key: rememberedAppSession_, name: rememberedAppSession_.name, remembered: true };
  }
  const token = getGoogleCredential_();
  return token ? { key: token, name: decodeJwtResponse(token).name, googleCredential: token } : null;
}

restoreAppSession_();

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
      if (!appSessionEndpoint_) {
        try {
          localStorage.setItem(GOOGLE_CREDENTIAL_KEY, token);
          sessionStorage.removeItem(GOOGLE_CREDENTIAL_KEY);
        } catch (_) {}
      }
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
  if (pendingAppSession_) await pendingAppSession_;
  const auth = getAppAuth_();
  if (!auth) throw googleSignInRequired_();
  const response = await fetch(auth.remembered ? appSessionEndpoint_ : CONFIG.GOOGLE_SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": auth.remembered ? "application/json" : "text/plain;charset=utf-8" },
    body: JSON.stringify({ ...payload, googleCredential: auth.googleCredential })
  });
  const result = await response.clone().json().catch(() => null);
  if (result?.authRequired) {
    if (auth.key === getAppAuth_()?.key) {
      if (auth.remembered) rememberedAppSession_ = null;
      else clearStoredGoogleCredential_();
      __ADMIN_TOKEN__ = null;
    }
    throw googleSignInRequired_();
  }
  return response;
}

async function postCheckedMainApi_(payload) {
  const response = await postMainApi_(payload);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const result = await response.json();
  if (result?.result !== 'success') {
    const error = new Error(result?.message || result?.error || '伺服器未接受請求');
    error.serverRejected = true;
    throw error;
  }
  return result;
}

window.addEventListener('storage', event => {
  if (appSessionEndpoint_ && event.key === APP_SESSION_STATE_KEY_) {
    appSessionGeneration_++;
    rememberedAppSession_ = null;
    pendingAppSession_ = null;
    if (event.newValue === 'signed-out') {
      clearStoredGoogleCredential_();
      __ADMIN_TOKEN__ = null;
      window.dispatchEvent(new CustomEvent("google-auth-cleared"));
    } else {
      void restoreAppSession_()?.then(() => {
        if (rememberedAppSession_) window.dispatchEvent(new CustomEvent("google-authenticated"));
      });
    }
    return;
  }
  if (event.key !== GOOGLE_CREDENTIAL_KEY && event.key !== null) return;
  inMemoryGoogleCredential_ = null;
  __ADMIN_TOKEN__ = null;
  try { sessionStorage.removeItem(GOOGLE_CREDENTIAL_KEY); } catch (_) {}
  window.dispatchEvent(new CustomEvent(getGoogleCredential_() ? "google-authenticated" : "google-auth-cleared"));
});

const api = {
  setGoogleCredential(token) {
    if (!token) return;
    inMemoryGoogleCredential_ = token;
    try {
      if (appSessionEndpoint_) sessionStorage.setItem(GOOGLE_CREDENTIAL_KEY, token);
      else localStorage.setItem(GOOGLE_CREDENTIAL_KEY, token);
    } catch (_) {
      try { sessionStorage.setItem(GOOGLE_CREDENTIAL_KEY, token); } catch (_) {}
    }
    window.dispatchEvent(new CustomEvent("google-authenticated"));
  },
  hasGoogleCredential() {
    return !!getAppAuth_();
  },
  async rememberGoogleSignIn(credential) {
    const data = await appSessionRequest_('create_app_session', { googleCredential: credential });
    if (data.result !== 'success') throw new Error(data.message || '無法保持登入。');
    rememberedAppSession_ = data;
    try { localStorage.setItem(APP_SESSION_STATE_KEY_, 'signed-in:' + Date.now()); } catch (_) {}
  },
  clearGoogleCredential() {
    appSessionGeneration_++;
    rememberedAppSession_ = null;
    pendingAppSession_ = null;
    clearStoredGoogleCredential_();
    __ADMIN_TOKEN__ = null;
    if (appSessionEndpoint_) {
      try { localStorage.setItem(APP_SESSION_STATE_KEY_, 'signed-out'); } catch (_) {}
      void appSessionRequest_('revoke_app_session').catch(() => {});
    }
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
  async fetchQuestions() {
    const [liveResponse, pastPaperQuestions, imageCorrections] = await Promise.all([
      fetch(CONFIG.QUESTION_API_URL),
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
    if (!liveResponse.ok) throw new Error("題庫載入失敗");
    const liveQuestions = await liveResponse.json();
    if (!Array.isArray(liveQuestions)) throw new Error("題庫格式異常");

    // The deployed question feed can lag behind MCQ_Pool. Prefer live rows when present.
    const liveIds = new Set(liveQuestions.map(question => String(question.id)));
    const corrections = new Map(imageCorrections.map(correction => [correction.id, correction]));
    const correctedLive = liveQuestions.map(question => {
      const correction = corrections.get(question.id);
      if (!correction) return question;
      const imageUpdates = Object.fromEntries(Object.entries(correction.after).filter(
        ([field]) => question[field] === correction.before[field]
      ));
      return { ...question, ...imageUpdates };
    });
    return correctedLive.concat(pastPaperQuestions.filter(question => !liveIds.has(String(question.id))));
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
  async submitGame({ name, score, total, time, doubleXPActive, scope }) {
    return postCheckedMainApi_({
      action: "submit_game",
      name, score, total, time,
      mode: CONFIG.GAME_MODE,
      doubleXPActive, scope
    });
  },
  async buyItem({ name, item }) {
    const res = await postMainApi_({ action: "buy_item", name, item });
    return res.json();
  },
  syncUser() {
    return postCheckedMainApi_({ action: "use_skip_card" });
  },
  async claimQuestReward({ questId }) {
    const res = await postMainApi_({ action: "claim_quest_reward", questId });
    return res.json();
  },
  wrongBookReward({ questionId }) {
    return postMainApi_({ action: "wrongbook_reward", questionId });
  },
  async createAssignment(payload) {
    const res = await postMainApi_({ action: "create_assignment", token: __ADMIN_TOKEN__, ...payload });
    return res.json();
  },
  async submitAssignment(payload) {
    return postCheckedMainApi_({ action: "submit_assignment", ...payload });
  },
  async getAssignmentReport(assignmentId) {
    const res = await postMainApi_({ action: "get_assignment_report", token: __ADMIN_TOKEN__, assignmentId });
    return res.json();
  },
  async toggleAssignment(assignmentId, active) {
    return postMainApi_({ action: "toggle_assignment", token: __ADMIN_TOKEN__, assignmentId, active });
  },
  async updateAssignment(payload) {
    const res = await postMainApi_({ action: "update_assignment", token: __ADMIN_TOKEN__, ...payload });
    return res.json();
  }
};

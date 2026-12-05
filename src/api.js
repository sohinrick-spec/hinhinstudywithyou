/* ============================================================================
 * API SERVICE
 * Authenticated calls to the main Apps Script endpoint.
 * The Google credential is shared by tabs until Google’s original expiry.
 * ============================================================================ */

let __ADMIN_TOKEN__ = null;
const GOOGLE_CREDENTIAL_KEY = "hinhin_google_credential";

let inMemoryGoogleCredential_ = null;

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
  const googleCredential = getGoogleCredential_();
  if (!googleCredential) throw googleSignInRequired_();
  const response = await fetch(CONFIG.GOOGLE_SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ ...payload, googleCredential })
  });
  const result = await response.clone().json().catch(() => null);
  if (result?.authRequired && googleCredential === getGoogleCredential_()) {
    clearStoredGoogleCredential_();
    __ADMIN_TOKEN__ = null;
    throw googleSignInRequired_();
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
    error.serverRejected = true;
    throw error;
  }
  return result;
}

window.addEventListener('storage', event => {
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
    try { localStorage.setItem(GOOGLE_CREDENTIAL_KEY, token); } catch (_) {
      try { sessionStorage.setItem(GOOGLE_CREDENTIAL_KEY, token); } catch (_) {}
    }
    window.dispatchEvent(new CustomEvent("google-authenticated"));
  },
  hasGoogleCredential() {
    return !!getGoogleCredential_();
  },
  clearGoogleCredential() {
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
  async fetchQuestions() {
    const [liveResponse, pastPaperQuestions, questionCorrections] = await Promise.all([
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
    const corrections = new Map(questionCorrections.map(correction => [correction.id, correction]));
    const applyCorrection = question => {
      const correction = corrections.get(question.id);
      if (!correction) return question;
      const updates = Object.fromEntries(Object.entries(correction.after).filter(
        ([field]) => question[field] === correction.before[field]
      ));
      return { ...question, ...updates };
    };
    return liveQuestions.concat(pastPaperQuestions.filter(question => !liveIds.has(String(question.id))))
      .map(applyCorrection);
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

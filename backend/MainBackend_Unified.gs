const SHEET_ID = '1PxQwzu_rewWFqB_liB_Um5QOLaFgtiv8Z2xBcF3XILg';
const GOOGLE_SIGNIN_CLIENT_ID_ = "1009693128680-5g65g888ss72cqr8dkdl84ci77rc7qv1.apps.googleusercontent.com";
const SCHOOL_EMAIL_DOMAIN_ = "tcss.edu.hk";
const TEACHER_EMAILS_ = ["chso@tcss.edu.hk", "sykoo@tcss.edu.hk"];
 
// ============================================================
// 🔐 管理員驗證：token 產生 / 驗證（HMAC 簽名，無需資料庫）
// ============================================================
function makeAdminToken_() {
  const secret = PropertiesService.getScriptProperties().getProperty('TOKEN_SECRET');
  const expiry = Date.now() + 1000 * 60 * 60 * 8; // 有效 8 小時
  const payload = 'admin:' + expiry;
  const sigBytes = Utilities.computeHmacSha256Signature(payload, secret);
  const sigHex = sigBytes.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
  return Utilities.base64EncodeWebSafe(payload) + '.' + sigHex;
}

function verifyAdminToken_(token) {
  try {
    if (!token) return false;
    const secret = PropertiesService.getScriptProperties().getProperty('TOKEN_SECRET');
    const parts = String(token).split('.');
    if (parts.length !== 2) return false;
    const payload = Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString();
    const expected = Utilities.computeHmacSha256Signature(payload, secret)
      .map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
    if (parts[1] !== expected) return false;              // 簽名不符 → 偽造
    const expiry = parseInt(payload.split(':')[1], 10);
    if (Date.now() > expiry) return false;                // 過期
    return payload.indexOf('admin:') === 0;
  } catch (err) {
    return false;
  }
}

// 驗證管理員密碼，正確就回傳 token
function handleVerifyAdmin_(payload) {
  const correct = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  if (payload.password && correct && payload.password === correct) {
    return jsonOut({ result: "success", ok: true, token: makeAdminToken_() });
  }
  Utilities.sleep(1000); // 密碼錯故意延遲，拖慢暴力破解
  return jsonOut({ result: "error", ok: false, message: "密碼錯誤" });
}
// ============================================================
// 🔧 商店道具欄位設定
// ============================================================
const ITEM_COL_MAP = {
  'shield':   6,   // Users 表第 6 欄
  'doubleXP': 7,   // Users 表第 7 欄
  'skip':     8,   // Users 表第 8 欄
};

// 🆕 Users 表第 9 欄：累計答對題目數（CumulativeCorrect）

// ============================================================
// 🆕 派卷功能：老師白名單
// ============================================================
const TEACHER_NAMES = ['Chi Hin So', 'Siu Yi Koo'];

function isTeacherName(name) {
  if (!name) return false;
  if (TEACHER_NAMES.length === 0) return true;
  const key = canonicalKey_(name);
  return TEACHER_NAMES.some(t => String(t).trim() === String(name).trim() || (key && canonicalKey_(t) === key));
}

// ============================================================
// 🆕 跨學年身份比對 helper
// canonicalKey_：去掉班號前綴 + 尾括號 → 小寫 → token 排序
// ⚠️ 必須與前端 normalizeNameForMatch 完全一致
// ============================================================
function canonicalKey_(fullName) {
  if (!fullName) return '';
  return String(fullName)
    .replace(/^\s*[4-6][A-Z]\d+\s*/i, '')                 // 去掉班號前綴，如 "6A05 "
    .replace(/\s*\([\d\-]+\)(\s*[A-Za-z0-9]+)?\s*$/, '')   // 去掉尾括號，如 " (01)"
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ');
}

function sameStudent_(a, b) {
  const ka = canonicalKey_(a);
  const kb = canonicalKey_(b);
  return ka !== '' && ka === kb;
}

// 🆕 找用戶列：先精準比對，再用 canonical key。回傳 0-based index，找不到 -1
// 若靠 canonical 命中（代表升班改名），順手把 A 欄更新為最新全名
function findUserRow_(sheet, data, name) {
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] == name) return i;
  }
  const target = canonicalKey_(name);
  if (!target) return -1;
  for (let i = 1; i < data.length; i++) {
    if (canonicalKey_(data[i][0]) === target) {
      sheet.getRange(i + 1, 1).setValue(name); // 升班改名：更新為新名字
      return i;
    }
  }
  return -1;
}


// Verify Google Identity Services ID tokens server-side. The browser name/email
// are never used as identity; only claims returned by Google's tokeninfo service.
function verifyGoogleCredential_(credential) {
  if (!credential || typeof credential !== 'string' || credential.length > 5000) return null;
  try {
    const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, credential);
    const cacheKey = 'google-id-' + Utilities.base64EncodeWebSafe(digest).replace(/=+$/g, '');
    const cache = CacheService.getScriptCache();
    const cached = cache.get(cacheKey);
    if (cached) {
      const identity = JSON.parse(cached);
      if (identity.expiryMs > Date.now()) return identity;
    }

    const response = UrlFetchApp.fetch(
      'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential),
      { muteHttpExceptions: true }
    );
    const status = response.getResponseCode();
    if (status === 400 || status === 401) return null;
    if (status !== 200) throw new Error('Google token verification HTTP ' + status);
    const claims = JSON.parse(response.getContentText());
    const email = String(claims.email || '').trim().toLowerCase();
    const domain = SCHOOL_EMAIL_DOMAIN_.toLowerCase();
    const issuerOk = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
    const emailVerified = claims.email_verified === true || String(claims.email_verified).toLowerCase() === 'true';
    const expiryMs = Number(claims.exp) * 1000;
    if (claims.aud !== GOOGLE_SIGNIN_CLIENT_ID_ || !issuerOk || !emailVerified ||
        !email.endsWith('@' + domain) || String(claims.hd || '').toLowerCase() !== domain ||
        !claims.sub || !expiryMs || expiryMs <= Date.now()) return null;

    // tokeninfo has already validated the signature of this exact token.
    // Read the signed display name if the verification response omits it.
    let name = String(claims.name || '').trim();
    if (!name) {
      const encoded = credential.split('.')[1];
      const padded = encoded + '='.repeat((4 - encoded.length % 4) % 4);
      const signedClaims = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(padded)).getDataAsString());
      if (String(signedClaims.sub) !== String(claims.sub)) return null;
      name = String(signedClaims.name || '').trim();
    }
    if (!name) return null;

    const identity = {
      sub: String(claims.sub),
      email: email,
      name: name,
      expiryMs: expiryMs,
      isTeacher: TEACHER_EMAILS_.indexOf(email) !== -1
    };
    const ttl = Math.min(300, Math.max(1, Math.floor((expiryMs - Date.now()) / 1000)));
    cache.put(cacheKey, JSON.stringify(identity), ttl);
    return identity;
  } catch (err) {
    Logger.log('Google credential verification failed: ' + err);
    throw new Error('Google 驗證服務暫時無法使用，請稍後再試。');
  }
}

// ============================================================
// doPost：路由器
// ============================================================
function doPost(e) {
  let lock = null;
  let lockAcquired = false;
  try {
    const payload = JSON.parse(e.postData.contents);
    const action = payload.action || 'submit_game';
    // The guest question feed exposes only published option feedback. All
    // student records and writes below continue to require a school identity.
    if (action === 'question_feedback') return questionFeedback_(payload.ids);
    const googleLogin = action === 'create_app_session' || !payload.appSession;
    const verifiedUser = googleLogin
      ? verifyGoogleCredential_(payload.googleCredential)
      : verifyAppSession_(payload.appSession);
    if (!verifiedUser) {
      return jsonOut({ result: "error", success: false, authRequired: true, error: "請重新使用學校 Google 帳號登入。" });
    }
    payload.authUser = verifiedUser;
    payload.name = verifiedUser.name;
    if (Object.prototype.hasOwnProperty.call(payload, 'studentName')) payload.studentName = verifiedUser.name;


    if (action === 'get_app_session') {
      if (googleLogin) return jsonOut({ result: 'error', authRequired: true });
      return jsonOut({ result: 'success', name: verifiedUser.name, expiresAt: verifiedUser.expiresAt });
    }

    // Password checks and external AI scoring do not write to Sheets.
    // Keep them outside the global write lock so they cannot block submissions.
    if (action === 'verify_admin') {
      return handleVerifyAdmin_(payload);
    }
    if (action === 'evaluate_long_answer') {
      return handleEvaluateLongAnswer(payload);
    }

    if (action === 'mistbud_access' || action === 'mistbud_progress' || action === 'mistbud_status') {
      const release = payload.villageRelease === true;
      const checked = {};
      const gate = release ? mistbudGate_(verifiedUser,checked) : null;
      if (release ? gate.state !== 'open' : !mistbudPreviewAllowed_(verifiedUser)) {
        return jsonOut({result:'error',restricted:true,...(release ? {gate} : {}),
          message:gate?.state==='soon'?'敬請期待':gate?.state==='level'?'需達到 16 級':'此帳戶目前未獲開放霧芽村。'});
      }
      if (action === 'mistbud_access') return jsonOut(release?{result:'success',gate}:{result:'success',preview:true});
      return action === 'mistbud_status' ? mistbudStatus_(verifiedUser,checked) : studyProgress_(verifiedUser,payload);
    }
    if (action === 'study_progress') return studyProgress_(verifiedUser, payload);
    // Opening the spreadsheet does not need to block other writers.
    const sessionOnly = action === 'create_app_session' || action === 'revoke_app_session';
    const doc = sessionOnly ? null : SpreadsheetApp.openById(SHEET_ID);
    // Boss reads and question downloads run outside the shared wallet lock.
    if (action === 'campaign_start') return campaignRequest_(verifiedUser,payload,doc.getSheetByName('Users'));
    const campaignClaim = action === 'campaign_finish' ? campaignRequest_(verifiedUser,payload,null,doc) : null;
    if (action === 'world_boss') return worldBoss_(doc, verifiedUser, payload);

    if (action === 'avatar_get') return readPlayerAvatar_(doc, verifiedUser);
    if (action === 'avatar_list') return listPlayerAvatars_(doc, payload.names);

    // Reports are read-only. Every other route can write and must serialize
    // its read-modify-write work against concurrent submissions.
    if (action !== 'get_assignment_report' && action !== 'get_home_data' && action !== 'flashcard_get' && action !== 'get_lesson_reflections' && action !== 'get_my_lesson_reflections') {
      lock = LockService.getScriptLock();
      lockAcquired = lock.tryLock(10000);
      if (!lockAcquired) {
        return jsonOut({
          result: "error",
          success: false,
          error: "系統繁忙，請稍後重試。"
        });
      }
    }

    if (action === 'avatar_save') return savePlayerAvatar_(doc, verifiedUser, payload.image);
    if (action === 'answer_log_submit') return submitAnswerLog_(doc, verifiedUser, payload.events);
    if (action === 'question_report_submit') return submitQuestionReport_(doc, verifiedUser, payload);
    if (action === 'create_app_session') {
      return createAppSession_(verifiedUser, payload.newSession, payload.previousSession);
    }
    if (action === 'revoke_app_session') {
      if (!googleLogin) dropAppSession_(PropertiesService.getScriptProperties(), appSessionKey_(payload.appSession));
      return jsonOut({ result: 'success' });
    }

    const dataSheet = doc.getSheetByName('Data');
    const userSheet = doc.getSheetByName('Users');
    if (campaignClaim) return handlePetRoom_(userSheet,{authUser:verifiedUser,command:'get'},[],null,campaignClaim);

    // 🔐 需要管理員權限的 action，一律先驗 token
    const ADMIN_ACTIONS = [
      'create_assignment',
      'update_assignment',
      'toggle_assignment',
      'get_assignment_report'
    ];
    if (ADMIN_ACTIONS.indexOf(action) !== -1) {
      if (!verifiedUser.isTeacher && !verifyAdminToken_(payload.token)) {
        return jsonOut({ result: "error", success: false, error: "未授權，請重新登入管理員" });
      }
    }
    
    if (action === 'pet_room') {
      return handlePetRoom_(userSheet, payload, doc.getSheetByName("MCQ_Pool"));
    }

    if (action === 'flashcard_get') {
      return handleFlashcardGet_(doc, payload);
    } else if (action === 'flashcard_sync') {
      return handleFlashcardSync_(doc, userSheet, payload);
    } else if (action === 'submit_lesson_reflection') {
      return handleLessonReflectionSubmit_(doc, payload);
    } else if (action === 'get_lesson_reflections') {
      return handleGetLessonReflections_(doc, verifiedUser, payload);
    } else if (action === 'get_my_lesson_reflections') {
      return handleGetMyLessonReflections_(doc, verifiedUser, payload);
    } else if (action === 'toggle_reflection_resolved') {
      return handleToggleReflectionResolved_(doc, verifiedUser, payload);
    } else if (action === 'toggle_reflection_hidden') {
      return handleToggleReflectionHidden_(doc, verifiedUser, payload);
    }

    if (action === 'get_home_data') {
      return getHomeData_(verifiedUser.name, verifiedUser.isTeacher || verifyAdminToken_(payload.adminToken), payload, doc);
    } else if (action === 'buy_item') {
      return handlePurchase(userSheet, payload);
    } else if (action === 'use_skip_card') {
      return handleUseSkipCard(userSheet, payload);
    } else if (action === 'sync_user') {
      return jsonOut({ result: "error", error: "Unsupported action" });
    } else if (action === 'wrongbook_add') {
      return handleWrongBookAdd(getWrongBookSheet(doc), payload);
    } else if (action === 'wrongbook_note') {
      return handleWrongBookNote_(getWrongBookSheet(doc), payload);
    } else if (action === 'wrongbook_review') {
      return handleWrongBookReview(getWrongBookSheet(doc), userSheet, payload);
    } else if (action === 'wrongbook_remove') {
      return handleWrongBookRemove(getWrongBookSheet(doc), payload);
    } else if (action === 'wrongbook_clear') {
      return handleWrongBookClear(getWrongBookSheet(doc), payload);
    } else if (action === 'wrongbook_reward') {
      return jsonOut({ result: "error", error: "Unsupported action" });
    } else if (action === 'claim_quest_reward') {
      return handleClaimQuestReward(userSheet, dataSheet, payload);
    }
    // 累計答對題目數同步
    else if (action === 'add_cumulative') {
      return jsonOut({ result: "error", error: "Unsupported action" });
    }
    // 派卷功能相關 actions
    else if (action === 'create_assignment') {
      return handleCreateAssignment(getAssignmentSheet(doc), payload);
    } else if (action === 'submit_assignment') {
      return handleSubmitAssignment(getAssignmentSubmissionSheet(doc), getAssignmentSheet(doc), userSheet, payload);
    } else if (action === 'get_assignment_report') {
      return handleGetAssignmentReport(getAssignmentSubmissionSheet(doc), payload);
    } else if (action === 'toggle_assignment') {
      return handleToggleAssignment(getAssignmentSheet(doc), payload);
    }
    // 編輯已發佈任務
    else if (action === 'update_assignment') {
      return handleUpdateAssignment(getAssignmentSheet(doc), payload);
    }
    else if (action === 'submit_game') {
      return handleGameSubmit(dataSheet, userSheet, payload);
    } else {
      return jsonOut({ result: "error", error: "Unsupported action" });
    }
  } catch (error) {
    return jsonOut({ "result": "error", "error": error.toString() });
  } finally {
    if (lockAcquired) {
      try {
        SpreadsheetApp.flush();
      } finally {
        lock.releaseLock();
      }
    }
  }
}

// ==========================================
// 共用工具
// ==========================================
function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ==========================================
// 1. 處理遊戲結束成績
// ==========================================
function handleGameSubmit(dataSheet, userSheet, payload) {
  const { name, mode, scope } = payload;
  const score = Number(payload.score);
  const total = Number(payload.total);
  const time = Number(payload.time);
  if (!isFinite(score) || !isFinite(total) || !isFinite(time) ||
      total <= 0 || total > 100 || score < 0 || score > total ||
      time < 0 || time > 86400000 || String(mode || '') !== '20mc') {
    return jsonOut({ result: "error", message: "成績資料無效" });
  }

  let coinsEarned = score;
  let earnedXP = total;
  // Server owns doubleXP question charges rather than trusting the client boolean.
  const useDoubleXP = true;

  const accuracy = total > 0 ? (score / total) * 100 : 0;
  const now = new Date();
  const dateStr = Utilities.formatDate(now, "GMT+8", "yyyy-MM-dd");
  
  // The route holds the write lock through flush. Older clients omit the ID.
  const row = [now, name, score, total, time, accuracy, mode, dateStr, scope];
  const daily = payload.dailyPlan === true && total <= 10;
  if (payload.submissionId) {
    if (!/^[a-zA-Z0-9_-]{16,80}$/.test(payload.submissionId)) return jsonOut({result:'error', message:'提交編號無效'});
    const key = studyOwnerKey_(payload.authUser) + ':' + payload.submissionId;
    const width = Math.max(9, dataSheet.getLastColumn());
    const headers = dataSheet.getRange(1, 1, 1, width).getValues()[0];
    let col = headers.indexOf('SubmissionId') + 1;
    if (!col) {
      col = width + 1;
      if (col > dataSheet.getMaxColumns()) dataSheet.insertColumnAfter(width);
      dataSheet.getRange(1, col).setValue('SubmissionId');
    } else {
      const existing = findExactCell_(dataSheet, col, key);
      if (existing) {
        if (!daily) return jsonOut({result:'success', duplicate:true});
        const stored = dataSheet.getRange(existing.getRow(), 1, 1, 9).getValues()[0];
        return finishGameSubmission_(userSheet, payload, stored[8] === '每日溫習', dailyRecordDay_(stored[7]), true);
      }
    }
    while (row.length < col - 1) row.push('');
    row.push(key);
  }
  dataSheet.appendRow(row);
  // 同時更新累計答對題目數（標準練習：+score）
  updateUserStats(userSheet, name, earnedXP, dateStr, coinsEarned, useDoubleXP, score);
  return finishGameSubmission_(userSheet, payload, daily, dateStr, false);
}

function finishGameSubmission_(sheet, payload, daily, date, duplicate) {
  if (!daily) return jsonOut(duplicate ? {result:'success', duplicate:true} : {result:'success'});
  const today = Utilities.formatDate(new Date(), 'Asia/Hong_Kong', 'yyyy-MM-dd');
  if (date !== today) return jsonOut({result:'success', duplicate, dailyReward:'expired'});

  // A retry may follow a successful write whose response was lost. The
  // receipt lives in the same write as the coin and food balances.
  try {
    const reward = JSON.parse(handlePetRoom_(sheet, {
      authUser:payload.authUser, command:'get', submissionId:payload.submissionId
    }, [], 'daily').getContent());
    return jsonOut({result:'success', duplicate, dailyReward:reward.dailyReward || 'unavailable'});
  } catch (error) {
    console.warn('Daily study reward pending:', error.message);
    return jsonOut({result:'error', retryable:true, message:'每日獎勵待同步，稍後重試'});
  }
}

function updateUserStats(sheet, name, newQuestions, todayStr, coinsEarned, usedDoubleXP, cumulativeIncrement) {
  const data = sheet.getDataRange().getValues();
  const rowIdx0 = findUserRow_(sheet, data, name);  // 0-based，找不到 -1
  
  // cumulativeIncrement 預設為 0（向下相容舊呼叫）
  const cumInc = Number(cumulativeIncrement) || 0;
  
  if (rowIdx0 === -1) {
    // 新用戶：第 9 欄 = 累計答對題目數
    sheet.appendRow([name, newQuestions, todayStr, 1, coinsEarned, 0, 0, 0, cumInc]);
  } else {
    const rowIndex = rowIdx0 + 1;
    const currentTotal = Number(data[rowIdx0][1]) || 0;
    const lastLoginRaw = data[rowIdx0][2];
    const lastLogin = lastLoginRaw ? Utilities.formatDate(new Date(lastLoginRaw), "GMT+8", "yyyy-MM-dd") : "";
    const currentStreak = Number(data[rowIdx0][3]) || 0;
    const currentCoins = Number(data[rowIdx0][4]) || 0;
    let currentShields = Number(data[rowIdx0][5]) || 0; 
    let currentDoubleXP = Number(data[rowIdx0][6]) || 0;
    const currentCumulative = Number(data[rowIdx0][8]) || 0;  // 第 9 欄
    
    let newStreak = currentStreak;
    
    if (todayStr !== lastLogin && lastLogin !== "") {
       const partsToday = todayStr.split("-");
       const partsLast = lastLogin.split("-");
       const dToday = new Date(partsToday[0], partsToday[1] - 1, partsToday[2]);
       const dLast = new Date(partsLast[0], partsLast[1] - 1, partsLast[2]);
       
       const diffTime = Math.abs(dToday.getTime() - dLast.getTime());
       const diffDays = Math.round(diffTime / (1000 * 3600 * 24)); 
       
       if (diffDays === 1) {
         newStreak += 1;
       } else if (diffDays > 1) {
         const missedDays = diffDays - 1; 
         if (currentShields >= missedDays) {
           currentShields -= missedDays; 
           newStreak += 1; 
         } else {
           currentShields = 0;           
           newStreak = 1;                
         }
       }
    } else if (lastLogin === "") {
       newStreak = 1;
    }
    
    const bonusXP = usedDoubleXP && currentDoubleXP > 0 ? Math.min(newQuestions, currentDoubleXP) : 0;
    const nextDoubleXP = Math.max(0, currentDoubleXP - bonusXP);
    sheet.getRange(rowIndex, 2, 1, 6).setValues([[
      currentTotal + newQuestions + bonusXP, todayStr, newStreak, currentCoins + coinsEarned,
      currentShields, nextDoubleXP
    ]]);
    if (cumInc > 0) sheet.getRange(rowIndex, 9).setValue(currentCumulative + cumInc);
  }
}

// ==========================================
// 2. 處理商城購買
// ==========================================
function handlePurchase(sheet, payload) {
  const { name, item } = payload;
  const fixedCosts = { shield: 500, doubleXP: 200, skip: 200 };
  const grantCounts = { shield: 1, doubleXP: 20, skip: 1 };
  const cost = fixedCosts[item];
  if (cost === undefined) return jsonOut({ result: "error", message: "無效的商品" });
  const data = sheet.getDataRange().getValues();
  const rowIdx0 = findUserRow_(sheet, data, name);
  
  if (rowIdx0 === -1) return jsonOut({ "result": "error", "message": "找不到該用戶" });
  
  const rowIndex = rowIdx0 + 1;
  const currentCoins = Number(data[rowIdx0][4]) || 0;
  if (currentCoins < cost) return jsonOut({ "result": "error", "message": "金幣不足" });
  
  const newCoins = currentCoins - cost;
  sheet.getRange(rowIndex, 5).setValue(newCoins);
  
  const itemCol = ITEM_COL_MAP[item];
  if (itemCol !== undefined) {
    const currentItemCount = Number(data[rowIdx0][itemCol - 1]) || 0;
    sheet.getRange(rowIndex, itemCol).setValue(currentItemCount + (grantCounts[item] || 1));
  }
  
  return jsonOut({ "result": "success", "newCoins": newCoins });
}

// ==========================================
// 3. 同步用戶道具狀態
// ==========================================
function syncUser(sheet, payload) {
  const { name, coins, shields, doubleXP, skipCards, coinDelta } = payload;
  const data = sheet.getDataRange().getValues();
  const rowIdx0 = findUserRow_(sheet, data, name);
  
  if (rowIdx0 !== -1) {
    const rowIndex = rowIdx0 + 1;
    if (coins !== undefined) sheet.getRange(rowIndex, 5).setValue(coins);
    // 🆕 coinDelta：增量加金幣（每日任務獎勵用）
    if (coinDelta !== undefined && coinDelta !== 0) {
      const currentCoins = Number(data[rowIdx0][4]) || 0;
      sheet.getRange(rowIndex, 5).setValue(currentCoins + Number(coinDelta));
    }
    if (shields !== undefined) sheet.getRange(rowIndex, 6).setValue(shields);
    if (doubleXP !== undefined) sheet.getRange(rowIndex, 7).setValue(doubleXP);
    if (skipCards !== undefined) sheet.getRange(rowIndex, 8).setValue(skipCards);
    // 🆕 xpDelta：增量加經驗值（totalQuestions 欄）
    if (payload.xpDelta !== undefined && payload.xpDelta !== 0) {
      const currentXP = Number(data[rowIdx0][1]) || 0;
      sheet.getRange(rowIndex, 2).setValue(currentXP + Number(payload.xpDelta));
    }
  }
  
  return jsonOut({ "result": "success" });
}

// ==========================================
// 3.5 累計答對題目數（提供前端在錯題本模式下呼叫）
// ==========================================
function handleAddCumulative(sheet, payload) {
  const { name, increment } = payload;
  if (!name) return jsonOut({ result: "error", message: "缺少 name" });
  
  const inc = Number(increment) || 0;
  if (inc <= 0) return jsonOut({ result: "success", message: "increment 為 0，跳過" });
  
  const data = sheet.getDataRange().getValues();
  const rowIdx0 = findUserRow_(sheet, data, name);
  
  if (rowIdx0 !== -1) {
    const rowIndex = rowIdx0 + 1;
    const current = Number(data[rowIdx0][8]) || 0;  // 第 9 欄
    sheet.getRange(rowIndex, 9).setValue(current + inc);
    return jsonOut({ 
      result: "success", 
      cumulativeCorrect: current + inc 
    });
  }
  
  // 用戶不存在 → 新增一列
  sheet.appendRow([name, 0, '', 0, 0, 0, 0, 0, inc]);
  return jsonOut({ result: "success", cumulativeCorrect: inc });
}

// ==========================================
// 🆕 3.6 長答題 AI 評分
// 
// 前端傳入：{ action, question, modelAnswer, studentAnswer, name }
// 回傳：{ result, correct, score, feedback }
//
// ⚠️ 使用前請在 Apps Script「專案設定 → 指令碼屬性」加入：
//    DEEPSEEK_API_KEY = sk-xxxxxxxx
// ==========================================
function handleEvaluateLongAnswer(payload) {
  const { question, modelAnswer, studentAnswer, name } = payload;

  if (!studentAnswer || !modelAnswer) {
    return jsonOut({ result: "error", message: "缺少 studentAnswer 或 modelAnswer" });
  }

  const cache = typeof CacheService !== 'undefined' ? CacheService.getScriptCache() : null;
  let cacheKey = '';
  if (cache && typeof Utilities !== 'undefined' && typeof Utilities.computeDigest === 'function') {
    const ownerKey = payload.authUser?.sub ? questOwnerKey_(payload.authUser) : canonicalKey_(name || 'anon');
    const digest = Utilities.base64EncodeWebSafe(
      Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, [question || '', modelAnswer, studentAnswer].join('\0'))
    ).replace(/=+$/g, '').slice(0, 32);
    cacheKey = 'LONG_EVAL_' + digest;
    const cachedRaw = cache.get(cacheKey);
    if (cachedRaw) {
      try {
        return jsonOut(Object.assign(JSON.parse(cachedRaw), { cached: true }));
      } catch (_) {}
    }
    const hourBucket = Math.floor(Date.now() / 3600000);
    const rateKey = 'LONG_RATE_' + ownerKey + '_' + hourBucket;
    const used = Number(cache.get(rateKey) || 0);
    if (used >= 30) {
      return jsonOut({ result: "error", message: "長題批改每小時上限為 30 次，請稍後再試" });
    }
    cache.put(rateKey, String(used + 1), 3600);
  }

  const apiKey = PropertiesService.getScriptProperties().getProperty('DEEPSEEK_API_KEY');
  if (!apiKey) {
    return jsonOut({ result: "error", message: "伺服器未設定 DEEPSEEK_API_KEY，請聯絡老師" });
  }
  const prompt =
    '你是一位香港中學生物科老師，請評估學生答案與標準答案的意思是否一致。\n\n' +
    '題目：' + (question || '（未提供）') + '\n' +
    '標準答案：' + modelAnswer + '\n' +
    '學生答案：' + studentAnswer + '\n\n' +
    '評分準則：\n' +
    '- 意思完全正確：score 85-100，correct true\n' +
    '- 意思大致正確，有少量遺漏或用詞不精確：score 60-84，correct true\n' +
    '- 部分正確，有明顯遺漏或錯誤：score 30-59，correct false\n' +
    '- 基本錯誤或離題：score 0-29，correct false\n\n' +
    '請只回覆以下 JSON 格式：\n' +
    '{"correct": true, "score": 85, "feedback": "評語內容"}\n' +
    '注意：correct 的值必須是 true 或 false，不可加上引號。';

  try {
    const response = UrlFetchApp.fetch(
      'https://api.deepseek.com/chat/completions',
      {
        method: 'post',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + apiKey
        },
        payload: JSON.stringify({
          model: 'deepseek-v4-flash',
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object' }
        }),
        muteHttpExceptions: true
      }
    );
    const httpCode = response.getResponseCode();
    if (httpCode !== 200) {
      return jsonOut({ result: "error", message: 'DeepSeek API 錯誤，HTTP ' + httpCode });
    }

    const data = JSON.parse(response.getContentText());
    const rawText = (data.choices && data.choices[0]?.message?.content)
      ? data.choices[0].message.content.trim() : '{}';

    const cleanText = rawText.replace(/^```json\s*/i, '').replace(/\s*```$/i, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(cleanText);
    } catch (parseErr) {
      return jsonOut({ result: "success", correct: false, score: 0, feedback: 'AI 回應解析失敗，請重試' });
    }

    if (parsed.correct && name) {
      try {
        const doc = SpreadsheetApp.openById(SHEET_ID);
        const userSheet = doc.getSheetByName('Users');
        addCumulativeToUser(userSheet, name, 1);
      } catch (syncErr) {
        Logger.log('cumulativeCorrect 同步失敗：' + syncErr);
      }
    }

    const resultBody = {
      result: "success",
      correct: !!parsed.correct,
      score: Number(parsed.score) || 0,
      feedback: String(parsed.feedback || '（無評語）')
    };
    if (cache && cacheKey) {
      try { cache.put(cacheKey, JSON.stringify(resultBody), 3600); } catch (_) {}
    }
    return jsonOut(resultBody);

  } catch (err) {
    return jsonOut({ result: "error", message: 'API 呼叫失敗：' + err.toString() });
  }
}

// ==========================================
// 4. 錯題簿工作表相關
// ==========================================
function getWrongBookSheet(doc) {
  let sheet = doc.getSheetByName('WrongBook');
  if (!sheet) {
    sheet = doc.insertSheet('WrongBook');
    sheet.appendRow([
      'UserName', 'QuestionId', 'QuestionData',
      'CorrectStreak', 'WrongCount',
      'AddedAt', 'LastWrongAt', 'LastReviewAt', 'StudyNoteJSON'
    ]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// 🆕 用 canonical key 比對用戶名（跨學年穩定），命中時順手更新名字
function findWrongBookRow(sheet, userName, questionId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  // The full row is only needed after a match; scan the two key columns first.
  const keys = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  // 先精準比對
  for (let i = 0; i < keys.length; i++) {
    if (keys[i][0] === userName && String(keys[i][1]) === String(questionId)) {
      const rowIndex = i + 2;
      return { rowIndex: rowIndex, row: sheet.getRange(rowIndex, 1, 1, 8).getValues()[0] };
    }
  }
  // 再用 canonical 比對（升班改名）
  const target = canonicalKey_(userName);
  if (target) {
    for (let i = 0; i < keys.length; i++) {
      if (canonicalKey_(keys[i][0]) === target && String(keys[i][1]) === String(questionId)) {
        const rowIndex = i + 2;
        sheet.getRange(rowIndex, 1).setValue(userName); // 更新為新名字
        const row = sheet.getRange(rowIndex, 1, 1, 8).getValues()[0];
        return { rowIndex: rowIndex, row: row };
      }
    }
  }
  return null;
}

function handleWrongBookNote_(sheet, payload) {
  const existing = findWrongBookRow(sheet, payload.name, payload.questionId);
  if (!existing) return jsonOut({result:'success', removed:true});
  const header = sheet.getRange(1, 9);
  if (!header.getValue() && sheet.getRange(1, 9, sheet.getLastRow(), 1).isBlank()) header.setValue('StudyNoteJSON');
  if (header.getValue() !== 'StudyNoteJSON') return jsonOut({result:'error', message:'錯題筆記欄位重疊'});
  const note = String(payload.note || '').slice(0, 4000);
  const tags = Array.isArray(payload.tags) ? payload.tags.slice(0,30).map(t => String(t).slice(0,80)) : [];
  sheet.getRange(existing.rowIndex, 9).setValue(JSON.stringify({note, tags}));
  return jsonOut({result:'success'});
}

function readStudyNote_(value) {
  try {
    const parsed = JSON.parse(value);
    if (typeof parsed.note === 'string' && Array.isArray(parsed.tags)) return {note:parsed.note, tags:parsed.tags};
  } catch (_) {}
  return {};
}

function handleWrongBookAdd(sheet, payload) {
  const { name, questionId, questionData } = payload;
  if (!name || !questionId) return jsonOut({ result: "error", message: "缺少 name 或 questionId" });
  
  const existing = findWrongBookRow(sheet, name, questionId);
  const now = new Date();
  
  if (existing) {
    const newWrongCount = (Number(existing.row[4]) || 0) + 1;
    // One write for CorrectStreak, WrongCount, AddedAt (unchanged) and LastWrongAt.
    sheet.getRange(existing.rowIndex, 4, 1, 4).setValues([[0, newWrongCount, existing.row[5], now]]);
  } else {
    sheet.appendRow([
      name,
      String(questionId),
      '',   // QuestionData left empty — frontend resolves by questionId
      0,
      1,
      now,
      now,
      ''
    ]);
  }
  
  return jsonOut({ result: "success" });
}

// wrongbook_review：答對時同步累加 cumulativeCorrect（×2）
function addDailyWrongBookRemoval_(authUser, amount) {
  if (!authUser || !amount) return;
  const day = Utilities.formatDate(new Date(), "GMT+8", "yyyy-MM-dd");
  const userKey = Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, authUser.sub)
  ).replace(/=+$/g, '').slice(0, 32);
  const props = PropertiesService.getScriptProperties();
  const key = 'WRONGBOOK_REMOVED_' + userKey;
  let state = {};
  try { state = JSON.parse(props.getProperty(key) || '{}'); } catch (err) {}
  const count = state.day === day ? Number(state.count) || 0 : 0;
  props.setProperty(key, JSON.stringify({ day: day, count: count + Number(amount) }));
}

function handleWrongBookReview(sheet, userSheet, payload) {
  const { name, questionId, isCorrect } = payload;
  const th = 5;
  
  const existing = findWrongBookRow(sheet, name, questionId);
  if (!existing) return jsonOut({ result: "success", removed: false, newStreak: 0, coinsAwarded: 0 });
  
  const now = new Date();
  
  if (isCorrect) {
    const stage = Number(existing.row[3]) || 0;
    const last = new Date(existing.row[7] || existing.row[5] || 0).getTime();
    if (stage && now.getTime() < last + [0,1,3,7,14][Math.min(stage,4)] * 86400000) {
      return jsonOut({result:'success', early:true, removed:false, newStreak:stage, coinsAwarded:0});
    }
    const newStreak = stage + 1;
    const removed = newStreak >= th;
    // 答對錯題本題目獲得 +1 金幣；連對達標移除再額外獲得 +5 金幣（共 +6 金幣）及 +2 經驗值
    const coinReward = removed ? 6 : 1;
    const xpReward = removed ? 2 : 0;

    if (removed) {
      sheet.deleteRow(existing.rowIndex);
    } else {
      sheet.getRange(existing.rowIndex, 4).setValue(newStreak);
      sheet.getRange(existing.rowIndex, 8).setValue(now);
    }
    addDailyWrongBookRemoval_(payload.authUser, 1);
    awardWrongBookCoinsAndXp_(userSheet, name, coinReward, xpReward, payload.embedded ? 0 : 2);
    if (stage > 0) grantLearningReward_(userSheet, payload.authUser, 'review');
    return jsonOut({ result: "success", removed: removed, newStreak: newStreak, coinsAwarded: coinReward });
  } else {
    const newWrongCount = (Number(existing.row[4]) || 0) + 1;
    sheet.getRange(existing.rowIndex, 4).setValue(0);
    sheet.getRange(existing.rowIndex, 5).setValue(newWrongCount);
    sheet.getRange(existing.rowIndex, 7).setValue(now);
    sheet.getRange(existing.rowIndex, 8).setValue(now);
    return jsonOut({ result: "success", removed: false, newStreak: 0, coinsAwarded: 0 });
  }
}

// 內部工具：直接累加金幣、經驗值與 cumulativeCorrect 到 Users 表（跨學年穩定比對）
function awardWrongBookCoinsAndXp_(userSheet, name, coinDelta, xpDelta, cumulativeInc) {
  const cDelta = Number(coinDelta) || 0;
  const xDelta = Number(xpDelta) || 0;
  const cumInc = Number(cumulativeInc) || 0;
  if (cDelta <= 0 && xDelta <= 0 && cumInc <= 0) return;

  const data = userSheet.getDataRange().getValues();
  const rowIdx0 = findUserRow_(userSheet, data, name);
  if (rowIdx0 !== -1) {
    const rowIndex = rowIdx0 + 1;
    if (xDelta > 0) {
      const curXp = Number(data[rowIdx0][1]) || 0;
      userSheet.getRange(rowIndex, 2).setValue(curXp + xDelta);
    }
    if (cDelta > 0) {
      const curCoins = Number(data[rowIdx0][4]) || 0;
      userSheet.getRange(rowIndex, 5).setValue(curCoins + cDelta);
    }
    if (cumInc > 0) {
      const curCum = Number(data[rowIdx0][8]) || 0;
      userSheet.getRange(rowIndex, 9).setValue(curCum + cumInc);
    }
    return;
  }
  userSheet.appendRow([name, xDelta, '', 0, cDelta, 0, 0, 0, cumInc]);
}

// 內部工具：直接累加 cumulativeCorrect 到 Users 表（跨學年穩定比對）
function addCumulativeToUser(userSheet, name, increment) {
  awardWrongBookCoinsAndXp_(userSheet, name, 0, 0, increment);
}

function handleWrongBookRemove(sheet, payload) {
  const { name, questionId } = payload;
  const existing = findWrongBookRow(sheet, name, questionId);
  if (existing) {
    sheet.deleteRow(existing.rowIndex);
  }
  return jsonOut({ result: "success" });
}

function handleWrongBookClear(sheet, payload) {
  const { name } = payload;
  if (!name) return jsonOut({ result: "error", message: "缺少 name" });
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return jsonOut({ result: "success" });
  const names = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  let removedCount = 0;
  for (let i = names.length - 1; i >= 0; i--) {
    if (sameStudent_(names[i][0], name)) {
      sheet.deleteRow(i + 2);
      removedCount++;
    }
  }
  return jsonOut({ result: "success", removedCount: removedCount });
}

// ==========================================
// 5. 錯題簿移除獎勵（金幣 +5、經驗值 +2）
// ==========================================

// A skip card is consumed by the server so clients cannot set their own balance.
function handleUseSkipCard(sheet, payload) {
  const data = sheet.getDataRange().getValues();
  const rowIdx0 = findUserRow_(sheet, data, payload.name);
  if (rowIdx0 === -1) return jsonOut({ result: "error", message: "找不到該用戶" });
  const rowIndex = rowIdx0 + 1;
  const remaining = Number(data[rowIdx0][7]) || 0;
  if (remaining <= 0) return jsonOut({ result: "error", message: "跳題卡不足" });
  sheet.getRange(rowIndex, 8).setValue(remaining - 1);
  return jsonOut({ result: "success", skipCards: remaining - 1 });
}

function questOwnerKey_(auth) {
  return Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, auth.sub)
  ).replace(/=+$/g, '').slice(0, 32);
}

function dailyRecordDay_(value) {
  return value instanceof Date ? Utilities.formatDate(value, 'Asia/Hong_Kong', 'yyyy-MM-dd') : String(value || '');
}

function dailyQuestProgress_(rows, userKey, day) {
  let completedQuestions = 0;
  let hadPerfect = false;
  for (const row of rows) {
    if (canonicalKey_(row[1]) !== userKey || dailyRecordDay_(row[7]) !== day) continue;
    const total = Number(row[3]) || 0;
    completedQuestions += total;
    if (total > 0 && Number(row[2]) === total) hadPerfect = true;
  }
  return {completedQuestions, hadPerfect};
}

// Reward amounts and daily claim limits are controlled by the server.
function handleClaimQuestReward(sheet, dataSheet, payload) {
  const rewards = { quest_60q: 30, quest_perfect: 50, quest_10wrong: 40 };
  const questId = String(payload.questId || '');
  if (!Object.prototype.hasOwnProperty.call(rewards, questId)) {
    return jsonOut({ result: "error", message: "無效的每日任務" });
  }
  const auth = payload.authUser;
  const day = Utilities.formatDate(new Date(), "GMT+8", "yyyy-MM-dd");
  const userKey = questOwnerKey_(auth);
  const props = PropertiesService.getScriptProperties();
  const claimKey = 'QUEST_CLAIM_' + userKey + '_' + questId;
  if (props.getProperty(claimKey) === day) {
    return jsonOut({ result: "error", duplicate: true, message: "今日已領取此獎勵" });
  }

  const recordLastRow = dataSheet.getLastRow();
  const rows = recordLastRow > 1 ? dataSheet.getRange(2, 1, recordLastRow - 1, 8).getValues() : [];
  const {completedQuestions, hadPerfect} = dailyQuestProgress_(rows, canonicalKey_(payload.name), day);
  let completed = false;
  if (questId === 'quest_60q') completed = completedQuestions >= 60;
  if (questId === 'quest_perfect') completed = hadPerfect;
  if (questId === 'quest_10wrong') {
    const state = JSON.parse(props.getProperty('WRONGBOOK_REMOVED_' + userKey) || '{}');
    completed = state.day === day && Number(state.count) >= 5;
  }
  if (!completed) return jsonOut({ result: "error", message: "伺服器尚未記錄此任務已完成" });
  const data = sheet.getDataRange().getValues();
  const rowIdx0 = findUserRow_(sheet, data, payload.name);
  if (rowIdx0 === -1) return jsonOut({ result: "error", message: "找不到該用戶" });
  const rowIndex = rowIdx0 + 1;
  const newXp = (Number(data[rowIdx0][1]) || 0) + 100;
  const newCoins = (Number(data[rowIdx0][4]) || 0) + rewards[questId];
  sheet.getRange(rowIndex, 2).setValue(newXp);
  sheet.getRange(rowIndex, 5).setValue(newCoins);
  props.setProperty(claimKey, day);
  return jsonOut({ result: "success", newXP: newXp, newCoins: newCoins });
}

function handleWrongBookReward(sheet, payload) {
  const name = payload.name;
  if (!name) return jsonOut({ result: "error", message: "缺少 name" });

  const data = sheet.getDataRange().getValues();
  const rowIdx0 = findUserRow_(sheet, data, name);
  if (rowIdx0 === -1) return jsonOut({ result: "error", message: "找不到該用戶" });
  const rowIndex = rowIdx0 + 1;
  const newXP = (Number(data[rowIdx0][1]) || 0) + 2;
  const newCoins = (Number(data[rowIdx0][4]) || 0) + 5;
  sheet.getRange(rowIndex, 2).setValue(newXP);
  sheet.getRange(rowIndex, 5).setValue(newCoins);
  return jsonOut({ result: "success", newXP: newXP, newCoins: newCoins });
}

// ==========================================
// 6. 任務系統（Assignments + AssignmentSubmissions）
// 
// Assignments 欄位（共 16 欄）：
//   A: AssignmentId       B: Title              C: Scope
//   D: QuestionCount      E: DueDate            F: CreatedBy
//   G: CreatedAt          H: Active             I: TargetForm
//   J: TargetStudents     K: Recurrence         L: RecurrenceEndDate
//   M: TaskType           N: TimeLimitMin       O: TargetCorrect
//   P: ParentAssignmentId
// ==========================================

function getAssignmentSheet(doc) {
  let sheet = doc.getSheetByName('Assignments');
  if (!sheet) {
    sheet = doc.insertSheet('Assignments');
    sheet.appendRow([
      'AssignmentId', 'Title', 'Scope', 'QuestionCount',
      'DueDate', 'CreatedBy', 'CreatedAt', 'Active',
      'TargetForm', 'TargetStudents',
      'Recurrence', 'RecurrenceEndDate',
      'TaskType', 'TimeLimitMin', 'TargetCorrect',
      'ParentAssignmentId'
    ]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  
  // 自動遷移：補上缺失的欄位標題
  const lastCol = sheet.getLastColumn();
  const headers = [
    null, null, null, null, null, null, null, null,  // 1-8 已存在
    'TargetForm', 'TargetStudents',
    'Recurrence', 'RecurrenceEndDate',
    'TaskType', 'TimeLimitMin', 'TargetCorrect',
    'ParentAssignmentId'
  ];
  for (let i = lastCol + 1; i <= 16; i++) {
    if (headers[i - 1]) {
      sheet.getRange(1, i).setValue(headers[i - 1]);
    }
  }
  return sheet;
}

function getAssignmentSubmissionSheet(doc) {
  let sheet = doc.getSheetByName('AssignmentSubmissions');
  if (!sheet) {
    sheet = doc.insertSheet('AssignmentSubmissions');
    sheet.appendRow([
      'AssignmentId', 'StudentName', 'Score', 'Total',
      'Accuracy', 'TimeMs', 'SubmittedAt', 'SpeedrunPassed'
    ]);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < 8) {
    sheet.getRange(1, 8).setValue('SpeedrunPassed');
  }
  return sheet;
}

/* 6-1. 老師建立任務 */
function handleCreateAssignment(sheet, payload) {
  const { 
    title, scope, questionCount, dueDate, createdBy,
    targetForm, targetStudents,
    recurrence, recurrenceEndDate,
    taskType, timeLimitMin, targetCorrect
  } = payload;
  
  if (!payload.authUser?.isTeacher && !verifyAdminToken_(payload.token) && !isTeacherName(createdBy)) {
    return jsonOut({ result: "error", success: false, error: "您不是老師，無法派卷" });
  }
  if (!title || !scope) {
    return jsonOut({ result: "error", success: false, error: "缺少 title 或 scope" });
  }
  
  const id = 'A' + Date.now() + '_' + Math.floor(Math.random() * 1000);
  const now = new Date();
  
  const tForm = targetForm ? String(targetForm).trim() : 'All';
  const tStudentsArr = Array.isArray(targetStudents) ? targetStudents : [];
  const tStudentsJson = tStudentsArr.length > 0 ? JSON.stringify(tStudentsArr) : '';
  
  const rec = recurrence && ['daily','weekly','monthly'].indexOf(recurrence) >= 0
    ? recurrence : 'none';
  const recEnd = recurrenceEndDate || '';
  
  const tType = taskType === 'speedrun' ? 'speedrun' : 'standard';
  const tLimit = tType === 'speedrun' ? (Number(timeLimitMin) || 10) : '';
  const tCorrect = tType === 'speedrun' ? (Number(targetCorrect) || 15) : '';
  
  sheet.appendRow([
    id,
    String(title).trim(),
    String(scope).trim(),
    Number(questionCount) || 20,
    dueDate || '',
    createdBy || '',
    now,
    true,
    tForm,
    tStudentsJson,
    rec,
    recEnd,
    tType,
    tLimit,
    tCorrect,
    ''  // ParentAssignmentId（原始任務無父）
  ]);
  
  return jsonOut({ 
    result: "success", 
    success: true, 
    assignmentId: id,
    id: id
  });
}

/* 6-2. 學生提交任務成績 */
function handleSubmitAssignment(sheet, assignmentSheet, userSheet, payload) {
  const { assignmentId, studentName, score, total, timeMs } = payload;
  
  if (!assignmentId || !studentName) {
    return jsonOut({ result: "error", message: "缺少 assignmentId 或 studentName" });
  }
  
  const assignmentRows = assignmentSheet.getDataRange().getValues();
  let assignment = null;
  for (let i = 1; i < assignmentRows.length; i++) {
    if (String(assignmentRows[i][0]) === String(assignmentId)) { assignment = assignmentRows[i]; break; }
  }
  if (!assignment || String(assignment[7]).toLowerCase() === 'false') {
    return jsonOut({ result: "error", message: "任務不存在或已停止" });
  }
  let targets = [];
  try { targets = JSON.parse(String(assignment[9] || '[]')); } catch (err) {}
  const studentKey = canonicalKey_(studentName);
  if (targets.length && !targets.some(function(target) { return canonicalKey_(target) === studentKey; })) {
    return jsonOut({ result: "error", message: "此任務未指派給你的帳戶" });
  }
  const targetForm = String(assignment[8] || 'All');
  if (!targets.length && targetForm !== 'All') {
    const users = userSheet.getDataRange().getValues();
    let form = '';
    for (let i = 1; i < users.length; i++) {
      if (canonicalKey_(users[i][0]) !== studentKey) continue;
      const match = String(users[i][0] || '').match(/(?:^|\s)([4-6])[A-Z]\d+\s*/i);
      if (match) form = match[1];
      break;
    }
    if (form !== targetForm) return jsonOut({ result: "error", message: "此任務未指派給你的班級" });
  }
  const sc = Number(score), tt = Number(total), ms = Number(timeMs);
  const isSpeedrun = String(assignment[12]).trim() === 'speedrun';
  const timeLimitMs = (Number(assignment[13]) || 0) * 60000;
  const targetCorrect = Number(assignment[14]) || 0;
  const minimumTotal = isSpeedrun && timeLimitMs > 0 && ms >= timeLimitMs ? 0 : 1;
  if (!Number.isInteger(sc) || !Number.isInteger(tt) || !Number.isFinite(ms) ||
      sc < 0 || tt < minimumTotal || sc > tt || tt > 100 || ms < 0 || ms > 86400000) {
    return jsonOut({ result: "error", message: "成績資料無效" });
  }
  const data = sheet.getDataRange().getValues();
  // 🆕 用 canonical 比對，避免升班改名導致重複提交檢查失效
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(assignmentId) && sameStudent_(data[i][1], studentName)) {
      return jsonOut({ result: "success", duplicate: true, message: "已提交過該任務" });
    }
  }
  
  const accuracy = tt > 0 ? Math.round((sc / tt) * 1000) / 10 : 0;
  const speedrunPassed = isSpeedrun ? targetCorrect > 0 && sc >= targetCorrect && ms < timeLimitMs : '';
  
  sheet.appendRow([
    assignmentId,
    studentName,
    sc,
    tt,
    accuracy,
    ms,
    new Date(),
    speedrunPassed
  ]);

  // Standard assignments also run submit_game on the client, so grant a
  // completion coin bonus here; speedruns run standalone and receive XP too.
  const rewardCoins = 15 + (speedrunPassed === true ? 15 : 0);
  const rewardXP = isSpeedrun ? tt : 0;
  const rewardCum = isSpeedrun ? sc : 0;
  if (userSheet && typeof updateUserStats === 'function') {
    const dateStr = Utilities.formatDate(new Date(), "GMT+8", "yyyy-MM-dd");
    updateUserStats(userSheet, studentName, rewardXP, dateStr, rewardCoins, false, rewardCum);
  }

  return jsonOut({ result: "success", rewardCoins, rewardXP, speedrunPassed });
}

/* 6-3. 老師查看任務成績單 */
function handleGetAssignmentReport(sheet, payload) {
  const { assignmentId } = payload;
  if (!assignmentId) {
    return jsonOut({ result: "error", submissions: [], message: "缺少 assignmentId" });
  }
  
  const data = sheet.getDataRange().getValues();
  const submissions = [];
  
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === assignmentId) {
      submissions.push({
        assignmentId: data[i][0],
        studentName: data[i][1],
        score: Number(data[i][2]) || 0,
        total: Number(data[i][3]) || 0,
        accuracy: Number(data[i][4]) || 0,
        timeMs: Number(data[i][5]) || 0,
        submittedAt: data[i][6] ? new Date(data[i][6]).getTime() : 0,
        speedrunPassed: typeof data[i][7] === 'boolean' ? data[i][7] : null
      });
    }
  }
  
  return jsonOut({ result: "success", submissions: submissions });
}

/* 6-4. 老師停用 / 啟用任務 */
function handleToggleAssignment(sheet, payload) {
  const { assignmentId, active } = payload;
  if (!assignmentId) return jsonOut({ result: "error", message: "缺少 assignmentId" });
  
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === assignmentId) {
      sheet.getRange(i + 1, 8).setValue(active === false ? false : true);
      return jsonOut({ result: "success" });
    }
  }
  return jsonOut({ result: "error", message: "找不到該任務" });
}

// ==========================================
// 🆕編輯 6-5. 老師編輯已發佈任務
// 
// 覆寫欄位：B Title、C Scope、D QuestionCount、
//           E DueDate、I TargetForm、J TargetStudents、
//           K Recurrence、L RecurrenceEndDate、
//           M TaskType、N TimeLimitMin、O TargetCorrect
// 不覆寫：A AssignmentId、F CreatedBy、G CreatedAt、
//         H Active、P ParentAssignmentId
// ==========================================
function handleUpdateAssignment(sheet, payload) {
  const {
    assignmentId,
    title, scope, questionCount, dueDate,
    targetForm, targetStudents,
    recurrence, recurrenceEndDate,
    taskType, timeLimitMin, targetCorrect
  } = payload;

  if (!assignmentId) {
    return jsonOut({ result: "error", success: false, error: "缺少 assignmentId" });
  }
  if (!title || !scope) {
    return jsonOut({ result: "error", success: false, error: "缺少 title 或 scope" });
  }

  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (data[i][0] !== assignmentId) continue;

    const rowIndex = i + 1;

    // 目標學生處理
    const tForm = targetForm ? String(targetForm).trim() : 'All';
    const tStudentsArr = Array.isArray(targetStudents) ? targetStudents : [];
    const tStudentsJson = tStudentsArr.length > 0 ? JSON.stringify(tStudentsArr) : '';

    // 循環設定
    const rec = recurrence && ['daily', 'weekly', 'monthly'].indexOf(recurrence) >= 0
      ? recurrence : 'none';
    const recEnd = recurrenceEndDate || '';

    // 任務類型
    const tType = taskType === 'speedrun' ? 'speedrun' : 'standard';
    const tLimit = tType === 'speedrun' ? (Number(timeLimitMin) || 10) : '';
    const tCorrect = tType === 'speedrun' ? (Number(targetCorrect) || 15) : '';

    // 逐欄覆寫（保留 A CreatedBy、G CreatedAt、H Active、P ParentAssignmentId 不動）
    sheet.getRange(rowIndex, 2).setValue(String(title).trim());       // B Title
    sheet.getRange(rowIndex, 3).setValue(String(scope).trim());       // C Scope
    sheet.getRange(rowIndex, 4).setValue(Number(questionCount) || 20);// D QuestionCount
    sheet.getRange(rowIndex, 5).setValue(dueDate || '');              // E DueDate
    sheet.getRange(rowIndex, 9).setValue(tForm);                      // I TargetForm
    sheet.getRange(rowIndex, 10).setValue(tStudentsJson);             // J TargetStudents
    sheet.getRange(rowIndex, 11).setValue(rec);                       // K Recurrence
    sheet.getRange(rowIndex, 12).setValue(recEnd);                    // L RecurrenceEndDate
    sheet.getRange(rowIndex, 13).setValue(tType);                     // M TaskType
    sheet.getRange(rowIndex, 14).setValue(tLimit);                    // N TimeLimitMin
    sheet.getRange(rowIndex, 15).setValue(tCorrect);                  // O TargetCorrect

    return jsonOut({ result: "success", success: true });
  }

  return jsonOut({ result: "error", success: false, error: "找不到該任務，可能已被停用" });
}

// ============================================================
// 7. 自動循環任務處理（由時間觸發器每日呼叫）
// ============================================================

/**
 * 設定每日自動執行的觸發器
 * ⚠️ 部署完成後請手動執行一次此函式來啟動自動循環！
 *    在 Apps Script 編輯器 → 選擇 setupRecurringTrigger → 點擊「執行」
 */
function setupRecurringTrigger() {
  // 先刪除舊的觸發器（避免重複）
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'processRecurringAssignments') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  
  // 建立新的：每天凌晨 1 點執行
  ScriptApp.newTrigger('processRecurringAssignments')
    .timeBased()
    .everyDays(1)
    .atHour(1)
    .create();
  
  Logger.log('✅ 已設定每日 01:00 自動處理循環任務');
}

/**
 * 處理循環任務：檢查所有啟用中的循環任務，到期就建立新一份
 */
function processRecurringAssignments() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    Logger.log('循環任務處理略過：無法取得鎖');
    return 0;
  }

  try {
    const doc = SpreadsheetApp.openById(SHEET_ID);
    const sheet = getAssignmentSheet(doc);
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return 0;

    // Read the assignment table once, then resolve child dates in memory.
    const data = sheet.getRange(2, 1, lastRow - 1, 16).getValues();
    const today = new Date();
    const todayStr = Utilities.formatDate(today, "GMT+8", "yyyy-MM-dd");
    const latestChildByParent = new Map();

    for (let i = 0; i < data.length; i++) {
      const parentId = data[i][15];
      const childCreated = data[i][6] ? new Date(data[i][6]) : null;
      if (!parentId || !childCreated || isNaN(childCreated.getTime())) continue;
      const previous = latestChildByParent.get(parentId);
      if (!previous || childCreated > previous) latestChildByParent.set(parentId, childCreated);
    }

    const newRows = [];
    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      const id = row[0];
      const isActive = !(row[7] === false || String(row[7]).toLowerCase() === 'false');
      const recurrence = row[10];
      const recEndDate = row[11];
      if (!isActive || !recurrence || recurrence === 'none' || row[15]) continue;

      if (recEndDate) {
        const endStr = recEndDate instanceof Date
          ? Utilities.formatDate(recEndDate, "GMT+8", "yyyy-MM-dd")
          : String(recEndDate).slice(0, 10);
        if (todayStr > endStr) continue;
      }

      const createdAt = row[6] ? new Date(row[6]) : null;
      if (!createdAt || isNaN(createdAt.getTime())) continue;
      const lastCreatedAt = latestChildByParent.get(id) || createdAt;
      const daysSinceLast = Math.floor((today - lastCreatedAt) / (1000 * 60 * 60 * 24));
      const shouldCreate =
        (recurrence === 'daily' && daysSinceLast >= 1) ||
        (recurrence === 'weekly' && daysSinceLast >= 7) ||
        (recurrence === 'monthly' && daysSinceLast >= 30);
      if (!shouldCreate) continue;

      const newId = 'A' + Date.now() + '_' + Math.floor(Math.random() * 1000);
      newRows.push([
        newId, row[1] + ' (' + todayStr + ')', row[2], row[3],
        computeNewDueDate(row[4], recurrence), row[5], new Date(), true,
        row[8], row[9], 'none', '', row[12] || 'standard',
        row[13], row[14], id
      ]);
    }

    if (newRows.length) {
      sheet.getRange(lastRow + 1, 1, newRows.length, 16).setValues(newRows);
    }
    Logger.log('循環任務處理完成，共建立 ' + newRows.length + ' 份新任務');
    return newRows.length;
  } catch (err) {
    Logger.log('循環任務處理失敗：' + err);
    throw err;
  } finally {
    lock.releaseLock();
  }
}

/**
 * 自動推算新一份任務的截止日：以原始 dueDate 為基準加上週期
 */
function computeNewDueDate(originalDueDate, recurrence) {
  if (!originalDueDate) return '';
  
  let baseDate;
  if (originalDueDate instanceof Date) {
    baseDate = new Date(originalDueDate);
  } else {
    const s = String(originalDueDate).slice(0, 10);
    const parts = s.split('-');
    if (parts.length !== 3) return '';
    baseDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }
  
  const today = new Date();
  // 推進到「今天之後最近的一次截止日」
  while (baseDate <= today) {
    if (recurrence === 'daily')   baseDate.setDate(baseDate.getDate() + 1);
    if (recurrence === 'weekly')  baseDate.setDate(baseDate.getDate() + 7);
    if (recurrence === 'monthly') baseDate.setMonth(baseDate.getMonth() + 1);
  }
  
  return Utilities.formatDate(baseDate, "GMT+8", "yyyy-MM-dd");
}

// ==========================================
// 8. doGet：回傳所有資料（含累計答對數 + 任務新欄位）
// ==========================================
function doGet(e) {
  const action = String((e && e.parameter && e.parameter.action) || '').trim();
  if (action === 'questions') return getQuestionBankFeed_();
  return jsonOut({ result: "error", authRequired: true, error: "請使用已登入的應用程式。" });
}

function getHomeData_(userParam, canViewClassData, payload, doc) {
  userParam = String(userParam || '').trim();
  const userKey = canonicalKey_(userParam);
  const dataSheet = doc.getSheetByName('Data');
  const userSheet = doc.getSheetByName('Users');
  let reportReward = null;
  if (payload.authUser?.sub) {
    try {
      reportReward = claimQuestionReportRewards_(doc, userSheet, payload.authUser);
    } catch (err) {
      console.warn('Question report reward payout failed:', err && err.message ? err.message : err);
    }
  }
  const wrongBookSheet = getWrongBookSheet(doc);
  const assignmentSheet = getAssignmentSheet(doc);
  const submissionSheet = getAssignmentSubmissionSheet(doc);
  
  // Read bounded sheet widths. Submissions are only needed for a named user.
  const userLastRow = userSheet.getLastRow();
  const userData = userLastRow > 0
    ? userSheet.getRange(1, 1, userLastRow, 9).getValues()
    : [];
  const wrongBookLastRow = wrongBookSheet.getLastRow();
  const wrongBookData = wrongBookLastRow > 0
    ? wrongBookSheet.getRange(1, 1, wrongBookLastRow, 9).getValues()
    : [];
  const assignmentLastRow = assignmentSheet.getLastRow();
  const assignmentData = assignmentLastRow > 0
    ? assignmentSheet.getRange(1, 1, assignmentLastRow, 16).getValues()
    : [];
  const submissionLastRow = userParam ? submissionSheet.getLastRow() : 0;
  const submissionData = submissionLastRow > 0
    ? submissionSheet.getRange(1, 1, submissionLastRow, 8).getValues()
    : [];

  // Data is append-only. Cache the 90-day cutoff row hint in ScriptCache and
  // validate the preceding row before scanning forward.
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 90);
  const dataLastRow = dataSheet.getLastRow();
  let firstRecentRow = dataLastRow + 1;
  if (dataLastRow > 1) {
    const cache = typeof CacheService !== 'undefined' ? CacheService.getScriptCache() : null;
    const cutoffDay = Utilities.formatDate(cutoff, 'GMT+8', 'yyyy-MM-dd');
    let scanStart = 2;
    if (cache) {
      try {
        const hint = JSON.parse(cache.get('HOME_CUTOFF_ROW_V1') || 'null');
        if (hint && hint.day === cutoffDay && Number.isInteger(hint.row) && hint.row >= 2 && hint.row <= dataLastRow) {
          const checkVal = hint.row === 2 ? null : dataSheet.getRange(hint.row - 1, 1).getValue();
          const checkDate = checkVal ? (checkVal instanceof Date ? checkVal : new Date(checkVal)) : null;
          if (hint.row === 2 || (checkDate && !isNaN(checkDate.getTime()) && checkDate < cutoff)) {
            scanStart = hint.row;
          }
        }
      } catch (_) {}
    }
    const dateValues = dataSheet.getRange(scanStart, 1, dataLastRow - scanStart + 1, 1).getValues();
    for (let i = 0; i < dateValues.length; i++) {
      const value = dateValues[i][0];
      if (!value) continue;
      const rowDate = value instanceof Date ? value : new Date(value);
      if (rowDate >= cutoff && i + scanStart < firstRecentRow) firstRecentRow = i + scanStart;
    }
    if (cache) {
      try {
        cache.put('HOME_CUTOFF_ROW_V1', JSON.stringify({ day: cutoffDay, row: Math.min(firstRecentRow, dataLastRow) }), 21600);
      } catch (_) {}
    }
  }
  let filteredRecords = [];
  if (firstRecentRow <= dataLastRow) {
    const rows = dataSheet.getRange(
      firstRecentRow, 1, dataLastRow - firstRecentRow + 1, 9
    ).getValues();
    filteredRecords = rows.filter(function(row) {
      if (!row[0]) return false;
      const rowDate = row[0] instanceof Date ? row[0] : new Date(row[0]);
      return rowDate >= cutoff;
    });
  }

  let userWrongBook = {};
  let userCumulativeCorrect = 0;
  
  if (userParam) {
    // 解析錯題簿（🆕 用 canonical 比對，升班後仍撈得到）
    for (let i = 1; i < wrongBookData.length; i++) {
      const row = wrongBookData[i];
      if (row[1] && canonicalKey_(row[0]) === userKey) {
        try {
          userWrongBook[String(row[1])] = {
            ...readStudyNote_(row[8]),
            correctStreak: Number(row[3]) || 0,
            wrongCount: Number(row[4]) || 0,
            addedAt: row[5] ? new Date(row[5]).getTime() : 0,
            lastWrongAt: row[6] ? new Date(row[6]).getTime() : 0,
            lastReviewAt: row[7] ? new Date(row[7]).getTime() : 0
          };
        } catch (err) {}
      }
    }
    
    // 取出該用戶的累計答對題目數（🆕 用 canonical 比對）
    for (let i = 1; i < userData.length; i++) {
      if (canonicalKey_(userData[i][0]) === userKey) {
        userCumulativeCorrect = Number(userData[i][8]) || 0;
        break;
      }
    }
  }
  
  // 取出所有「啟用中」的任務
  const assignments = [];
  for (let i = 1; i < assignmentData.length; i++) {
    const row = assignmentData[i];
    if (!row[0]) continue;
    const isActive = row[7] === false || row[7] === 'FALSE' || String(row[7]).toLowerCase() === 'false' ? false : true;
    if (!isActive) continue;
    
    let targetStudents = [];
    const rawTargetStudents = row[9];
    if (rawTargetStudents) {
      try {
        const parsed = JSON.parse(String(rawTargetStudents));
        if (Array.isArray(parsed)) targetStudents = parsed;
      } catch (err) {}
    }
    
    const targetForm = row[8] ? String(row[8]).trim() : 'All';
    
    const recurrence = row[10] ? String(row[10]).trim() : 'none';
    const recurrenceEndDate = row[11] 
      ? (row[11] instanceof Date 
          ? Utilities.formatDate(row[11], "GMT+8", "yyyy-MM-dd") 
          : String(row[11]).slice(0, 10))
      : '';
    const taskType = row[12] ? String(row[12]).trim() : 'standard';
    const timeLimitMin = row[13] !== '' && row[13] !== null && row[13] !== undefined 
      ? Number(row[13]) || null : null;
    const targetCorrect = row[14] !== '' && row[14] !== null && row[14] !== undefined 
      ? Number(row[14]) || null : null;
    const parentAssignmentId = row[15] ? String(row[15]).trim() : '';
    
    assignments.push({
      id: row[0],
      title: row[1] || '',
      scope: row[2] || '',
      questionCount: Number(row[3]) || 20,
      dueDate: row[4] ? (row[4] instanceof Date ? Utilities.formatDate(row[4], "GMT+8", "yyyy-MM-dd") : String(row[4])) : '',
      createdBy: row[5] || '',
      createdAt: row[6] ? new Date(row[6]).getTime() : 0,
      active: true,
      targetForm: targetForm,
      targetStudents: targetStudents,
      recurrence: recurrence,
      recurrenceEndDate: recurrenceEndDate,
      taskType: taskType,
      timeLimitMin: timeLimitMin,
      targetCorrect: targetCorrect,
      parentAssignmentId: parentAssignmentId
    });
  }
  assignments.sort((a, b) => b.createdAt - a.createdAt);
  
  // 取出指定用戶的提交記錄（🆕 用 canonical 比對，撈得到舊名字提交）
  const mySubmissions = [];
  if (userParam) {
    for (let i = 1; i < submissionData.length; i++) {
      const row = submissionData[i];
      if (canonicalKey_(row[1]) === userKey) {
        mySubmissions.push({
          assignmentId: row[0],
          studentName: row[1],
          score: Number(row[2]) || 0,
          total: Number(row[3]) || 0,
          accuracy: Number(row[4]) || 0,
          timeMs: Number(row[5]) || 0,
          submittedAt: row[6] ? new Date(row[6]).getTime() : 0,
          speedrunPassed: typeof row[7] === 'boolean' ? row[7] : null
        });
      }
    }
  }
  
  // 🆕 全班錯題本聚合（給教師儀表板「班級易錯題 Top 10」用）
  // 結構：{ 學生原始全名: { 題目ID: { wrongCount, correctStreak, ... } } }
  const wrongBookAll = {};
  if (canViewClassData) {
    for (let i = 1; i < wrongBookData.length; i++) {
      const row = wrongBookData[i];
      const sName = String(row[0] || '').trim();
      const qId = row[1] ? String(row[1]) : '';
      if (!sName || !qId) continue;
      if (!wrongBookAll[sName]) wrongBookAll[sName] = {};
      wrongBookAll[sName][qId] = {
        correctStreak: Number(row[3]) || 0,
        wrongCount:    Number(row[4]) || 0,
        addedAt:       row[5] ? new Date(row[5]).getTime() : 0,
        lastWrongAt:   row[6] ? new Date(row[6]).getTime() : 0,
        lastReviewAt:  row[7] ? new Date(row[7]).getTime() : 0
      };
    }
  }

  const currentUserName = userParam;
  let currentStudentForm = "";
  const formForName = function(name) {
    const match = String(name || '').match(/(?:^|\s)([4-6])[A-Z]\d+\s*/i);
    return match ? match[1] : "";
  };
  for (let i = 1; i < userData.length; i++) {
    if (canonicalKey_(userData[i][0]) === userKey) {
      currentStudentForm = formForName(userData[i][0]);
      break;
    }
  }
  if (!currentStudentForm) {
    let latestOwnRecord = null;
    for (let i = 0; i < filteredRecords.length; i++) {
      if (canonicalKey_(filteredRecords[i][1]) !== userKey) continue;
      if (!latestOwnRecord || new Date(filteredRecords[i][0]) > new Date(latestOwnRecord[0])) latestOwnRecord = filteredRecords[i];
    }
    if (latestOwnRecord) currentStudentForm = formForName(latestOwnRecord[1]);
  }

  const eligibleAssignments = canViewClassData ? assignments : assignments
    .filter(function(assignment) {
      if (assignment.targetStudents && assignment.targetStudents.length) {
        return assignment.targetStudents.some(function(target) {
          return canonicalKey_(target) === userKey;
        });
      }
      if (!assignment.targetForm || assignment.targetForm === 'All') return true;
      return currentStudentForm && String(assignment.targetForm) === currentStudentForm;
    })
    .map(function(assignment) {
      return Object.assign({}, assignment, { targetStudents: [] });
    });

  const now = new Date();
  const isoDay = Number(Utilities.formatDate(now, "GMT+8", "u"));
  const weekStartDate = new Date(now.getTime() - Math.max(0, isoDay - 1) * 86400000);
  const weekStartStr = Utilities.formatDate(weekStartDate, "GMT+8", "yyyy-MM-dd");
  const visibleRecords = canViewClassData ? filteredRecords : filteredRecords.filter(function(row) {
    const rowName = String(row[1] || '');
    const rowDate = String(row[7] || '');
    return canonicalKey_(rowName) === userKey || rowDate >= weekStartStr;
  });
  const visibleUsers = canViewClassData ? userData.slice(1) : userData.slice(1).map(function(row) {
    return canonicalKey_(row[0]) === userKey ? row.slice(0, 9) : [row[0], row[1]];
  });

  const day = Utilities.formatDate(now, "GMT+8", "yyyy-MM-dd");
  let dailyChallenge = null;
  let dailyRewardPaid = null;
  if (payload.authUser?.sub) {
    const props = PropertiesService.getScriptProperties();
    const owner = questOwnerKey_(payload.authUser);
    const { completedQuestions, hadPerfect } = dailyQuestProgress_(filteredRecords, userKey, day);
    let wrongState = {};
    try { wrongState = JSON.parse(props.getProperty('WRONGBOOK_REMOVED_' + owner) || '{}'); } catch (_) {}
    const wrongReviewed = wrongState.day === day ? (Number(wrongState.count) || 0) : 0;
    const quests = {
      quest_60q: props.getProperty('QUEST_CLAIM_' + owner + '_quest_60q') === day,
      quest_perfect: props.getProperty('QUEST_CLAIM_' + owner + '_quest_perfect') === day,
      quest_10wrong: props.getProperty('QUEST_CLAIM_' + owner + '_quest_10wrong') === day
    };
    dailyChallenge = { day, completedQuestions, hadPerfect, wrongReviewed, claimed: quests.quest_60q, quests };
    const playerRow = userData.findIndex((row, i) => i > 0 && canonicalKey_(row[0]) === userKey);
    if (playerRow > 0 && userSheet.getRange(1, PET_ROOM_COLUMN_).getValue() === PET_ROOM_HEADER_) {
      try {
        const room = JSON.parse(userSheet.getRange(playerRow + 1, PET_ROOM_COLUMN_).getValue() || 'null');
        dailyRewardPaid = room?.subject === payload.authUser.sub && room.planDay === Math.floor(Date.parse(day) / 86400000);
      } catch (_) {}
    }
  }
  const response = {
    dailyChallenge, dailyRewardPaid, reportReward,
    records: visibleRecords,
    improvement: weeklyImprovement_(filteredRecords, weekStartStr),
    weeklyCorrect: weeklyCorrectFromLogs_(doc, userSheet, userData, filteredRecords, weekStartStr, day),
    users: visibleUsers,
    wrongBook: userWrongBook,
    wrongBookAll: canViewClassData ? wrongBookAll : {},
    cumulativeCorrect: userCumulativeCorrect,
    assignments: eligibleAssignments,
    mySubmissions: mySubmissions
  };

  return jsonOut(response);
}

// shortcut: reads the current month's AnswerLog sheet(s) in full per get_home_data; cache/incrementally aggregate if a monthly sheet grows past ~20k rows.
function weeklyCorrectFromLogs_(doc, userSheet, userData, records, weekStartStr, todayStr) {
  if (!userSheet || !userData || userData.length <= 1) return null;
  const months = [weekStartStr.slice(0, 7).replace('-', '')];
  const todayMonth = todayStr.slice(0, 7).replace('-', '');
  if (todayMonth !== months[0]) months.push(todayMonth);

  const sheets = months.map(m => doc.getSheetByName('AnswerLog_' + m)).filter(s => s && s.getLastRow() > 1);
  if (!sheets.length) return null;

  if (userSheet.getRange(1, PET_ROOM_COLUMN_).getValue() !== PET_ROOM_HEADER_) return null;
  const roomCells = userSheet.getRange(2, PET_ROOM_COLUMN_, userData.length - 1, 1).getValues();
  const accountToName = new Map();
  for (let i = 1; i < userData.length; i++) {
    const rawName = String(userData[i][0] || '').trim();
    if (!rawName || rawName === '訪客 (未登入)' || rawName === 'Guest') continue;
    const cell = roomCells[i - 1][0];
    if (!cell) continue;
    try {
      const room = JSON.parse(cell);
      if (room && room.subject) accountToName.set(studyOwnerKey_({ sub: room.subject }), rawName);
    } catch (_) {}
  }
  if (!accountToName.size) return null;

  const counts = new Map();
  const seenKeys = new Set();
  for (const sheet of sheets) {
    const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 14).getValues();
    for (const row of rows) {
      const rawAt = row[1];
      if (!rawAt) continue;
      const at = rawAt instanceof Date ? rawAt : new Date(rawAt);
      if (isNaN(at.getTime())) continue;
      const rowDay = Utilities.formatDate(at, 'Asia/Hong_Kong', 'yyyy-MM-dd');
      if (rowDay < weekStartStr || rowDay > todayStr) continue;
      if (ANSWER_MODES_.indexOf(String(row[8] || '')) === -1) continue;
      const name = accountToName.get(String(row[3] || ''));
      if (!name) continue;
      seenKeys.add(canonicalKey_(name));
      const isCorrect = row[13] === true || String(row[13]).toUpperCase() === 'TRUE';
      counts.set(name, (counts.get(name) || 0) + (isCorrect ? 1 : 0));
    }
  }
  if (!seenKeys.size) return null;

  // Keep Data mc scores only for students with no AnswerLog entries this week (avoid double-counting).
  for (const r of records) {
    const name = String(r[1] || '').trim();
    if (!name || name === '訪客 (未登入)' || name === 'Guest') continue;
    if (!/mc/i.test(String(r[6] || ''))) continue;
    const rowDay = dailyRecordDay_(r[7]) || (r[0] ? dailyRecordDay_(r[0]) : '');
    if (!rowDay || rowDay < weekStartStr || rowDay > todayStr) continue;
    if (seenKeys.has(canonicalKey_(name))) continue;
    counts.set(name, (counts.get(name) || 0) + (Number(r[2]) || 0));
  }

  return Array.from(counts.entries()).filter(([, c]) => c > 0);
}

// ==========================================
// 9. 課堂心得 (Lesson Reflection) 儲存
// ==========================================
function getLessonReflectionSheet_(doc) {
  let sheet = doc.getSheetByName('LessonReflections');
  if (!sheet) {
    sheet = doc.insertSheet('LessonReflections');
    sheet.appendRow([
      'SubmittedAt', 'LessonDate', 'Subject', 'LessonTitle',
      'StudentName', 'StudentEmail', 'Learned', 'Confidence',
      'OpenQuestion', 'NextStep', 'ResolvedAt', 'TeacherHidden'
    ]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function safeReflectionCell_(value) {
  const text = String(value == null ? '' : value);
  return /^[=+@\-]/.test(text) ? "'" + text : text;
}

function handleLessonReflectionSubmit_(doc, payload) {
  const user = payload.authUser;
  const lessonDate = String(payload.lessonDate || '').trim().slice(0, 10);
  const subject = String(payload.subject || '').trim().slice(0, 80);
  const lessonTitle = String(payload.lessonTitle || '').trim().slice(0, 160);
  const learned = String(payload.learned || '').trim().slice(0, 2000);
  const confidence = Number(payload.confidence);
  const question = String(payload.question || '').trim().slice(0, 1200);
  const nextStep = String(payload.nextStep || '').trim().slice(0, 1200);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(lessonDate)) {
    return jsonOut({ result: "error", success: false, message: "請提供有效的上課日期。" });
  }
  if (!lessonTitle || !learned) {
    return jsonOut({ result: "error", success: false, message: "請填寫課堂主題與學習收穫。" });
  }
  if (!Number.isInteger(confidence) || confidence < 1 || confidence > 5) {
    return jsonOut({ result: "error", success: false, message: "請選擇 1 至 5 的理解程度。" });
  }

  const sheet = getLessonReflectionSheet_(doc);
  sheet.appendRow([
    new Date(),
    lessonDate,
    safeReflectionCell_(subject),
    safeReflectionCell_(lessonTitle),
    safeReflectionCell_(user.name),
    safeReflectionCell_(user.email),
    safeReflectionCell_(learned),
    confidence,
    safeReflectionCell_(question),
    safeReflectionCell_(nextStep)
  ]);

  return jsonOut({ result: "success", success: true });
}

function handleGetLessonReflections_(doc, verifiedUser, payload) {
  const canView = Boolean(verifiedUser && verifiedUser.isTeacher) || verifyAdminToken_(payload.adminToken);
  if (!canView) {
    return jsonOut({ result: "error", success: false, message: "僅限老師檢視課堂即時便利貼牆。" });
  }

  const sheet = doc.getSheetByName('LessonReflections');
  const tz = 'Asia/Hong_Kong';
  const serverTime = Utilities.formatDate(new Date(), tz, 'HH:mm:ss');
  if (!sheet || sheet.getLastRow() < 2) {
    return jsonOut({
      result: "success",
      success: true,
      reflections: [],
      dates: [],
      lessons: [],
      serverTime: serverTime
    });
  }

  const filterDate = String(payload.lessonDate || '').trim();
  const filterLesson = String(payload.lessonTitle || '').trim();
  const limit = Math.min(200, Math.max(10, Number(payload.limit) || 120));

  const colCount = Math.min(12, Math.max(10, sheet.getLastColumn()));
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, colCount).getValues();
  const dateSet = new Set();
  const lessonSet = new Set();
  const rows = [];

  for (let i = 0; i < values.length; i++) {
    const r = values[i];
    const submittedRaw = r[0];
    const submittedDate = submittedRaw instanceof Date ? submittedRaw : new Date(submittedRaw);
    const submittedIso = !isNaN(submittedDate.getTime()) ? submittedDate.toISOString() : '';
    const submittedTime = !isNaN(submittedDate.getTime())
      ? Utilities.formatDate(submittedDate, tz, 'HH:mm')
      : '';
    const lessonDateRaw = r[1];
    const lessonDate = lessonDateRaw instanceof Date
      ? Utilities.formatDate(lessonDateRaw, tz, 'yyyy-MM-dd')
      : String(lessonDateRaw || '').trim().slice(0, 10);
    const subject = String(r[2] || '').trim();
    const lessonTitle = String(r[3] || '').trim();
    const studentName = String(r[4] || '').trim();
    const learned = String(r[6] || '').trim();
    const confidence = Number(r[7]) || 0;
    const question = String(r[8] || '').trim();
    const nextStep = String(r[9] || '').trim();

    if (!learned && !question && !nextStep) continue;
    if (lessonDate) dateSet.add(lessonDate);
    if (!filterDate || filterDate === 'all' || lessonDate === filterDate) {
      if (lessonTitle) lessonSet.add(lessonTitle);
    }

    if (filterDate && filterDate !== 'all' && lessonDate !== filterDate) continue;
    if (filterLesson && filterLesson !== 'all' && lessonTitle !== filterLesson) continue;

    rows.push({
      id: 'ref_' + (i + 2) + '_' + (submittedIso || i),
      rowNumber: i + 2,
      submittedAt: submittedIso,
      submittedTime: submittedTime,
      lessonDate: lessonDate,
      subject: subject,
      lessonTitle: lessonTitle,
      studentName: studentName,
      verifiedAuthor: String(r[5] || '').trim().toLowerCase().endsWith('@' + SCHOOL_EMAIL_DOMAIN_.toLowerCase()),
      learned: learned,
      confidence: confidence,
      question: question,
      nextStep: nextStep,
      hidden: colCount >= 12 ? Boolean(String(r[11] || '').trim()) : false
    });
  }

  rows.reverse();
  return jsonOut({
    result: "success",
    success: true,
    reflections: rows.slice(0, limit),
    dates: Array.from(dateSet).sort().reverse(),
    lessons: Array.from(lessonSet),
    serverTime: serverTime
  });
}

function reflectionBelongsToUser_(rowName, rowEmail, verifiedUser) {
  if (!verifiedUser) return false;
  const userEmail = String(verifiedUser.email || '').trim().toLowerCase();
  const cellEmail = String(rowEmail || '').trim().toLowerCase();
  if (userEmail && cellEmail) {
    return userEmail === cellEmail;
  }
  const userName = String(verifiedUser.name || '').trim();
  const cellName = String(rowName || '').trim();
  if (!userName || !cellName) return false;
  return cellName === userName || sameStudent_(cellName, userName);
}

function parseReflectionTimestampIso_(raw) {
  if (raw == null || raw === '') return '';
  const d = raw instanceof Date ? raw : new Date(raw);
  return !isNaN(d.getTime()) ? d.toISOString() : String(raw || '').trim();
}

function handleGetMyLessonReflections_(doc, verifiedUser, payload) {
  const sheet = doc.getSheetByName('LessonReflections');
  const tz = 'Asia/Hong_Kong';
  if (!sheet || sheet.getLastRow() < 2) {
    return jsonOut({ result: "success", success: true, reflections: [] });
  }

  const limit = Math.min(200, Math.max(10, Number(payload.limit) || 150));
  const colCount = Math.min(11, Math.max(10, sheet.getLastColumn()));
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, colCount).getValues();
  const rows = [];

  for (let i = 0; i < values.length; i++) {
    const r = values[i];
    const studentName = String(r[4] || '').trim();
    const studentEmail = String(r[5] || '').trim();
    if (!reflectionBelongsToUser_(studentName, studentEmail, verifiedUser)) continue;

    const learned = String(r[6] || '').trim();
    const question = String(r[8] || '').trim();
    const nextStep = String(r[9] || '').trim();
    if (!learned && !question && !nextStep) continue;

    const submittedRaw = r[0];
    const submittedDate = submittedRaw instanceof Date ? submittedRaw : new Date(submittedRaw);
    const submittedIso = !isNaN(submittedDate.getTime()) ? submittedDate.toISOString() : '';
    const submittedTime = !isNaN(submittedDate.getTime())
      ? Utilities.formatDate(submittedDate, tz, 'HH:mm')
      : '';
    const lessonDateRaw = r[1];
    const lessonDate = lessonDateRaw instanceof Date
      ? Utilities.formatDate(lessonDateRaw, tz, 'yyyy-MM-dd')
      : String(lessonDateRaw || '').trim().slice(0, 10);
    const resolvedIso = colCount >= 11 ? parseReflectionTimestampIso_(r[10]) : '';

    rows.push({
      id: 'ref_' + (i + 2) + '_' + (submittedIso || i),
      rowNumber: i + 2,
      submittedAt: submittedIso,
      submittedTime: submittedTime,
      lessonDate: lessonDate,
      subject: String(r[2] || '').trim(),
      lessonTitle: String(r[3] || '').trim(),
      learned: learned,
      confidence: Number(r[7]) || 0,
      question: question,
      nextStep: nextStep,
      resolvedAt: resolvedIso
    });
  }

  rows.reverse();
  return jsonOut({
    result: "success",
    success: true,
    reflections: rows.slice(0, limit)
  });
}

function handleToggleReflectionResolved_(doc, verifiedUser, payload) {
  const sheet = doc.getSheetByName('LessonReflections');
  const rowNumber = Number(payload.rowNumber);
  const resolved = Boolean(payload.resolved);
  const expectedSubmittedAt = String(payload.submittedAt || '').trim();

  if (!sheet || !Number.isInteger(rowNumber) || rowNumber < 2 || rowNumber > sheet.getLastRow()) {
    return jsonOut({ result: "error", success: false, message: "找不到對應的心得紀錄。" });
  }

  const colCount = Math.min(11, Math.max(10, sheet.getLastColumn()));
  const r = sheet.getRange(rowNumber, 1, 1, colCount).getValues()[0];
  if (!reflectionBelongsToUser_(r[4], r[5], verifiedUser)) {
    return jsonOut({ result: "error", success: false, message: "無法修改其他同學的心得紀錄。" });
  }

  const actualSubmittedIso = parseReflectionTimestampIso_(r[0]);
  if (expectedSubmittedAt && actualSubmittedIso && expectedSubmittedAt !== actualSubmittedIso) {
    return jsonOut({ result: "error", success: false, message: "紀錄位置已更新，請重新整理後再試。" });
  }

  if (!String(sheet.getRange(1, 11).getValue() || '').trim()) {
    sheet.getRange(1, 11).setValue('ResolvedAt');
  }
  const resolvedAt = resolved ? new Date().toISOString() : '';
  sheet.getRange(rowNumber, 11).setValue(resolvedAt);

  return jsonOut({
    result: "success",
    success: true,
    rowNumber: rowNumber,
    resolvedAt: resolvedAt
  });
}

function handleToggleReflectionHidden_(doc, verifiedUser, payload) {
  const canView = Boolean(verifiedUser && verifiedUser.isTeacher) || verifyAdminToken_(payload.adminToken);
  if (!canView) {
    return jsonOut({ result: "error", success: false, message: "僅限老師管理便利貼顯示狀態。" });
  }
  const sheet = doc.getSheetByName('LessonReflections');
  if (!sheet || sheet.getLastRow() < 2) {
    return jsonOut({ result: "success", success: true });
  }
  if (!String(sheet.getRange(1, 12).getValue() || '').trim()) {
    sheet.getRange(1, 12).setValue('TeacherHidden');
  }

  if (payload.restoreAll) {
    const lastRow = sheet.getLastRow();
    const rowNumbers = Array.isArray(payload.rowNumbers)
      ? payload.rowNumbers.map(Number).filter(n => Number.isInteger(n) && n >= 2 && n <= lastRow)
      : [];
    if (rowNumbers.length > 0) {
      rowNumbers.forEach(rn => sheet.getRange(rn, 12).setValue(''));
    } else {
      const empties = Array.from({ length: lastRow - 1 }, () => ['']);
      sheet.getRange(2, 12, lastRow - 1, 1).setValues(empties);
    }
    return jsonOut({ result: "success", success: true, restored: true });
  }

  const rowNumber = Number(payload.rowNumber);
  const hidden = Boolean(payload.hidden);
  const expectedSubmittedAt = String(payload.submittedAt || '').trim();
  if (!Number.isInteger(rowNumber) || rowNumber < 2 || rowNumber > sheet.getLastRow()) {
    return jsonOut({ result: "error", success: false, message: "找不到對應的心得紀錄。" });
  }
  const r = sheet.getRange(rowNumber, 1, 1, Math.min(12, Math.max(10, sheet.getLastColumn()))).getValues()[0];
  const actualSubmittedIso = parseReflectionTimestampIso_(r[0]);
  if (expectedSubmittedAt && actualSubmittedIso && expectedSubmittedAt !== actualSubmittedIso) {
    return jsonOut({ result: "error", success: false, message: "紀錄位置已更新，請重新整理後再試。" });
  }
  const hiddenAt = hidden ? new Date().toISOString() : '';
  sheet.getRange(rowNumber, 12).setValue(hiddenAt);
  return jsonOut({ result: "success", success: true, rowNumber: rowNumber, hiddenAt: hiddenAt });
}

const PLAYER_AVATAR_SHEET_ = 'PlayerAvatars';
const PLAYER_AVATAR_SIZE_ = 96;

function validPlayerAvatar_(image) {
  if (typeof image !== 'string' || image.length > 48000 || image.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) return false;
  const bytes = Utilities.base64Decode(image).map(byte => byte & 255);
  const header = [137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,
    0,0,0,PLAYER_AVATAR_SIZE_,0,0,0,PLAYER_AVATAR_SIZE_];
  const end = [0,0,0,0,73,69,78,68,174,66,96,130];
  return bytes.length > 45 && header.every((byte, i) => bytes[i] === byte) &&
    end.every((byte, i) => bytes[bytes.length - end.length + i] === byte);
}

function readPlayerAvatar_(doc, user) {
  if (!user.sub) return jsonOut({result:'error',authRequired:true});
  const sheet = doc.getSheetByName(PLAYER_AVATAR_SHEET_);
  const cell = sheet && findExactCell_(sheet, 1, studyOwnerKey_(user));
  const image = cell ? sheet.getRange(cell.getRow(), 2).getValue() : '';
  return jsonOut({result:'success',image});
}

function savePlayerAvatar_(doc, user, image) {
  if (!user.sub) return jsonOut({result:'error',authRequired:true});
  if (image !== '' && !validPlayerAvatar_(image)) {
    return jsonOut({result:'error',error:'頭像格式或大小不符，請重新選擇圖片。'});
  }
  let sheet = doc.getSheetByName(PLAYER_AVATAR_SHEET_);
  if (!sheet) {
    if (!image) return jsonOut({result:'success',image:''});
    sheet = doc.insertSheet(PLAYER_AVATAR_SHEET_);
    sheet.getRange(1, 1, 1, 2).setValues([['AccountKey','PngBase64']]);
  }
  const owner = studyOwnerKey_(user);
  const cell = findExactCell_(sheet, 1, owner);
  const row = cell ? cell.getRow() : sheet.getLastRow() + 1;
  sheet.getRange(row, 1, 1, 2).setValues([[owner, image]]);
  return jsonOut({result:'success',image});
}

function listPlayerAvatars_(doc, names) {
  if (!Array.isArray(names) || names.length > 60 || names.some(name => typeof name !== 'string' || name.length > 150)) {
    return jsonOut({result:'error',error:'排行榜頭像名單格式不符。'});
  }
  const sheet = doc.getSheetByName(PLAYER_AVATAR_SHEET_);
  if (!names.length || !sheet || sheet.getLastRow() < 2) return jsonOut({result:'success',avatars:[]});
  const users = doc.getSheetByName('Users');
  if (!users || users.getLastRow() < 2 ||
      users.getRange(1, PET_ROOM_COLUMN_).getValue() !== PET_ROOM_HEADER_) {
    return jsonOut({result:'success',avatars:[]});
  }
  const count = users.getLastRow() - 1;
  const registeredNames = users.getRange(2, 1, count, 1).getValues();
  const rooms = users.getRange(2, PET_ROOM_COLUMN_, count, 1).getValues();
  const members = new Map();
  registeredNames.forEach(([name], index) => {
    const key = canonicalKey_(name);
    if (!key) return;
    if (members.has(key)) {
      members.set(key, null);
      return;
    }
    let subject;
    try { subject = JSON.parse(rooms[index][0] || 'null')?.subject; } catch (_) {}
    members.set(key, {name:String(name).trim(),subject});
  });
  const ownerRows = new Map(sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues()
    .map(([owner],index) => [owner,index + 2]));
  const avatars = [];
  for (const name of new Set(names)) {
    const member = members.get(canonicalKey_(name));
    if (!member?.subject || member.name !== name) continue;
    const row = ownerRows.get(studyOwnerKey_({sub:member.subject}));
    const image = row ? sheet.getRange(row, 2).getValue() : '';
    if (image) avatars.push([name,image]);
  }
  return jsonOut({result:'success',avatars});
}

function studyOwnerKey_(user) {
  return 'u_' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(user.sub))
  );
}

// The private teacher build and scheduled student release are independent.
function mistbudPreviewAllowed_(user) {
  if (!user?.isTeacher || !user.sub || !user.email) return false;
  try {
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('MISTBUD_PREVIEW_ENABLED') !== 'true') return false;
    const list = JSON.parse(props.getProperty('MISTBUD_PREVIEW_TEACHERS') || '[]');
    return Array.isArray(list) && list.includes(user.email);
  } catch (_) { return false; }
}

// Resolve the existing school account without assigning a wallet or writing
// to Users. For older, unbound rows require a single verified school name.
function mistbudAccount_(user,doc) {
  const users=doc.getSheetByName('Users');
  const n=users && users.getLastRow();
  if (!n || n<2) return null;
  const rows=users.getRange(1,1,n,PET_ROOM_COLUMN_).getValues();
  const col=PET_ROOM_COLUMN_-1;
  if (rows[0][col] && rows[0][col]!==PET_ROOM_HEADER_) return null;
  const bound=[], named=[];
  const name=canonicalKey_(user.name);
  for (let i=1;i<rows.length;i++) {
    const row=rows[i];
    if (row[col] && rows[0][col]===PET_ROOM_HEADER_) {
      try { if (JSON.parse(row[col])?.subject===user.sub) bound.push(row); } catch (_) {}
    }
    if (name && canonicalKey_(row[0])===name) named.push(row);
  }
  const row=bound.length===1 ? bound[0] :
    !bound.length && named.length===1 && !named[0][col] ? named[0] : null;
  if (!row) return null;
  const xp=Number(row[1]), coins=Number(row[4]);
  if (!Number.isSafeInteger(xp) || xp<0) return null;
  return {xp,wallet:bound.length===1 && Number.isSafeInteger(coins) && coins>=0 ? {xp,coins} : null};
}

function mistbudGate_(user,checked={}) {
  const remaining=Date.parse('2027-01-01T00:00:00+08:00')-Date.now();
  if (remaining>0) return {state:'soon',remaining};
  try {
    if (!user?.sub || !user.email || PropertiesService.getScriptProperties().getProperty('MISTBUD_STUDENT_PAUSED')==='true') {
      return {state:'paused'};
    }
    checked.doc=SpreadsheetApp.openById(SHEET_ID);
    checked.account=mistbudAccount_(user,checked.doc);
    if (!checked.account) return {state:'unverified'};
    // Use the ordinary XP curve, without the teacher pet-unlock override.
    return {state:petRoomLimit_(checked.account.xp)>=16 ? 'open' : 'level'};
  } catch (_) { return {state:'unverified'}; }
}

// Read-only. Never issue a ticket, distribute rewards or return other players.
function mistbudStatus_(user,checked={}) {
  const doc = checked.doc || SpreadsheetApp.openById(SHEET_ID);
  const wallet=(checked.account || mistbudAccount_(user,doc))?.wallet || null;
  const day = bossDay_(Date.now());
  const players = bossRead_(doc).players.filter(p=>p.day===day);
  const me = players.find(p=>p.sub===user.sub);
  const {hp:max,lives,threshold,reward} = BOSS_RULES_;
  const hp = Math.max(0,max-players.reduce((n,p)=>n+p.damage,0));
  return jsonOut({result:'success',owner:studyOwnerKey_(user),wallet,boss:{
    day,hp,max,players:players.length,damage:me?.damage||0,lives:lives-(me?.errors||0),
    threshold,reward,paid:!!(me && me.damage>=threshold && players.some(p=>p.kill && p.settled))
  }});
}

function findExactCell_(sheet, column, key) {
  const count = sheet.getLastRow() - 1;
  return count > 0 && sheet.getRange(2, column, count, 1).createTextFinder(key)
    .useRegularExpression(false).matchCase(true).matchEntireCell(true).findNext();
}

// One versioned snapshot per verified account. Compare-and-set lets an offline
// client merge locally without writing an old snapshot over a newer device.
function studyProgress_(user, payload) {
  if (!user.sub) return jsonOut({result:'error', authRequired:true});
  const key = studyOwnerKey_(user);
  const village = payload.action === 'mistbud_progress';
  const table = village ? 'MistbudProgress' : 'StudyProgress';
  const gate = !village && payload.villageRelease === true ? mistbudGate_(user) : null;
  const preview = !village && (gate ? gate.state==='open' : payload.previewStudy === true && mistbudPreviewAllowed_(user));
  const ok = data => jsonOut({result:'success',...(gate?{gate}:{}),...(village||preview?{owner:key}:{}),...data});
  if (preview && payload.snapshot?.siteWork && payload.snapshot.siteWork.owner !== key) {
    return jsonOut({result:'error',authRequired:true});
  }
  if (village && payload.snapshot != null) {
    if (payload.owner !== key) return jsonOut({result:'error', authRequired:true});
    const s = payload.snapshot;
    if (!Number.isSafeInteger(payload.revision) || payload.revision < 0 ||
        !s || s.edition !== 11 || s.sample != null || !Number.isInteger(s.pet) || s.pet < 0 || s.pet > 3 ||
        !Number.isInteger(s.step) || s.step < 0 || s.step > 3 || !Array.isArray(s.found) ||
        !Array.isArray(s.bond) || s.bond.length !== 4 || typeof s.adventure?.stage !== 'string' ||
        !s.growth || !s.errands || !s.finale || !s.cellStudy || !s.finalStudy) {
      return jsonOut({result:'error', message:'霧芽村存檔格式不符，請保留本機進度。'});
    }
  }
  const doc = SpreadsheetApp.openById(SHEET_ID);
  const lock = payload.snapshot ? LockService.getScriptLock() : null;
  const encode = data => {
    const json = JSON.stringify(data);
    if (json.length > 220000) return null;
    const bytes = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(json, 'application/json')).getBytes());
    return bytes.length > 48000 ? null : bytes;
  };
  const tooLarge = () => jsonOut({result:'error', message:'進度資料過大'});
  const incoming = payload.snapshot;
  if (!village && !preview && incoming) delete incoming.siteWork;
  let encoded = lock && encode(incoming);
  if (lock && !encoded) return tooLarge();
  if (lock && !lock.tryLock(2500)) return jsonOut({result:'error', retryable:true});
  try {
    let sheet = doc.getSheetByName(table);
    if (!sheet && lock) {
      sheet = doc.insertSheet(table);
      sheet.appendRow(['AccountKey','Revision','Snapshot']);
    }
    const cell = sheet && findExactCell_(sheet, 1, key);
    const [revision, value] = cell ? sheet.getRange(cell.getRow(), 2, 1, 2).getValues()[0] : [0, null];
    const stored = () => value ? JSON.parse(Utilities.ungzip(Utilities.newBlob(
      Utilities.base64Decode(value), 'application/x-gzip')).getDataAsString('UTF-8')) : {};
    if (!lock || payload.revision !== revision) {
      const snapshot = stored();
      if (!village && (!preview || snapshot.siteWork?.owner !== key)) delete snapshot.siteWork;
      return ok({revision, snapshot});
    }
    // Public and older clients have no village ledger. Preserve the verified
    // account's copy inside the same revision check, even during a shutdown.
    if (!village && value && !incoming.siteWork) {
      const previous = stored().siteWork;
      if (previous && previous.owner === key) {
        encoded = encode({...incoming, siteWork:previous});
        if (!encoded) return tooLarge();
      }
    }
    sheet.getRange(cell ? cell.getRow() : sheet.getLastRow()+1, 1, 1, 3)
      .setValues([[key, revision+1, encoded]]);
    SpreadsheetApp.flush();
    return ok({revision:revision+1});
  } finally {
    if (lock) lock.releaseLock();
  }
}

function weeklyImprovement_(records, monday) {
  const previous = new Date(Date.parse(monday) - 7 * 86400000).toISOString().slice(0,10);
  const groups = new Map();
  for (const row of records) {
    const date = row[7] instanceof Date ? Utilities.formatDate(row[7], 'GMT+8', 'yyyy-MM-dd') : String(row[7] || '');
    const score = Number(row[2]), total = Number(row[3]);
    if (!row[1] || !/mc/i.test(row[6]) || date < previous || !(total > 0 && score >= 0 && score <= total)) continue;
    const key = canonicalKey_(row[1]);
    const student = groups.get(key) || {name:row[1], weeks:[[0,0],[0,0]]};
    const week = student.weeks[Number(date >= monday)];
    week[0] += score;
    week[1] += total;
    groups.set(key, student);
  }
  return Array.from(groups.values()).filter(s => s.weeks.every(w => w[1] >= 10))
    .map(({name, weeks}) => {
      const [before, after] = weeks.map(w => w[0] / w[1]);
      return {name, change: Math.round((after - before) * 1000) / 10};
    }).filter(s => s.change > 0).sort((a,b) => b.change - a.change);
}

// Public read-only question bank feed from MCQ_Pool (excludes student data and review feedback columns).
function getQuestionBankFeed_() {
  try {
    const pool = SpreadsheetApp.openById(SHEET_ID).getSheetByName('MCQ_Pool');
    const lastRow = pool ? pool.getLastRow() : 0;
    if (lastRow < 2) return jsonOut([]);
    const lastCol = pool.getLastColumn();
    if (!lastCol) return jsonOut([]);
    const headers = pool.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h || '').trim());
    const col = Object.fromEntries(headers.map((h, i) => [h, i]));
    const required = ['id', 'question', 'correctIndex', 'opt_0', 'opt_1', 'opt_2', 'opt_3'];
    if (required.some(h => col[h] === undefined)) {
      return jsonOut({ result: 'error', error: 'MCQ_Pool 缺少必要欄位' });
    }
    const readCols = ['id', 'category', 'question', 'correctIndex', 'hint', 'explanation',
      'question_img', 'explanation_img', 'type', 'model_answer'];
    for (let i = 0; i < 8; i++) readCols.push('opt_' + i, 'opt_' + i + '_img');
    const maxCol = Math.max(...readCols.map(h => col[h] !== undefined ? col[h] : -1)) + 1;
    const rows = pool.getRange(2, 1, lastRow - 1, maxCol).getValues();
    const str = (r, key) => {
      const idx = col[key];
      if (idx === undefined) return '';
      const v = r[idx];
      return v === null || v === undefined ? '' : String(v);
    };
    const out = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const id = str(r, 'id').trim();
      if (!id) continue;
      let lastOpt = 3;
      for (let j = 4; j < 8; j++) {
        if (str(r, 'opt_' + j) !== '' || str(r, 'opt_' + j + '_img') !== '') lastOpt = j;
      }
      const options = [];
      for (let j = 0; j <= lastOpt; j++) options.push(str(r, 'opt_' + j));
      const rawCi = col.correctIndex !== undefined ? r[col.correctIndex] : '';
      let correctIndex = '';
      if (typeof rawCi === 'number' && !isNaN(rawCi)) {
        correctIndex = rawCi;
      } else {
        const ciStr = rawCi === null || rawCi === undefined ? '' : String(rawCi).trim();
        correctIndex = /^\d+$/.test(ciStr) ? Number(ciStr) : ciStr;
      }
      const item = {
        id,
        category: str(r, 'category'),
        question: str(r, 'question'),
        correctIndex,
        hint: str(r, 'hint'),
        explanation: str(r, 'explanation'),
        question_img: str(r, 'question_img'),
        opt_0_img: str(r, 'opt_0_img'),
        opt_1_img: str(r, 'opt_1_img'),
        opt_2_img: str(r, 'opt_2_img'),
        opt_3_img: str(r, 'opt_3_img'),
        explanation_img: str(r, 'explanation_img'),
        type: str(r, 'type'),
        model_answer: str(r, 'model_answer'),
        options
      };
      for (let j = 4; j <= lastOpt; j++) {
        const img = str(r, 'opt_' + j + '_img');
        if (img !== '') item['opt_' + j + '_img'] = img;
      }
      out.push(item);
    }
    return jsonOut(out);
  } catch (err) {
    return jsonOut({ result: 'error', error: err.toString() });
  }
}

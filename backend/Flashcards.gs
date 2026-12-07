// Leitner System flashcard progress & spaced-repetition backend.
// Routed via MainBackend_Unified.gs after Google credential verification.

const FLASHCARD_SHEET_NAME_ = 'FlashcardProgress';
const LEITNER_BOX_DAYS_ = { 1: 1, 2: 2, 3: 4, 4: 7, 5: 14 };
const FLASHCARD_DAILY_REWARD_CAP_ = 5;
const FLASHCARD_ROUND_COINS_ = 10;
const FLASHCARD_ROUND_XP_ = 10;

function getFlashcardSheet_(doc) {
  let sheet = doc.getSheetByName(FLASHCARD_SHEET_NAME_);
  if (!sheet) {
    sheet = doc.insertSheet(FLASHCARD_SHEET_NAME_);
    sheet.appendRow([
      'UserName', 'GoogleSub', 'UpdatedAt',
      'TotalReviewed', 'MasteredCount', 'SessionCount', 'CardsJson'
    ]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function findFlashcardRow_(sheet, authUser) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  const rows = sheet.getRange(2, 1, lastRow - 1, 7).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (authUser.sub && String(rows[i][1] || '') === String(authUser.sub)) {
      return { rowIndex: i + 2, row: rows[i] };
    }
  }
  const target = canonicalKey_(authUser.name);
  if (target) {
    for (let i = 0; i < rows.length; i++) {
      if (canonicalKey_(rows[i][0]) === target && (!rows[i][1] || String(rows[i][1]) === String(authUser.sub))) {
        return { rowIndex: i + 2, row: rows[i] };
      }
    }
  }
  return null;
}

function addHkDays_(dateStr, days) {
  const parts = String(dateStr).split('-');
  const dt = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  dt.setUTCDate(dt.getUTCDate() + Number(days || 0));
  const y = dt.getUTCFullYear();
  const m = ('0' + (dt.getUTCMonth() + 1)).slice(-2);
  const d = ('0' + dt.getUTCDate()).slice(-2);
  return y + '-' + m + '-' + d;
}

function applyLeitnerRating_(prevEntry, rating, todayStr) {
  const prevBox = Array.isArray(prevEntry) ? (Number(prevEntry[0]) || 0) : 0;
  const prevReviews = Array.isArray(prevEntry) ? (Number(prevEntry[2]) || 0) : 0;
  const prevForgot = Array.isArray(prevEntry) ? (Number(prevEntry[3]) || 0) : 0;

  let nextBox = 1;
  let forgotCount = prevForgot;
  if (rating === 'forgot') {
    nextBox = 1;
    forgotCount += 1;
  } else if (rating === 'fuzzy') {
    if (prevBox <= 1) nextBox = 1;
    else if (prevBox === 5) nextBox = 4;
    else nextBox = prevBox;
  } else if (rating === 'known') {
    nextBox = Math.min(5, Math.max(1, prevBox) + 1);
  }

  const days = LEITNER_BOX_DAYS_[nextBox] || 1;
  return [nextBox, addHkDays_(todayStr, days), prevReviews + 1, forgotCount, todayStr];
}

function countMasteredCards_(cardsMap) {
  let count = 0;
  const keys = Object.keys(cardsMap);
  for (let i = 0; i < keys.length; i++) {
    const entry = cardsMap[keys[i]];
    if (Array.isArray(entry) && Number(entry[0]) >= 4) count++;
  }
  return count;
}

function handleFlashcardGet_(doc, payload) {
  const user = payload.authUser;
  if (!user || !user.sub) {
    return jsonOut({ result: 'error', authRequired: true, message: '請使用學校 Google 帳戶登入以同步閃卡進度。' });
  }
  const sheet = getFlashcardSheet_(doc);
  const found = findFlashcardRow_(sheet, user);
  if (!found) {
    return jsonOut({
      result: 'success',
      cards: {},
      stats: { totalReviewed: 0, masteredCount: 0, sessionCount: 0, updatedAt: 0 }
    });
  }
  let cards = {};
  try {
    const parsed = JSON.parse(String(found.row[6] || '{}'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) cards = parsed;
  } catch (err) {}
  return jsonOut({
    result: 'success',
    cards: cards,
    stats: {
      totalReviewed: Number(found.row[3]) || 0,
      masteredCount: countMasteredCards_(cards),
      sessionCount: Number(found.row[5]) || 0,
      updatedAt: found.row[2] ? new Date(found.row[2]).getTime() : 0
    }
  });
}

function handleFlashcardSync_(doc, userSheet, payload) {
  const user = payload.authUser;
  if (!user || !user.sub) {
    return jsonOut({ result: 'error', authRequired: true, message: '請使用學校 Google 帳戶登入以同步閃卡進度。' });
  }

  const rawReviews = Array.isArray(payload.reviews) ? payload.reviews : [];
  if (rawReviews.length > 50) {
    return jsonOut({ result: 'error', message: '單次同步閃卡數量超出上限。' });
  }

  const sheet = getFlashcardSheet_(doc);
  const found = findFlashcardRow_(sheet, user);
  let cards = {};
  let totalReviewed = 0;
  let sessionCount = 0;

  if (found) {
    try {
      const parsed = JSON.parse(String(found.row[6] || '{}'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) cards = parsed;
    } catch (err) {}
    totalReviewed = Number(found.row[3]) || 0;
    sessionCount = Number(found.row[5]) || 0;
  }

  const todayStr = Utilities.formatDate(new Date(), 'Asia/Hong_Kong', 'yyyy-MM-dd');
  let validApplied = 0;
  for (let i = 0; i < rawReviews.length; i++) {
    const item = rawReviews[i];
    if (!item || typeof item !== 'object') continue;
    const cardId = String(item.cardId || '').trim();
    const rating = String(item.rating || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,40}$/.test(cardId)) continue;
    if (rating !== 'forgot' && rating !== 'fuzzy' && rating !== 'known') continue;
    cards[cardId] = applyLeitnerRating_(cards[cardId], rating, todayStr);
    validApplied++;
  }

  totalReviewed += validApplied;
  const completeRound = payload.completeRound === true && validApplied >= 1;
  if (completeRound) sessionCount += 1;

  const masteredCount = countMasteredCards_(cards);
  const now = new Date();
  const cardsJson = JSON.stringify(cards);

  if (found) {
    sheet.getRange(found.rowIndex, 1, 1, 7).setValues([[
      user.name, String(user.sub), now, totalReviewed, masteredCount, sessionCount, cardsJson
    ]]);
  } else {
    sheet.appendRow([
      user.name, String(user.sub), now, totalReviewed, masteredCount, sessionCount, cardsJson
    ]);
  }

  let reward = { xp: 0, coins: 0, capped: false, dailyRounds: 0 };
  if (completeRound && validApplied >= 10 && userSheet) {
    const userKey = Utilities.base64EncodeWebSafe(
      Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, user.sub)
    ).replace(/=+$/g, '').slice(0, 32);
    const props = PropertiesService.getScriptProperties();
    const rewardKey = 'FC_REWARD_' + userKey;
    let state = {};
    try { state = JSON.parse(props.getProperty(rewardKey) || '{}'); } catch (err) {}
    const dailyRounds = state.day === todayStr ? (Number(state.count) || 0) : 0;

    if (dailyRounds < FLASHCARD_DAILY_REWARD_CAP_) {
      updateUserStats(userSheet, user.name, FLASHCARD_ROUND_XP_, todayStr, FLASHCARD_ROUND_COINS_, false, 0);
      props.setProperty(rewardKey, JSON.stringify({ day: todayStr, count: dailyRounds + 1 }));
      reward = {
        xp: FLASHCARD_ROUND_XP_,
        coins: FLASHCARD_ROUND_COINS_,
        capped: false,
        dailyRounds: dailyRounds + 1
      };
    } else {
      reward = { xp: 0, coins: 0, capped: true, dailyRounds: dailyRounds };
    }
  }

  return jsonOut({
    result: 'success',
    cards: cards,
    stats: {
      totalReviewed: totalReviewed,
      masteredCount: masteredCount,
      sessionCount: sessionCount,
      updatedAt: now.getTime()
    },
    reward: reward
  });
}

// Route under the existing doPost script lock, after Google credential verification.
const PET_ROOM_COLUMN_ = 10;
const PET_ROOM_HEADER_ = 'PetRoomV1';
const PET_FOOD_COST_ = 40;
const PET_RENAME_CARD_COST_ = 3000;
const PET_ADOPTION_COST_ = 1500;
const PET_BOND_100_REWARD_ = 200;
const PET_CATALOG_IDS_ = [
  'mochi', 'mikan', 'goma', 'sakura', 'sora', 'daifuku', 'azuki', 'yuki',
  'anzu', 'sumire', 'kinako', 'ramune', 'dog-chacha', 'dog-mallow', 'dog-cookie', 'dog-peach',
  'hamster-honey', 'rabbit-berry', 'fox-chestnut', 'dog-tofu',
  'otter-mochacream', 'snake-amber', 'raccoon-pepper', 'penguin-snow',
  'polarbear-snowcream', 'platypus-pudding', 'kangaroo-malt', 'koala-yukari',
  'squirrel-hazelnut', 'sloth-matcha', 'capybara-onsen'
];
const PET_CARE_ACTIONS_ = ['pet', 'brush', 'toy', 'call', 'playdate'];

function pickPetQuestion_(pool, previousId) {
  if (typeof CacheService !== 'undefined' && typeof BOSS_INDEX_KEY_ !== 'undefined') {
    try {
      const cache = CacheService.getScriptCache();
      const index = JSON.parse(cache.get(BOSS_INDEX_KEY_) || 'null');
      if (index?.ids?.length) {
        const entries = index.ids.filter(([id]) => id !== previousId);
        const pick = (entries.length ? entries : index.ids)[Math.floor(Math.random() * (entries.length || index.ids.length))];
        const chunk = pick && JSON.parse(cache.get(index.prefix + pick[1]) || '[]');
        const q = Array.isArray(chunk) && chunk.find(item => item.id === pick[0]);
        if (q && q.options?.length <= 4 && q.options.every((o, i) => o.index === i) &&
            Number.isInteger(q.correct) && q.correct >= 0 && q.correct < q.options.length) {
          return {
            id: q.id,
            prompt: q.text || '',
            image: /^https:\/\/[^\s]+$/i.test(q.image || '') ? q.image : '',
            options: q.options.map(o => ({
              text: o.text || '',
              image: /^https:\/\/[^\s]+$/i.test(o.image || '') ? o.image : ''
            })),
            correctIndex: q.correct
          };
        }
      }
    } catch (_) { /* Fallback to MCQ_Pool sheet scan when cache is cold or incompatible. */ }
  }
  if (!pool || pool.getLastRow() < 2) return null;
  const headers = pool.getRange(1, 1, 1, pool.getLastColumn()).getValues()[0];
  const required = ['id', 'question', 'correctIndex', 'opt_0', 'opt_1', 'opt_2', 'opt_3'];
  if (required.some(header => !headers.includes(header))) return null;
  const columns = Object.fromEntries(headers.map((header, i) => [header, i]));
  const clean = value => String(value ?? '').trim();
  const image = value => /^https:\/\/[^\s]+$/i.test(clean(value)) ? clean(value) : '';
  const rows = pool.getRange(2, 1, pool.getLastRow() - 1, headers.length).getValues();
  const candidates = [];
  rows.forEach(row => {
    const id = clean(row[columns.id]);
    const raw = clean(row[columns.correctIndex]);
    const correctIndex = /^[0-3]$/.test(raw) ? Number(raw) : /^[A-D]$/i.test(raw) ? raw.toUpperCase().charCodeAt(0) - 65 : -1;
    if (!id || correctIndex < 0) return;
    const options = [0, 1, 2, 3].map(i => ({
      text: clean(row[columns['opt_' + i]]), image: image(row[columns['opt_' + i + '_img']])
    }));
    const prompt = clean(row[columns.question]);
    const questionImage = image(row[columns.question_img]);
    if ((!prompt && !questionImage) || options.some(option => !option.text && !option.image)) return;
    candidates.push({ id, prompt, image: questionImage, options, correctIndex });
  });
  const available = candidates.filter(question => question.id !== previousId);
  const choices = available.length ? available : candidates;
  return choices.length ? choices[Math.floor(Math.random() * choices.length)] : null;
}

function petRoomLimit_(totalQuestions) {
  // Match CONFIG.LEVEL and getLevelInfo in the browser.
  let level = 1;
  let nextBoundary = 40;
  while (level < PET_CATALOG_IDS_.length && totalQuestions >= nextBoundary) {
    level++;
    nextBoundary += 40 + (level - 1) * 20;
  }
  return level;
}

function verifyArenaReward_(token, subject) {
  const secret = PropertiesService.getScriptProperties().getProperty('PET_ARENA_SECRET');
  if (!secret || typeof token !== 'string' || token.length > 1024) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts.every(part => /^[a-zA-Z0-9_-]+$/.test(part))) return null;
  const [body, signature] = parts;
  const expected = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature('arena-reward:' + body, secret)
  ).replace(/=+$/, '');
  if (expected.length !== signature.length) return null;
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  if (difference) return null;
  try {
    const padded = body + '='.repeat((4 - body.length % 4) % 4);
    const reward = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(padded)).getDataAsString());
    if (reward.sub !== subject || !/^[a-f0-9]{32}$/.test(reward.match) || !PET_CATALOG_IDS_.includes(reward.pet) ||
        !Number.isSafeInteger(reward.expires) || reward.expires <= Date.now()) return null;
    return reward;
  } catch (_) {
    return null;
  }
}

function verifyArenaSettlement_(token, subject) {
  const secret = PropertiesService.getScriptProperties().getProperty('PET_ARENA_SECRET');
  if (!secret || typeof token !== 'string' || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts.every(part => /^[a-zA-Z0-9_-]+$/.test(part))) return null;
  const [body, signature] = parts;
  const expected = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature('arena-settle:' + body, secret)
  ).replace(/=+$/, '');
  if (expected.length !== signature.length) return null;
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  if (difference) return null;
  try {
    const padded = body + '='.repeat((4 - body.length % 4) % 4);
    const settlement = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(padded)).getDataAsString());
    if (!settlement || !/^[a-f0-9]{32}$/.test(settlement.match) ||
        !Number.isSafeInteger(settlement.wager) || settlement.wager < 0 || settlement.wager > 10000 ||
        !Number.isSafeInteger(settlement.expires) || settlement.expires <= Date.now() ||
        !Array.isArray(settlement.participants) || settlement.participants.length < 2 || settlement.participants.length > 6) {
      return null;
    }
    const validParticipants = settlement.participants.every(p =>
      p && typeof p.sub === 'string' && p.sub.length > 0 &&
      Number.isSafeInteger(p.delta) && Math.abs(p.delta) <= settlement.wager
    );
    if (!validParticipants || !settlement.participants.some(p => p.sub === subject)) return null;
    return settlement;
  } catch (_) {
    return null;
  }
}

function issueArenaTicket_(user, state, rawCoins) {
  const properties = PropertiesService.getScriptProperties();
  const secret = properties.getProperty('PET_ARENA_SECRET');
  const arenaUrl = properties.getProperty('PET_ARENA_URL');
  if (!secret || !arenaUrl) return null;
  const coins = Math.max(0, Math.floor(Number(rawCoins) || 0));
  const pets = (state.owned || []).filter(id => PET_CATALOG_IDS_.includes(id)).map(id => ({
    id, name: state.petNames?.[id] || ''
  }));
  const encode = bytes => Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
  const body = encode(Utilities.newBlob(JSON.stringify({
    sub: user.sub, name: user.name, coins, pets, expires: Date.now() + 15 * 60 * 1000
  })).getBytes());
  const signature = encode(Utilities.computeHmacSha256Signature(body, secret));
  const peaks=Object.fromEntries(pets.map(({id})=>{
    const i=state.owned.indexOf(id);
    return [id,Math.max(state.peakBonds?.[i] || 0,state.bonds?.[i] || 0,i<state.owned.length-1?100:0)];
  }));
  return { arenaUrl, pets, peaks, coins, playerName: user.name, ticket: body + '.' + signature };
}

function writePetWalletRow_(sheet, rowIdx0, nextCoins, nextState) {
  const range = sheet.getRange(rowIdx0 + 1, 5, 1, PET_ROOM_COLUMN_ - 4);
  const values = range.getValues()[0];
  const formulas = range.getFormulas()[0];
  for (let i = 1; i < values.length - 1; i++) if (formulas[i]) values[i] = formulas[i];
  values[0] = nextCoins;
  values[values.length - 1] = JSON.stringify(nextState);
  range.setValues([values]);
}

// Only successful game / review handlers can pass a learning reward.
function grantLearningReward_(sheet, user, kind) {
  try {
    handlePetRoom_(sheet, {authUser:user, command:'get'}, [], kind);
  } catch (err) { console.warn('Pet reward failed', err.message); }
}

function applyLearningReward_(state, dayNumber, kind) {
  if (kind === 'daily' && state.planDay !== dayNumber) {
    state.planStreak = state.planDay === dayNumber - 1 ? (state.planStreak || 0) + 1 : 1;
    state.planDay = dayNumber;
    state.food++;
    if (state.planStreak >= 7) state.studyTrophy = true;
    return true;
  }
  if (kind === 'review') {
    if (state.reviewDay !== dayNumber) {
      state.reviewDay = dayNumber;
      state.reviewPoints = 0;
    }
    const i = state.selected;
    const points = Math.min(2, 10 - state.reviewPoints, 100 - state.bonds[i]);
    if (points > 0) {
      state.bonds[i] += points;
      state.reviewPoints += points;
      return true;
    }
  }
  return false;
}

function handlePetRoom_(sheet, payload, pool, learningKind, campaignClaim) {
  const user = payload.authUser;
  if (!user || !user.sub) {
    return jsonOut({ result: 'error', message: '請登入學校 Google 帳戶以同步寵物。' });
  }
  const reward = payload.command === 'arena_reward' ? verifyArenaReward_(payload.reward, user.sub) : null;
  if (payload.command === 'arena_reward' && !reward) {
    return jsonOut({ result: 'error', message: '未能驗證對戰獎勵。' });
  }
  const settlement = payload.command === 'arena_settle' ? verifyArenaSettlement_(payload.settlement, user.sub) : null;
  if (payload.command === 'arena_settle' && !settlement) {
    return jsonOut({ result: 'error', message: '未能驗證對戰結算資料。' });
  }
  const headerCell = sheet.getRange(1, PET_ROOM_COLUMN_);
  const header = headerCell.getValue();
  if (header !== PET_ROOM_HEADER_) {
    if (header || !sheet.getRange(1, PET_ROOM_COLUMN_, Math.max(1, sheet.getLastRow()), 1).isBlank()) {
      return jsonOut({ result: 'error', message: '寵物欄位與現有資料重疊。' });
    }
    headerCell.setValue(PET_ROOM_HEADER_);
  }

  const rows = sheet.getRange(1, 1, sheet.getLastRow(), PET_ROOM_COLUMN_).getValues();
  const cells = rows.map((row, i) => {
    if (!i || !row[PET_ROOM_COLUMN_ - 1]) return null;
    return JSON.parse(row[PET_ROOM_COLUMN_ - 1]);
  });
  const ownedRow = cells.findIndex(state => state && state.subject === user.sub);
  const exactRows = rows.map((row, i) => i > 0 && row[0] === user.name ? i : -1).filter(i => i >= 0);
  if (exactRows.length > 1) return jsonOut({ result: 'error', message: '有重複的金幣帳戶，請聯絡管理員。' });
  let index = exactRows.length ? exactRows[0] : -1;
  if (index < 0) {
    const key = canonicalKey_(user.name);
    const matches = rows.map((row, i) => i > 0 && canonicalKey_(row[0]) === key ? i : -1).filter(i => i >= 0);
    if (matches.length > 1) {
      return jsonOut({ result: 'error', message: '有重複的帳戶資料，請聯絡管理員。' });
    }
    index = matches[0] ?? -1;
    if (index < 0 && ownedRow < 0 && (!payload.command || ['get', 'arena_ticket', 'arena_settle'].includes(payload.command))) {
      index = rows.length;
      const newRow = [user.name, 0, '', 0, 0, 0, 0, 0, 0, ''];
      sheet.appendRow(newRow);
      rows.push(newRow);
    }
    if (index < 0) return jsonOut({ result: 'error', message: '找不到你的金幣帳戶。' });
  }
  if ((ownedRow >= 0 && ownedRow !== index) || (cells[index] && cells[index].subject !== user.sub)) {
    return jsonOut({ result: 'error', message: '無法確認這筆寵物資料的帳戶。' });
  }

  const date = Utilities.formatDate(new Date(), 'Asia/Hong_Kong', 'yyyy-MM-dd');
  const dayNumber = Math.floor(Date.parse(date + 'T00:00:00Z') / 86400000);
  const state = cells[index] || {
    subject: user.sub, version: 0, loginDay: dayNumber, food: 0, selected: 0,
    day: 1, bonds: [0], owned: ['mochi'], fed: false, fedPets: [], interactions: [],
    surprise: null, surpriseUsed: false, roomOwned:roomStarter.slice()
  };
  if (!Array.isArray(state.fedPets)) {
    state.fedPets = state.fed && state.owned[state.selected] ? [state.owned[state.selected]] : [];
  }
  if (payload.command === 'arena_ticket') {
    const ticketInfo = issueArenaTicket_(user, state, rows[index][4]);
    if (!ticketInfo) {
      return jsonOut({ result: 'error', message: '問答對戰伺服器尚未設定。' });
    }
    if (!cells[index]) {
      state.version = 1;
      sheet.getRange(index + 1, PET_ROOM_COLUMN_).setValue(JSON.stringify(state));
      SpreadsheetApp.flush();
    }
    return jsonOut({ result: 'success', ...ticketInfo });
  }
  if (payload.command === 'arena_settle') {
    let anyChanged = false;
    if (!cells[index]) {
      cells[index] = state;
      anyChanged = true;
    }
    for (let p = 0; p < settlement.participants.length; p++) {
      const part = settlement.participants[p];
      let pIdx = cells.findIndex(st => st && st.subject === part.sub);
      if (pIdx < 0 && part.name) {
        const exact = rows.map((row, i) => i > 0 && row[0] === part.name ? i : -1).filter(i => i >= 0);
        if (exact.length === 1) pIdx = exact[0];
        else {
          const pKey = canonicalKey_(part.name);
          const canon = pKey ? rows.map((row, i) => i > 0 && canonicalKey_(row[0]) === pKey ? i : -1).filter(i => i >= 0) : [];
          if (canon.length === 1) pIdx = canon[0];
        }
      }
      if (pIdx < 1) continue;
      if (cells[pIdx] && cells[pIdx].subject && cells[pIdx].subject !== part.sub) continue;
      const pState = cells[pIdx] || {
        subject: part.sub, version: 0, loginDay: dayNumber, food: 0, selected: 0,
        day: 1, bonds: [0], owned: ['mochi'], fed: false, fedPets: [], interactions: [],
        surprise: null, surpriseUsed: false, roomOwned:roomStarter.slice()
      };
      const receipts = (pState.arenaSettlements || []).filter(r => r && r.expires > Date.now());
      if (receipts.some(r => r.match === settlement.match)) continue;
      const curCoins = Math.max(0, Math.floor(Number(rows[pIdx][4]) || 0));
      const nextCoins = Math.max(0, curCoins + Number(part.delta || 0));
      const appliedDelta = nextCoins - curCoins;
      receipts.push({
        match: settlement.match,
        expires: settlement.expires,
        delta: appliedDelta,
        wager: settlement.wager
      });
      pState.arenaSettlements = receipts;
      pState.version = (Number(pState.version) || 0) + 1;
      writePetWalletRow_(sheet, pIdx, nextCoins, pState);
      rows[pIdx][4] = nextCoins;
      cells[pIdx] = pState;
      anyChanged = true;
    }
    if (anyChanged) SpreadsheetApp.flush();
    const myState = cells[index] || state;
    const myReceipt = (myState.arenaSettlements || []).find(r => r && r.match === settlement.match);
    const myCoins = Math.max(0, Math.floor(Number(rows[index][4]) || 0));
    const ticketInfo = issueArenaTicket_(user, myState, myCoins);
    return jsonOut({
      result: 'success',
      coins: myCoins,
      delta: myReceipt ? myReceipt.delta : 0,
      wager: settlement.wager,
      settledMatch: settlement.match,
      ticket: ticketInfo ? ticketInfo.ticket : null
    });
  }
  let dirty = !cells[index];
  const hadPeaks = Array.isArray(state.peakBonds);
  const previousPeaks = state.peakBonds ?? state.bonds.map((bond, i) =>
    i < state.bonds.length - 1 ? 100 : bond);
  const hadBond100List = Array.isArray(state.bond100Rewarded);
  const bond100Rewarded = hadBond100List
    ? state.bond100Rewarded.slice()
    : state.owned.filter((id, i) => (previousPeaks[i] ?? 0) >= 100);
  if (user.isTeacher) {
    const missing = PET_CATALOG_IDS_.filter(id => !state.owned.includes(id));
    if (missing.length) {
      state.owned.push(...missing);
      state.bonds.push(...missing.map(() => 0));
      previousPeaks.push(...missing.map(() => 0));
      dirty = true;
    }
  }
  const petLimit = user.isTeacher ? PET_CATALOG_IDS_.length : petRoomLimit_(Number.parseInt(rows[index][1], 10) || 0);
  let coins = Number(rows[index][4]) || 0;
  const originalCoins = coins;
  let message = '';
  const days = Math.max(0, dayNumber - state.loginDay);
  if (days > 0) {
    const missed = days - 1;
    state.day += days;
    state.loginDay = dayNumber;
    state.fed = false;
    state.fedPets = [];
    state.interactions = [];
    state.surprise = null;
    state.challenge = null;
    state.surpriseUsed = false;
    if (missed) {
      const shields = Math.max(0, Number(rows[index][5]) || 0);
      if (shields >= missed) {
        message = `🛡️ 防斷火盾牌已保護寵物免於缺席扣親密度（錯過 ${missed} 日）。`;
      } else {
        const penalty = Math.min(20, 10 * missed);
        state.bonds = state.bonds.map(bond => Math.max(0, bond - penalty));
        message = `錯過 ${missed} 個香港日曆日，每隻寵物親密度扣減 ${penalty}（最低為 0，單次最多扣 20）。`;
      }
    }
    dirty = true;
  }

  const command = payload.command || 'get';
  if (!state.roomOwned && (command==='get' || command==='decorate')) {
    state.roomOwned=[...roomEntitlements(null,false,false)];
    dirty=true;
  }
  if (learningKind && applyLearningReward_(state, dayNumber, learningKind)) {
    if (learningKind === 'daily') {
      coins += 60;
      state.planSubmissionId = payload.submissionId || '';
    }
    dirty = true;
  }
  if (!learningKind && state.surprise && !state.challenge && command === 'get') {
    state.challenge = pickPetQuestion_(pool, state.lastQuestionId);
    if (!state.challenge) state.surprise = null;
    dirty = true;
  }
  let applied = false;
  let rewardPoints;
  let campaignReward;
  if (campaignClaim) {
    campaignReward=campaignPayout_(state,campaignClaim,user);
    if (!campaignReward.duplicate) {
      coins+=campaignReward.coins;
      state.food+=campaignReward.food;
      dirty=true;
    }
    applied=true;
  } else if (reward) {
    const at = state.owned.indexOf(reward.pet);
    if (at < 0) return jsonOut({ result: 'error', message: '找不到出戰寵物。' });
    const receipts = (state.arenaRewards || []).filter(receipt => receipt.expires > Date.now());
    const previous = receipts.find(receipt => receipt.match === reward.match);
    if (previous) {
      rewardPoints = previous.points;
    } else {
      const battleEarned = state.arenaBondEarned ?? {};
      const earned = battleEarned[reward.pet] ?? 0;
      rewardPoints = Math.max(0, Math.min(2, 100 - state.bonds[at], 10 - earned));
      battleEarned[reward.pet] = earned + rewardPoints;
      state.arenaBondEarned = battleEarned;
      state.bonds[at] += rewardPoints;
      receipts.push({ match: reward.match, expires: reward.expires, points: rewardPoints });
      state.arenaRewards = receipts;
      dirty = true;
    }
    applied = true;
  } else if (command === 'decorate') {
    const flower=payload.itemId==='plant-flower' && roomFlowerUnlocked_(sheet,user);
    const result=roomTransaction_(state,user,payload,coins,roomCalendar(Date.now()),flower);
    coins=result.coins;
    applied=result.applied;
    message=result.message;
    dirty=dirty || applied;
  } else if (command !== 'get') {
    if (dirty || payload.version !== state.version) {
      message = message || '寵物資料已在其他裝置更新，請再試一次。';
    } else {
      applied = true;
      const at = state.selected;
      const bond = state.bonds[at];
      if (command === 'buyrename') {
        if (coins < PET_RENAME_CARD_COST_) {
          applied = false;
          message = '購買改名卡需要 3000 金幣。';
        } else {
          coins -= PET_RENAME_CARD_COST_;
          state.renameCards = (state.renameCards ?? 0) + 1;
          message = '已購買一張改名卡。';
          dirty = true;
        }
      } else if (command === 'rename') {
        const name = typeof payload.newName === 'string' ? payload.newName.trim() : '';
        if (!state.owned.includes(payload.petId) || !(state.renameCards > 0) ||
            !name || name.length > 32 || /[\x00-\x1f\x7f]/.test(name) ||
            state.petNames?.[payload.petId] === name) {
          applied = false;
          message = '請選擇已領養的寵物，使用一張改名卡並輸入 1 至 32 字元的新名字。';
        } else {
          state.petNames = { ...state.petNames, [payload.petId]: name };
          state.renameCards--;
          message = '已為寵物改名。';
          dirty = true;
        }
      } else if (command === 'buy' && coins >= PET_FOOD_COST_) {
        coins -= PET_FOOD_COST_;
        state.food++;
        message = '已購買一份食物。';
        dirty = true;
      } else if (command === 'feed' && state.food > 0 && bond < 100) {
        const activePetId = state.owned[at];
        if (!activePetId || state.fedPets.includes(activePetId)) {
          applied = false;
          message = '這隻寵物今天已經餵食過了，換其他寵物或明天再來吧！';
        } else {
          const points = Math.min(20, 100 - bond);
          state.bonds[at] += points;
          state.food--;
          state.fedPets.push(activePetId);
          state.fed = state.owned.every(id => state.fedPets.includes(id));
          message = `餵食成功！親密度 +${points}。`;
          dirty = true;
        }
      } else if (command === 'select' && state.owned.includes(payload.petId)) {
        state.selected = state.owned.indexOf(payload.petId);
        dirty = state.selected !== at;
      } else if (command === 'adopt' && state.owned.length >= petLimit) {
        applied = false;
        message = `已達領養上限。升至 Lv.${state.owned.length + 1} 可再領養一隻。`;
      } else if (command === 'adopt' && PET_CATALOG_IDS_.includes(payload.petId) &&
          !state.owned.includes(payload.petId) && state.bonds[state.bonds.length - 1] === 100 &&
          coins >= PET_ADOPTION_COST_) {
        coins -= PET_ADOPTION_COST_;
        state.selected = state.owned.length;
        state.owned.push(payload.petId);
        state.bonds.push(0);
        dirty = true;
      } else if (PET_CARE_ACTIONS_.includes(command) && (command !== 'playdate' || state.owned.length > 1)) {
        if (!state.interactions.includes(command)) {
          state.interactions.push(command);
          dirty = true;
        }
        const participants = command === 'playdate' ? [at, (at + 1) % state.owned.length] : [at];
        const eligible = participants.filter(i => state.bonds[i] < 100);
        if (!state.surpriseUsed && !state.surprise && eligible.length &&
            (command === 'playdate' || state.interactions.length >= 2)) {
          const question = pickPetQuestion_(pool, state.lastQuestionId);
          if (question) {
            state.surprise = eligible;
            state.challenge = question;
            message = '發現隱藏任務！';
            dirty = true;
          }
        }
      } else if (command === 'answer' && state.surprise && state.challenge && payload.questionId === state.challenge.id && Number.isInteger(payload.answer)) {
        if (payload.answer !== state.challenge.correctIndex) {
          message = '再想一想，可以重試。';
        } else {
          state.surprise.forEach(i => { state.bonds[i] = Math.min(100, state.bonds[i] + 10); });
          state.lastQuestionId = state.challenge.id;
          state.challenge = null;
          state.surprise = null;
          state.surpriseUsed = true;
          message = '答對了！參與的寵物獲得最多 10 親密度。';
          dirty = true;
        }
      } else {
        applied = false;
        message = '目前無法完成這項操作，請檢查金幣、食物和親密度。';
      }
    }
  }

  const newlyMaxed = [];
  state.owned.forEach((petId, i) => {
    if ((state.bonds[i] ?? 0) >= 100 && !bond100Rewarded.includes(petId)) {
      bond100Rewarded.push(petId);
      coins += PET_BOND_100_REWARD_;
      newlyMaxed.push(state.petNames?.[petId] || petId);
      dirty = true;
    }
  });
  state.bond100Rewarded = bond100Rewarded;
  if (newlyMaxed.length) {
    const bonusMsg = `🎉 恭喜達成 100 親密度！獲得 ${newlyMaxed.length * PET_BOND_100_REWARD_} 金幣獎勵！`;
    message = message ? `${message} ${bonusMsg}` : bonusMsg;
  }

  state.peakBonds = state.bonds.map((bond, i) => Math.max(bond, previousPeaks[i] ?? 0));
  if (dirty || !hadPeaks || !hadBond100List) {
    const nowMs = Date.now();
    if (Array.isArray(state.arenaRewards)) state.arenaRewards = state.arenaRewards.filter(r => r && r.expires > nowMs);
    if (Array.isArray(state.arenaSettlements)) state.arenaSettlements = state.arenaSettlements.filter(r => r && r.expires > nowMs);
    if (Array.isArray(state.campaignReceipts)) state.campaignReceipts = state.campaignReceipts.filter(r => r && r.expires > nowMs);
    state.version++;
    if (coins !== originalCoins) {
      // Commit the debit and pet state together in one range write, preserving F:I.
      const range = sheet.getRange(index + 1, 5, 1, PET_ROOM_COLUMN_ - 4);
      const values = range.getValues()[0];
      const formulas = range.getFormulas()[0];
      for (let i = 1; i < values.length - 1; i++) if (formulas[i]) values[i] = formulas[i];
      values[0] = coins;
      values[values.length - 1] = JSON.stringify(state);
      range.setValues([values]);
    } else {
      sheet.getRange(index + 1, PET_ROOM_COLUMN_).setValue(JSON.stringify(state));
    }
    SpreadsheetApp.flush();
  }

  const { subject, loginDay, campaignPaidDay, campaignReplays, campaignConsolation, campaignReceipts, arenaRewards, arenaSettlements, arenaBondEarned, bossPaidDay, planSubmissionId, reportRewardIds, bond100Rewarded: _b100, challenge, lastQuestionId, ...room } = state;
  const question = challenge ? { id: challenge.id, prompt: challenge.prompt, image: challenge.image, options: challenge.options } : null;
  const dailyReward = learningKind === 'daily'
    ? payload.submissionId && planSubmissionId === payload.submissionId ? 'paid' : 'already-paid'
    : undefined;
  return jsonOut({ result: 'success', dailyReward, room: { ...room, roomTeacher:!!user.isTeacher, catalogIds: PET_CATALOG_IDS_, renameCards: state.renameCards ?? 0, petLimit, coins, question }, message, applied, rewardPoints, campaignReward });
}

// Only consult the saved learning record for the original achievement plant.
// No client-supplied ownership, balance or discount is used in a debit.
function roomFlowerUnlocked_(sheet,user) {
  const progress=sheet.getParent().getSheetByName('StudyProgress');
  const cell=progress && findExactCell_(progress,1,studyOwnerKey_(user));
  if (!cell) return false;
  const encoded=progress.getRange(cell.getRow(),3).getValue();
  const snapshot=JSON.parse(Utilities.ungzip(Utilities.newBlob(
    Utilities.base64Decode(encoded),'application/x-gzip')).getDataAsString('UTF-8'));
  return snapshot.decorations?.length>=2 || snapshot.room?.plant?.value===2;
}

// Called inside the same script lock and wallet write as food and adoption.
function roomTransaction_(state,user,payload,coins,calendar,flower) {
  const {slot,itemId,buy}=payload;
  const item=roomCatalog.find(x=>x.id===itemId);
  const reject=message=>({applied:false,coins,message});
  if (!Object.prototype.hasOwnProperty.call(roomSlots,slot) ||
      (itemId!==null && !roomFits(item,slot)) || (buy && !item)) return reject('佈置資料無效。');
  const owned=roomEntitlements(state.roomOwned,user.isTeacher,flower);
  const duplicate=buy && owned.has(itemId);
  if (!duplicate && payload.version!==state.version) return reject('房間已更新，請重新確認。');
  let price=0;
  if (item && !owned.has(itemId)) {
    if (buy!==true || !roomAvailable(itemId,calendar)) return reject('暫時未能使用呢件裝飾。');
    price=roomPrice(item,calendar);
    if (payload.quote!==price) return reject('價格已更新，請重新確認。');
    if (coins<price) return reject('仲差 '+(price-coins)+' 金幣。');
    state.roomOwned=[...(state.roomOwned||[]),itemId];
  }
  if (duplicate && payload.version!==state.version) return reject('已擁有，無重複扣款。');
  if (flower && !state.roomOwned.includes('plant-flower')) state.roomOwned.push('plant-flower');
  if (['left','right','small','hanging','wallpaper'].includes(slot)) {
    state.roomLayout={left:null,right:null,small:'pet-bed',hanging:payload.followSeason===true && owned.has(calendar.season)?calendar.season:null,
      wallpaper:null,...state.roomLayout,[slot]:itemId};
  }
  return {applied:true,coins:coins-price,message:duplicate?'已擁有，無重複扣款。':price?'已購買並擺好。':'佈置已儲存。'};
}

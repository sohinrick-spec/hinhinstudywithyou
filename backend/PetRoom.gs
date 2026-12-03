// Route under the existing doPost script lock, after Google credential verification.
const PET_ROOM_COLUMN_ = 10;
const PET_ROOM_HEADER_ = 'PetRoomV1';
const PET_FOOD_COST_ = 40;
const PET_ADOPTION_COST_ = 1500;
const PET_CATALOG_IDS_ = [
  'mochi', 'mikan', 'goma', 'sakura', 'sora', 'daifuku', 'azuki', 'yuki',
  'anzu', 'sumire', 'kinako', 'ramune', 'dog-chacha', 'dog-mallow', 'dog-cookie', 'dog-peach'
];
const PET_CHALLENGE_ANSWERS_ = [1, 0, 2];
const PET_CARE_ACTIONS_ = ['pet', 'brush', 'toy', 'call', 'playdate'];

function handlePetRoom_(sheet, payload) {
  const user = payload.authUser;
  if (!user || !user.sub) {
    return jsonOut({ result: 'error', message: '請登入學校 Google 帳戶以同步寵物。' });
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
    if (index < 0 && ownedRow < 0 && (!payload.command || payload.command === 'get')) {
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
    day: 1, bonds: [0], owned: ['mochi'], fed: false, interactions: [],
    surprise: null, surpriseUsed: false
  };
  let dirty = !cells[index];
  let coins = Number(rows[index][4]) || 0;
  const originalCoins = coins;
  let message = '';
  const days = Math.max(0, dayNumber - state.loginDay);
  if (days > 0) {
    const missed = days - 1;
    state.day += days;
    state.loginDay = dayNumber;
    state.fed = false;
    state.interactions = [];
    state.surprise = null;
    state.surpriseUsed = false;
    if (missed) {
      state.bonds = state.bonds.map(bond => Math.max(0, bond - 10 * missed));
      message = `錯過 ${missed} 個香港日曆日，每隻寵物親密度扣減 ${10 * missed}（最低為 0）。`;
    }
    dirty = true;
  }

  const command = payload.command || 'get';
  let applied = false;
  if (command !== 'get') {
    if (dirty || payload.version !== state.version) {
      message = message || '寵物資料已在其他裝置更新，請再試一次。';
    } else {
      applied = true;
      const at = state.selected;
      const bond = state.bonds[at];
      if (command === 'buy' && coins >= PET_FOOD_COST_) {
        coins -= PET_FOOD_COST_;
        state.food++;
        message = '已購買一份食物。';
        dirty = true;
      } else if (command === 'feed' && !state.fed && state.food > 0 && bond < 100) {
        const points = Math.min(20, 100 - bond);
        state.bonds[at] += points;
        state.food--;
        state.fed = true;
        message = `餵食成功！親密度 +${points}。`;
        dirty = true;
      } else if (command === 'select' && state.owned.includes(payload.petId)) {
        state.selected = state.owned.indexOf(payload.petId);
        dirty = state.selected !== at;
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
          state.surprise = eligible;
          message = '發現隱藏任務！';
          dirty = true;
        }
      } else if (command === 'answer' && state.surprise && Number.isInteger(payload.answer)) {
        if (payload.answer !== PET_CHALLENGE_ANSWERS_[(state.day - 1) % PET_CHALLENGE_ANSWERS_.length]) {
          message = '再想一想，可以重試。';
        } else {
          state.surprise.forEach(i => { state.bonds[i] = Math.min(100, state.bonds[i] + 10); });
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

  if (dirty) {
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

  const { subject, loginDay, ...room } = state;
  return jsonOut({ result: 'success', room: { ...room, coins }, message, applied });
}

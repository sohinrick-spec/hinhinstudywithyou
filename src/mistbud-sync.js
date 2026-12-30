// This controller belongs to the authenticated parent. The child only receives game state.
function validVillageSave(s) {
  return s?.edition === 11 && s.sample == null && Number.isInteger(s.pet) && s.pet >= 0 && s.pet < 4 &&
    Number.isInteger(s.step) && s.step >= 0 && s.step <= 3 && Array.isArray(s.found) &&
    Array.isArray(s.bond) && s.bond.length === 4 && typeof s.adventure?.stage === 'string' &&
    !!(s.growth && s.errands && s.finale && s.cellStudy && s.finalStudy);
}

function villageProgress({ request, current, storage, device, notify, delay = 850 }) {
  const alias = 'mistbud.session.v1.' + device;
  const key = owner => 'mistbud.school.v1.' + owner;
  const validOwner = owner => typeof owner === 'string' && /^u_[\w=-]{12,80}$/.test(owner);
  let row = null, conflict = null, timer = null, closed = false, flight = null, again = false;
  let durable = true, generation = 0, serial = 0;
  const active = () => !closed && current();
  function read(owner) {
    if (!validOwner(owner)) return null;
    try {
      const data = JSON.parse(storage.getItem(key(owner)));
      return data?.owner === owner && Number.isSafeInteger(data.revision) && data.revision >= 0 &&
        (validVillageSave(data.value) || (data.revision === 0 && !data.dirty && !data.value)) ? data : null;
    } catch { return null; }
  }
  function store() {
    try {
      storage.setItem(key(row.owner), JSON.stringify(row));
      storage.setItem(alias, row.owner);
      durable = true;
    } catch { durable = false; }
  }
  function backup() {
    if (!row) return null;
    try {
      const value = JSON.parse(storage.getItem(key(row.owner)+'.backup'));
      return validVillageSave(value) ? value : null;
    } catch { return null; }
  }
  function publish(phase, message) {
    if (active()) notify({phase:conflict?'conflict':phase, message, durable, generation,
      owner:row?.owner, backup:phase==='saved' ? backup() : null, value:row?.value, ready:!!row, dirty:!!row?.dirty, revision:row?.revision, remote:conflict?.snapshot});
  }
  function deny(restricted=false) {
    row = null;
    conflict = null;
    try { storage.setItem(alias, ''); } catch { /* Never expose a rejected session again. */ }
    publish('auth', restricted ? '此帳戶目前未獲開放霧芽村。請返回溫習平台。' : undefined);
    close();
  }
  function schedule(ms) {
    clearTimeout(timer);
    if (active() && !conflict) timer = setTimeout(() => sync(false), ms);
  }
  function same(a,b) { return JSON.stringify(a) === JSON.stringify(b); }
  function accept(result, opening) {
    const {owner,revision,snapshot} = result;
    if (revision && !validVillageSave(snapshot)) { publish('error','學校存檔版本不符，請更新遊戲後重試。'); return; }
    const value = revision ? snapshot : null;
    if (row && row.owner !== owner) throw Error('identity changed');
    if (!row) row = read(owner);
    if (row && revision < row.revision) throw Error('earlier revision');
    if (row && revision > row.revision && !same(row.value,value) && (row.dirty || (!opening && row.value))) {
      conflict = {snapshot:value, revision};
      publish('conflict');
      return;
    }
    if (row && !opening && !row.value && value) generation++;
    if (!row || revision !== row.revision || !row.dirty || same(row.value,value)) {
      row = {owner,revision,value,dirty:false};
    }
    store();
    publish(row.dirty?'pending':'saved');
    if (row.dirty) schedule(0);
  }
  async function run(opening) {
    if (!active() || conflict) return;
    const write = !opening && row?.dirty;
    const sent = write ? row.value : null, before = serial;
    const payload = {action:'mistbud_progress'};
    if (write) Object.assign(payload,{revision:row.revision,owner:row.owner,snapshot:sent});
    publish(opening?'loading':write?'saving':'checking');
    try {
      const result = await request(payload);
      if (!active()) return;
      if (result?.authRequired || result?.restricted) { deny(result.restricted); return; }
      if (result?.result !== 'success' || !validOwner(result.owner) ||
          !Number.isSafeInteger(result.revision) || result.revision < 0) {
        if (result?.result === 'error' && !result.retryable) {
          publish('error', result.message || '學校端尚未接受遊戲存檔。請保留本機進度，稍後再試。'); return;
        }
        throw Error('request rejected');
      }
      if (row && row.owner !== result.owner) { deny(); return; }
      if (Object.hasOwn(result,'snapshot')) {
        // An earlier upload can succeed while its response is lost.
        if (write && result.revision > row.revision && same(sent,result.snapshot)) {
          row = {...row,revision:result.revision,dirty:serial !== before};
        }
        accept(result,opening);
      } else {
        if (!write || result.revision !== row.revision + 1) throw Error('unconfirmed');
        row = {...row, revision:result.revision, dirty:serial !== before};
        store();
        publish(row.dirty?'pending':'saved');
        if (row.dirty) schedule(delay);
      }
    } catch {
      if (!active()) return;
      if (!row && opening) {
        try { row = read(storage.getItem(alias)); } catch { /* First contact needs verification. */ }
      }
      publish('offline');
      schedule(15000);
    }
  }
  function sync(opening = false) {
    clearTimeout(timer);
    if (flight) { again = true; return flight; }
    flight = run(opening || !row).finally(() => {
      flight = null;
      if (again) { again = false; schedule(0); }
    });
    return flight;
  }
  function edit(value) {
    if (!active() || !row || conflict || !validVillageSave(value) || same(row.value,value)) return;
    serial++;
    row = {...row,value,dirty:true};
    store();
    publish('pending');
    schedule(delay);
  }
  function choose(local) {
    if (!active() || !conflict || !row) return;
    const previous = local ? conflict.snapshot : row.value;
    try {
      storage.setItem(key(row.owner)+'.backup',JSON.stringify(previous));
    } catch { publish('conflict','本機儲存空間不足，未能備份。請釋放空間後再試。'); return; }
    row = {...row,revision:conflict.revision,dirty:local,value:local ? row.value : conflict.snapshot};
    conflict = null;
    generation++;
    store();
    publish(local?'pending':'saved');
    if (local) schedule(0);
  }
  function restore() {
    if (!active() || !row || row.dirty || conflict || flight) return;
    const saved = backup();
    if (!saved || same(row.value,saved)) return;
    // Use the normal conditional write. A newer remote save still needs a decision.
    try {
      storage.setItem(key(row.owner)+'.backup', JSON.stringify(row.value));
    } catch { publish('saved','無法保留目前進度，還原已取消。'); return; }
    generation++;
    edit(saved);
  }
  function close() { closed = true; clearTimeout(timer); }
  return {sync,edit,choose,restore,deny,close};
}

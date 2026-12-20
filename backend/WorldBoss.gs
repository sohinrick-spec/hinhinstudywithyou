// One private row per participant. Total HP is derived from those same rows,
// so a single write records both a player's attempt and the shared damage.
const BOSS_RULES_ = { hp:1000, lives:20, threshold:10, reward:500, duration:60000, queueSize:5 };
const BOSS_SHEET_ = 'WorldBossV1';
const BOSS_HEADER_ = 'WorldBossPlayerJSON';
const BOSS_INDEX_KEY_ = 'boss-index-v3';

// Hong Kong UTC+8, with a 05:00 day boundary.
const CUTOVER_DAY = 20806;
function formOfDay_(day) { return day<CUTOVER_DAY ? day%7 : (day-CUTOVER_DAY)%100; }
function bossDay_(now) { return Math.floor((now + 10800000) / 86400000); }

function bossQuestion_(q) {
  const raw = String(q.correctIndex ?? '').trim().toUpperCase();
  const correct = /^[A-H]$/.test(raw) ? raw.charCodeAt(0)-65 : /^[0-7]$/.test(raw) ? Number(raw) : -1;
  const image = v => /^(https:\/\/|(?:\.\/)?assets\/)/i.test(String(v || '').trim()) ? String(v).trim() : '';
  const options = [];
  for (let i=0;i<8;i++) {
    const text = String(q.options?.[i] ?? q['opt_'+i] ?? '').trim();
    const src = image(q['opt_'+i+'_img']);
    if (text || src) options.push({text,image:src,index:i});
  }
  const text = String(q.question || '').trim(), src = image(q.question_img);
  if (!q.id || (!text && !src) || options.length<2 || !options.some(o=>o.index===correct)) return null;
  return {id:String(q.id),category:String(q.category || '').trim(),text,image:src,options,correct,diagram:!!(src||q.explanation_img||options.some(o=>o.image))};
}

function bossQuestionImages_(q) {
  if (!q) return [];
  const urls = [];
  if (q.image) urls.push(q.image);
  for (const o of q.options || []) if (o.image) urls.push(o.image);
  return [...new Set(urls)];
}

// Read MCQ_Pool from the same spreadsheet to avoid the slow cross-Web-App fetch.
function bossReadPool_(doc) {
  const pool = doc?.getSheetByName?.('MCQ_Pool');
  const count = pool?.getLastRow?.() || 0;
  if (count < 2) return null;
  const lastCol = pool.getLastColumn();
  if (!lastCol) return null;
  const headers = pool.getRange(1,1,1,lastCol).getValues()[0].map(h=>String(h || '').trim());
  const required = ['id','question','correctIndex','opt_0','opt_1','opt_2','opt_3'];
  if (required.some(h=>!headers.includes(h))) return null;
  const colIdx = Object.fromEntries(headers.map((h,i)=>[h,i]));
  const fields = ['id','category','question','question_img','explanation','explanation_img','correctIndex'];
  for (let i=0;i<8;i++) fields.push('opt_'+i,'opt_'+i+'_img');
  const maxCol = Math.max(...fields.map(h=>colIdx[h] ?? -1))+1;
  const data = pool.getRange(2,1,count-1,maxCol).getValues();
  const rows = [];
  for (const r of data) {
    const rawId = r[colIdx.id];
    if (rawId==='' || rawId==null) continue;
    const row = {id:String(rawId).trim()};
    for (const f of fields) {
      if (f!=='id' && colIdx[f]!==undefined) row[f] = r[colIdx[f]];
    }
    const options = [];
    for (let i=0;i<4;i++) options.push(colIdx['opt_'+i]!==undefined ? String(r[colIdx['opt_'+i]] ?? '') : '');
    for (let i=4;i<8;i++) {
      const v = colIdx['opt_'+i]!==undefined ? r[colIdx['opt_'+i]] : '';
      if (v!=='' && v!=null) options.push(String(v));
    }
    row.options = options;
    rows.push(row);
  }
  return rows.length ? rows : null;
}

// Only the shared question bank is cached. No identities or answers from
// clients are used to build it. Keep each cache item below 100 KB in UTF-8.
function bossBank_(cache,doc) {
  const base = 'https://sohinrick-spec.github.io/hinhinstudywithyou/assets/past-paper-mcq/';
  const sheetRows = bossReadPool_(doc);
  const urls = sheetRows
    ? [base+'questions.json', base+'image-corrections.json']
    : [
      'https://script.google.com/macros/s/AKfycbxYIREG3e8h7tt0t-bWEPUg17yOAnPhWI99eViAW2pZyOzKYa3FbLlsOVbuDFgRpXpcRQ/exec?action=questions',
      base+'questions.json', base+'image-corrections.json'
    ];
  const fetched = UrlFetchApp.fetchAll(urls).map(response=>JSON.parse(response.getContentText()));
  const [live,past,fixes] = sheetRows ? [sheetRows,fetched[0],fetched[1]] : fetched;
  const corrections = new Map(fixes.map(f=>[f.id,f]));
  const bank = new Map();
  for (const row of live.concat(past)) {
    if (bank.has(String(row.id))) continue;
    const fix = corrections.get(row.id);
    if (fix) for (const key of Object.keys(fix.after)) {
      if (row[key]===fix.before[key] || (key === 'options' && JSON.stringify(row.options) === JSON.stringify(fix.before.options))) row[key]=fix.after[key];
    }
    const q = bossQuestion_(row);
    if (q) bank.set(q.id,q);
  }
  if (!bank.size) throw new Error('題庫暫時未能載入，請稍後重試。');
  const prefix = 'boss-'+Utilities.getUuid()+'-';
  const ids = [], parts = {}, catMap = new Map(), cats = [];
  let chunk = 0, length = 0;
  for (const q of bank.values()) {
    const size = JSON.stringify(q).length+1;
    if (size>12000) continue;
    if (length+size>26000) { chunk++; length=0; }
    const key = prefix+chunk;
    if (!parts[key]) parts[key]=[];
    parts[key].push(q);
    length+=size;
    let catIdx = -1;
    if (q.category) {
      if (!catMap.has(q.category)) { catMap.set(q.category, cats.length); cats.push(q.category); }
      catIdx = catMap.get(q.category);
    }
    ids.push([q.id,chunk,catIdx]);
  }
  for (const key of Object.keys(parts)) parts[key]=JSON.stringify(parts[key]);
  // Cache eviction must never prevent a new challenge. The index expires
  // before its chunks so it never points at chunks that are already gone.
  try {
    cache.putAll(parts,21600);
    cache.put(BOSS_INDEX_KEY_,JSON.stringify({prefix,cats,ids}),21000);
  } catch (error) {
    console.warn('Boss question cache unavailable',String(error));
  }
  return bank;
}

function bossQueueKey_(user,day) { return 'boss-q2-'+user.sub+'-'+day; }
function bossSeenKey_(user,day) { return 'boss-seen-'+user.sub+'-'+day; }

function bossReadSeen_(cache,user,day) {
  try {
    const raw = cache.get(bossSeenKey_(user,day));
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (_) { return []; }
}

function bossRememberSeen_(cache,user,day,id) {
  if (!id || day==null) return;
  const list = bossReadSeen_(cache,user,day).filter(x=>x!==id);
  list.push(id);
  try { cache.put(bossSeenKey_(user,day),JSON.stringify(list.slice(-30)),1500); } catch (_) { /* optional cache */ }
}

// Per-request copy of the queue, reset at the start of every worldBoss_ call.
let bossQueueMemo_ = null;
function bossReadQueue_(cache,user,day) {
  const key = bossQueueKey_(user,day);
  if (bossQueueMemo_?.key===key) return bossQueueMemo_.queue.slice();
  let queue = [];
  try {
    const raw = cache.get(key);
    const list = raw ? JSON.parse(raw) : [];
    if (Array.isArray(list)) queue = list;
  } catch (_) { /* optional cache */ }
  bossQueueMemo_ = {key,queue};
  return queue.slice();
}

function bossSaveQueue_(cache,user,day,queue) {
  const key = bossQueueKey_(user,day);
  bossQueueMemo_ = {key,queue:queue.slice()};
  try { cache.put(key,JSON.stringify(queue),1500); } catch (_) { /* optional cache */ }
}

function bossPopQueued_(cache,user,day,excludeId) {
  const queue = bossReadQueue_(cache,user,day);
  if (!queue.length) return null;
  const idx = excludeId && queue.length>1 ? queue.findIndex(q=>q.id!==excludeId) : 0;
  const take = idx>=0 ? idx : 0;
  const question = queue.splice(take,1)[0];
  bossSaveQueue_(cache,user,day,queue);
  return question;
}

function bossWrongSet_(doc,user,cache,reuse=false) {
  const key = 'boss-wrong-'+user.sub;
  const saved = reuse && cache.get(key);
  if (saved) return new Set(JSON.parse(saved));
  const wrong = new Set();
  const sheet = doc.getSheetByName('WrongBook');
  const rows = sheet?.getLastRow() || 0;
  const name = canonicalKey_(user.name);
  if (name && rows>1) {
    for (const [owner,id] of sheet.getRange(2,1,rows-1,2).getValues()) {
      if (canonicalKey_(owner)===name) wrong.add(String(id));
    }
  }
  try { cache.put(key,JSON.stringify([...wrong]),600); } catch (_) { /* optional cache */ }
  return wrong;
}

// Keep the cached wrong book current instead of forcing a full sheet rescan.
function bossAddWrong_(cache,user,id) {
  const key = 'boss-wrong-'+user.sub;
  try {
    const saved = cache.get(key);
    if (!saved) return;
    const list = JSON.parse(saved);
    if (!list.includes(id)) list.push(id);
    cache.put(key,JSON.stringify(list),600);
  } catch (_) { try { cache.remove(key); } catch (__) { /* optional cache */ } }
}

function bossShuffleOptions_(q) {
  const options = q.options.map(o=>({...o}));
  for (let i=options.length-1;i>0;i--) {
    const j = Math.floor(Math.random()*(i+1));
    [options[i],options[j]] = [options[j],options[i]];
  }
  return {...q,options};
}

// Normalize categories and scope tokens (e.g. "第22章 非傳染病" / "Ch.22" -> "CH.22").
function bossTopicKey_(value) {
  const s = String(value || '').trim();
  const ch = s.match(/^(?:Ch\.\s*(\d+)(?!\d)|第\s*(\d+)\s*章)/i);
  if (ch) return 'CH.' + Number(ch[1] || ch[2]);
  const el = s.match(/^(E\d+)\b/i);
  if (el) return el[1].toUpperCase();
  return '';
}

function inTopicSet_(topic,set) { return Boolean(topic && set.has(topic)); }

function bossScopeTokens_(scopeStr) {
  return String(scopeStr || '').split('|')
    .flatMap(p=>p.split(','))
    .map(bossTopicKey_)
    .filter(Boolean);
}

function bossUserForm_(user) {
  const m = String(user?.name || '').match(/(?:^|\s)([4-6])[A-Z]\d+\s*/i);
  return m ? Number(m[1]) : 0;
}

function bossReadAssignments_(doc,cache,reuse=true) {
  const key = 'boss-assign-scopes-v1';
  const saved = reuse && cache.get(key);
  if (saved) return JSON.parse(saved);
  const items = [];
  const sheet = doc.getSheetByName('Assignments');
  const rows = sheet?.getLastRow?.() || 0;
  const lastCol = sheet?.getLastColumn?.() || 0;
  if (rows>1 && lastCol>=3) {
    const width = Math.min(8, lastCol-2);
    for (const r of sheet.getRange(2,3,rows-1,width).getValues()) {
      const tokens = bossScopeTokens_(r[0]);
      if (!tokens.length) continue;
      const targetForm = width>=7 ? String(r[6] || 'All').trim() : 'All';
      let targets = [];
      if (width>=8 && r[7]) {
        try {
          const parsed = JSON.parse(String(r[7]));
          if (Array.isArray(parsed)) targets = parsed.map(canonicalKey_).filter(Boolean);
        } catch (_) { /* ignore malformed student list */ }
      }
      items.push({tokens,form:targetForm,targets});
    }
  }
  try { cache.put(key,JSON.stringify(items),600); } catch (_) { /* optional cache */ }
  return items;
}

// Collect the student's learned topic keys from teacher assignments (for their
// form or lower) and their own focused practice history (skipping default
// all-chapter dumps). Cached per user so grading/draws stay fast.
function bossLearnedTopics_(doc,user,cache,reuse=true) {
  const key = 'boss-topics-'+user.sub;
  const saved = reuse && cache.get(key);
  if (saved) return new Set(JSON.parse(saved));
  const topics = new Set();
  const name = canonicalKey_(user.name);
  const form = user.isTeacher ? 0 : bossUserForm_(user);
  for (const a of bossReadAssignments_(doc,cache,reuse)) {
    const match = a.targets.length
      ? (name && a.targets.includes(name))
      : (a.form==='All' || !a.form || (form>0 && /^[4-6]$/.test(a.form) && Number(a.form)<=form));
    if (match) for (const t of a.tokens) topics.add(t);
  }
  const data = doc.getSheetByName('Data');
  const rows = data?.getLastRow?.() || 0;
  const lastCol = data?.getLastColumn?.() || 0;
  if (name && rows>1 && lastCol>=9) {
    for (const r of data.getRange(2,2,rows-1,8).getValues()) {
      if (canonicalKey_(r[0])!==name) continue;
      const tokens = bossScopeTokens_(r[7]);
      // Skip default "all core chapters" sessions so one accidental click does not unlock the whole bank.
      if (tokens.length && tokens.length<=12) for (const t of tokens) topics.add(t);
    }
  }
  try { cache.put(key,JSON.stringify([...topics]),600); } catch (_) { /* optional cache */ }
  return topics;
}

// Restrict World Boss picks to learned topics (assignments + focused practice),
// falling back to wrong-book topics only when neither exists so poisoned wrong
// book entries from earlier random draws cannot keep leaking unlearned chapters.
function bossPickBatch_(doc,user,count=1,previous='',chain=false,recentIds=[]) {
  const cache = CacheService.getScriptCache();
  const wrong = bossWrongSet_(doc,user,cache,chain);
  const learnedTopics = bossLearnedTopics_(doc,user,cache,chain);
  const index = JSON.parse(cache.get(BOSS_INDEX_KEY_) || 'null');
  const fresh = index ? null : bossBank_(cache,doc);
  let ids, cats;
  if (index) {
    ids = index.ids;
    cats = index.cats || [];
  } else {
    const catMap = new Map();
    cats = [];
    ids = [];
    for (const q of fresh.values()) {
      let catIdx = -1;
      if (q.category) {
        if (!catMap.has(q.category)) { catMap.set(q.category, cats.length); cats.push(q.category); }
        catIdx = catMap.get(q.category);
      }
      ids.push([q.id, -1, catIdx]);
    }
  }
  const catTopics = cats.map(bossTopicKey_);
  const topicOf = ([, , cat]) => cat>=0 ? (catTopics[cat] || '') : '';
  const allWrongEntries = ids.filter(([id])=>wrong.has(id));
  const useExplicit = learnedTopics.size>0 && ids.some(entry=>inTopicSet_(topicOf(entry),learnedTopics));
  const activeTopics = useExplicit
    ? learnedTopics
    : new Set(allWrongEntries.map(topicOf).filter(Boolean));
  const inScope = entry => inTopicSet_(topicOf(entry),activeTopics);
  const wrongEntries = useExplicit
    ? allWrongEntries.filter(inScope)
    : allWrongEntries;
  const scopeEntries = activeTopics.size
    ? ids.filter(entry=>!wrong.has(entry[0]) && inScope(entry))
    : [];
  const used = new Set(recentIds);
  if (previous) used.add(previous);
  const picked = [];
  let lastId = previous;
  const choose = (list) => list[Math.floor(Math.random()*list.length)];
  for (let n=0;n<count;n++) {
    let entry = null, fromBook = false, fromScope = false;
    if (activeTopics.size) {
      const freshWrong = wrongEntries.filter(([id])=>!used.has(id));
      const freshScope = scopeEntries.filter(([id])=>!used.has(id));
      if (freshWrong.length && freshScope.length) {
        if (Math.random()<0.3) { entry = choose(freshWrong); fromBook = true; }
        else { entry = choose(freshScope); fromScope = true; }
      } else if (freshScope.length) {
        entry = choose(freshScope); fromScope = true;
      } else if (freshWrong.length) {
        entry = choose(freshWrong); fromBook = true;
      } else {
        const allLearned = scopeEntries.concat(wrongEntries);
        const relaxed = allLearned.length>1 ? allLearned.filter(([id])=>id!==lastId) : allLearned;
        entry = choose(relaxed);
        if (entry) {
          fromBook = wrong.has(entry[0]);
          fromScope = !fromBook;
        }
      }
    } else if (wrongEntries.length) {
      const freshWrong = wrongEntries.filter(([id])=>!used.has(id));
      const pool = freshWrong.length ? freshWrong : (wrongEntries.length>1 ? wrongEntries.filter(([id])=>id!==lastId) : wrongEntries);
      entry = choose(pool);
      fromBook = true;
    } else {
      const freshAll = ids.filter(([id])=>!used.has(id));
      const pool = freshAll.length ? freshAll : (ids.length>1 ? ids.filter(([id])=>id!==lastId) : ids);
      entry = choose(pool);
    }
    if (!entry) break;
    used.add(entry[0]);
    lastId = entry[0];
    picked.push({entry,fromBook,fromScope});
  }
  // Read every needed chunk in one cache call.
  const chunkCache = new Map();
  if (!fresh) {
    const keys = [...new Set(picked.map(({entry})=>index.prefix+entry[1]))];
    const found = cache.getAll(keys);
    for (const key of keys) chunkCache.set(key, JSON.parse(found[key] || '[]'));
  }
  let fallbackBank = fresh;
  const result = [];
  for (const {entry:[id,chunk],fromBook,fromScope} of picked) {
    let q = null;
    if (fallbackBank) {
      q = fallbackBank.get(id);
    } else {
      q = chunkCache.get(index.prefix+chunk).find(item=>item.id===id);
    }
    if (!q) {
      fallbackBank = bossBank_(cache,doc);
      q = fallbackBank.get(id);
    }
    if (q) result.push({...bossShuffleOptions_(q),fromBook,fromScope});
  }
  if (!result.length) throw new Error('題庫正在更新，請重試。');
  return result;
}

function bossFillQueue_(doc,user,day,recentIds=[],previous='',chain=false) {
  const cache = CacheService.getScriptCache();
  const queue = bossReadQueue_(cache,user,day);
  const need = BOSS_RULES_.queueSize - queue.length;
  if (need <= 0) return queue;
  const exclude = [...recentIds, ...bossReadSeen_(cache,user,day), ...queue.map(q=>q.id)];
  const last = queue.length ? queue[queue.length-1].id : previous;
  const added = bossPickBatch_(doc,user,need,last,chain,exclude);
  const nextQueue = queue.concat(added);
  bossSaveQueue_(cache,user,day,nextQueue);
  return nextQueue;
}

function bossPick_(doc,user,previous,chain=false,day=null,recentIds=[]) {
  const cache = CacheService.getScriptCache();
  if (day!=null) {
    const queued = bossPopQueued_(cache,user,day,previous);
    if (queued) {
      bossRememberSeen_(cache,user,day,queued.id);
      return queued;
    }
    const exclude = [...recentIds, ...bossReadSeen_(cache,user,day)];
    const batch = bossPickBatch_(doc,user,BOSS_RULES_.queueSize,previous,chain,exclude);
    bossSaveQueue_(cache,user,day,batch.slice(1));
    bossRememberSeen_(cache,user,day,batch[0].id);
    return batch[0];
  }
  return bossPickBatch_(doc,user,1,previous,chain,recentIds)[0];
}

function bossRead_(doc) {
  const sheet = doc.getSheetByName(BOSS_SHEET_);
  const count=sheet?.getLastRow() || 0;
  if (!count) return {sheet,players:[]};
  const [[header],...rows] = sheet.getRange(1,1,count,1).getValues();
  if (header!==BOSS_HEADER_) throw new Error('世界 BOSS 資料表格式不符。');
  const players=rows.filter(([v])=>v).map(([v])=>JSON.parse(v));
  if (players.some((p,i)=>!rows[i][0] || p.day!==players[0].day || !p.sub)) throw new Error('世界 BOSS 紀錄需要檢查。');
  return {sheet,players};
}

// Store only damage and account keys when the board rolls over. Never return
// another player's key, mistakes or question history to a browser.
const BOSS_ARCHIVE_ = 'WorldBossArchiveV1';
function bossDayResult_(players) {
  const scores = players.map(p=>[p.sub,p.damage]);
  return {day:players[0].day, scores};
}

function bossArchive_(doc,players) {
  const sheet=doc.getSheetByName(BOSS_ARCHIVE_) || doc.insertSheet(BOSS_ARCHIVE_);
  let row=sheet.getLastRow();
  if (!row) {
    sheet.getRange(1,1,1,2).setValues([['BossDay','ScoresJSON']]);
    row=1;
  }
  const header=sheet.getRange(1,1,1,2).getValues()[0];
  if (header[0]!=='BossDay'||header[1]!=='ScoresJSON') throw new Error('討伐紀錄格式不符。');
  const {day,scores}=bossDayResult_(players);
  if (row>1 && Number(sheet.getRange(row,1).getValues()[0][0])===day) return;
  const rows=[];
  for (let i=0;i<scores.length;i+=200) rows.push([day,JSON.stringify(scores.slice(i,i+200))]);
  if (row+rows.length>sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(),Math.max(100,rows.length));
  sheet.getRange(row+1,1,rows.length,2).setValues(rows);
  SpreadsheetApp.flush();
}

function bossJournal_(doc,players,user,day) {
  const sheet=doc.getSheetByName(BOSS_ARCHIVE_);
  const count=sheet?.getLastRow() || 0;
  const days=new Map();
  if (count>1) {
    for (const [date,json] of sheet.getRange(2,1,count-1,2).getValues()) {
      if (!days.has(date)) days.set(date,[]);
      days.get(date).push(...JSON.parse(json));
    }
  }
  if (players.length) {
    const live=bossDayResult_(players);
    days.set(live.day,live.scores);
  }
  let peak=0,wins=0,total=0;
  const forms=new Set(), legacyForms=new Set(), history=[];
  for (const [date,scores] of days) {
    const damage=scores.find(([sub])=>sub===user.sub)?.[1] || 0;
    const hp=Math.max(0,BOSS_RULES_.hp-scores.reduce((n,[,hit])=>n+hit,0));
    peak=Math.max(peak,damage);
    total+=damage;
    if (!hp && damage>0) { wins++; (date<CUTOVER_DAY?legacyForms:forms).add(formOfDay_(date)); }
    if (date<day || !hp) history.push({day:date,players:scores.length,hp,damage});
  }
  return {history:history.slice(-30).reverse(),peak,wins,total,formVersion:2,legacyForms:[...legacyForms],forms:[...forms]};
}

function bossSnapshot_(players,user,now,doc,includeJournal) {
  const day = bossDay_(now);
  const active = players.filter(p=>p.day===day);
  const me = active.find(p=>p.sub===user.sub);
  const last = active.find(p=>p.kill);
  const hp = Math.max(0,BOSS_RULES_.hp-active.reduce((sum,p)=>sum+p.damage,0));
  const sorted = active.slice().sort((a,b)=>b.damage-a.damage || a.joined-b.joined);
  const rank = me ? 1+sorted.filter(p=>p.damage>me.damage).length : null;
  const view = {
    result:'success',day,now,reset:(day+1)*86400000-10800000,form:formOfDay_(day),
    hp,players:active.length,rank,damage:me?.damage || 0,lives:BOSS_RULES_.lives-(me?.errors || 0),
    lastHit:last?.name || '',paid:Boolean(last?.settled && me && me.damage>=BOSS_RULES_.threshold),
    leaders:sorted.slice(0,10).map(p=>({
      name:p.name,badge:p.badge,damage:p.damage,mine:p===me,rank:1+sorted.findIndex(x=>x.damage===p.damage)
    })),
    turns:me ? me.errors+me.damage : 0,feedback:me?.feedback || null
  };
  view.recent=active.filter(p=>p.lastAttack).sort((a,b)=>b.lastAttack-a.lastAttack)
    .slice(0,5).map(p=>({name:p.name,damage:p.damage,at:p.lastAttack}));
  view.mistakes=me?.mistakes || [];
  view.attempts=me?.attempts || [];
  if (includeJournal) view.journal=bossJournal_(doc,players,user,day);
  if (hp && me?.current) {
    const {correct,...question}=me.current;
    view.question=question;
  }
  if (hp && (!me || me.errors<BOSS_RULES_.lives)) {
    const queue = bossReadQueue_(CacheService.getScriptCache(),user,day);
    view.queueSize = queue.length;
    view.nextImages = queue.length ? bossQuestionImages_(queue[0]) : [];
  }
  return view;
}

function bossResolve_(player,players,now,choice) {
  const q=player.current;
  const timedOut=now>=q.expires;
  const correct=!timedOut && choice===q.correct;
  if (correct) {
    player.damage++;
    player.lastAttack=now;
  } else {
    player.errors++;
    if (!player.mistakes) player.mistakes=[];
    player.mistakes.push({id:q.id,choice:timedOut?null:choice,answer:q.correct});
  }
  const turn=player.errors+player.damage;
  player.attempts=[...(player.attempts || []),{turn,at:now,id:q.id,correct}].slice(-20);
  player.feedback={token:q.token,id:q.id,correct,timedOut,answer:q.correct,choice:timedOut?null:choice,
    solution:q.options.find(o=>o.index===q.correct)};
  delete player.current;
  if (correct && players.reduce((n,p)=>n+p.damage,0)===BOSS_RULES_.hp) {
    player.kill=now;
  }
}

// A receipt and the new balance are written together in the existing wallet
// row. Retry an interrupted payout before clearing a previous day's board.
function bossSettle_(doc,board) {
  const last=board.players.find(p=>p.kill);
  if (!last || last.settled) return;
  const eligible=new Set(board.players.filter(p=>p.damage>=BOSS_RULES_.threshold).map(p=>p.sub));
  if (eligible.size) {
    const users=doc.getSheetByName('Users');
    // Read the wallet block once, then only write the rows with an award.
    const range=users.getRange(1,5,users.getLastRow(),PET_ROOM_COLUMN_-4);
    const rows=range.getValues(), formulas=range.getFormulas();
    for (let i=1;i<rows.length;i++) {
      const values=rows[i], end=values.length-1;
      if (!values[end]) continue;
      const room=JSON.parse(values[end]);
      if (!eligible.delete(room.subject) || room.bossPaidDay>=last.day) continue;
      room.bossPaidDay=last.day;
      room.version=(Number(room.version)||0)+1;
      values[0]=(Number(values[0])||0)+BOSS_RULES_.reward;
      for (let j=1;j<end;j++) if (formulas[i][j]) values[j]=formulas[i][j];
      values[end]=JSON.stringify(room);
      users.getRange(i+1,5,1,values.length).setValues([values]);
    }
    SpreadsheetApp.flush();
    if (eligible.size) throw new Error('個別帳戶未能結算，會再嘗試派發獎勵。');
  }
  last.settled=true;
  board.sheet.getRange(board.players.indexOf(last)+2,1).setValue(JSON.stringify(last));
}

function worldBoss_(doc,user,req) {
  if (!user.sub || !['preview','status','prepare','draw','answer'].includes(req.command)) throw new Error('無效的挑戰。');
  const received=Date.now();
  bossQueueMemo_=null;
  const previous=req.command==='answer' ? {players:[]} : bossRead_(doc);
  const mine=previous.players.find(p=>p.sub===user.sub);
  const day=bossDay_(received);
  if (req.command==='preview') {
    const damage=previous.players.reduce((n,p)=>n+(p.day===day?p.damage:0),0);
    return jsonOut({result:'success',day,form:formOfDay_(day),hp:Math.max(0,BOSS_RULES_.hp-damage)});
  }
  const needsPayout=previous.players.some(p=>p.kill && !p.settled);
  const finished=previous.players.some(p=>p.day===day && p.kill);
  if (req.command==='prepare') {
    if (finished || (mine?.day===day && mine.errors>=BOSS_RULES_.lives)) {
      return jsonOut({result:'success',day,queueSize:0,nextImages:[]});
    }
    const recentIds=(mine?.day===day ? (mine.attempts || []).map(a=>a.id) : []);
    const prevId=req.previousId || (mine?.day===day ? (mine.current?.id || mine.feedback?.id || '') : '');
    const queue=bossFillQueue_(doc,user,day,recentIds,prevId,req.reuse!==false);
    return jsonOut({result:'success',day,queueSize:queue.length,nextImages:queue.length?bossQuestionImages_(queue[0]):[]});
  }
  if (req.command==='status' && !needsPayout && (finished || !(mine?.day===day && mine.current?.expires<=received))) {
    return jsonOut(bossSnapshot_(previous.players,user,received,doc,req.journal===true));
  }
  // Expensive downloads and wrong-book lookups never hold the wallet lock.
  const today=mine?.day===day ? mine : null;
  const recentIds=(today?.attempts || []).map(a=>a.id);
  // The wrong book is kept current in cache by bossAddWrong_, so reuse it.
  const candidate=req.command==='draw' && req.day===day && !today?.current && !finished &&
    (!today || today.errors<BOSS_RULES_.lives) ? bossPick_(doc,user,today?.feedback?.id,true,day,recentIds) : null;
  const start=q=>({...q,token:Utilities.getUuid(),expires:Date.now()+BOSS_RULES_.duration});
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('對戰繁忙，請稍後重試。');
  // The snapshot is built after the lock is released.
  const players=(()=>{ try {
    const board=bossRead_(doc);
    bossSettle_(doc,board);
    const now=Date.now(), currentDay=bossDay_(now);
    if (board.players.length && board.players[0].day!==currentDay) {
      bossArchive_(doc,board.players);
      board.sheet.getRange(2,1,board.players.length,1).clearContent();
      board.players=[];
    }
    let player=board.players.find(p=>p.sub===user.sub);
    const result=()=>board.players;
    if (currentDay!==day || board.players.some(p=>p.kill) ||
        (req.command!=='status' && req.day!==currentDay)) return result();
    if (!player && candidate && req.turns===0) {
      // Only the Google account bound to an existing wallet can join.
      const users=doc.getSheetByName('Users');
      const rooms=users.getRange(1,PET_ROOM_COLUMN_,users.getLastRow(),1).getValues();
      if (!rooms.some(([cell],i)=>i && cell && JSON.parse(cell).subject===user.sub)) {
        throw new Error('請先返回對戰大廳載入金幣帳戶。');
      }
      if (!board.sheet) board.sheet=doc.insertSheet(BOSS_SHEET_);
      if (!board.sheet.getLastRow()) board.sheet.getRange(1,1).setValue(BOSS_HEADER_);
      player={day:currentDay,sub:user.sub,name:String(user.name).trim().slice(0,80),joined:now,damage:0,errors:0};
      board.players.push(player);
    }
    if (!player || player.errors>=BOSS_RULES_.lives) return result();
    if (player.current) {
      const answer=req.command==='answer' && req.token===player.current.token &&
        player.current.options.some(option=>option.index===req.choice);
      if (received<player.current.expires && !answer) return result();
      bossResolve_(player,board.players,received,req.choice);
      const cache = CacheService.getScriptCache();
      // Chain only from the prepared queue; an empty queue lets the client draw.
      if (req.command==='answer' && req.chain===true && req.day===day &&
          player.feedback.correct && !player.kill && bossDay_(Date.now())===day) {
        const next=bossPopQueued_(cache,user,day,req.previousId);
        if (next) {
          bossRememberSeen_(cache,user,day,next.id);
          player.current=start(next);
        }
      }
      if (!player.feedback.correct) {
        handleWrongBookAdd(getWrongBookSheet(doc),{name:user.name,questionId:player.feedback.id});
        bossAddWrong_(cache,user,player.feedback.id);
        // Refill (from cache only) so the next picks can include this mistake.
        bossSaveQueue_(cache,user,day,[]);
      }
    } else if (candidate && req.turns===player.damage+player.errors) {
      // Cosmetic only. Clients render labels from their own fixed catalogue.
      if (typeof req.badge==='string' && /^[a-z][a-z0-9_-]{0,22}$/.test(req.badge)) player.badge=req.badge;
      player.current=start(candidate);
      delete player.feedback;
    } else return result();
    const row=board.players.indexOf(player)+2;
    if (row>board.sheet.getMaxRows()) board.sheet.insertRowsAfter(row-1,100);
    board.sheet.getRange(row,1).setValue(JSON.stringify(player));
    if (player.kill) {
      SpreadsheetApp.flush();
      bossSettle_(doc,board);
    }
    return result();
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  } })();
  return jsonOut(bossSnapshot_(players,user,Date.now(),doc,req.journal===true));
}

// Bind a campaign attempt to the authenticated player and the original question order.
// Download and grade outside the wallet lock. Losing the cache never loses study progress.
function campaignCheckLevel_(stars,level,user) {
  if (user?.isTeacher===true) return;
  let cleared=0;
  while (cleared<100 && stars?.[cleared+1]>0) cleared++;
  if (level>cleared+1) throw Error('關卡未解鎖（雲端紀錄已通關至第 '+cleared+' 關）');
}

function campaignRequest_(user,req,sheet,doc) {
  const cache=CacheService.getScriptCache();
  if (req.action==='campaign_start') {
    if (!Number.isInteger(req.level) || req.level<1 || req.level>100) throw Error('關卡無效');
    const l=campaignLevel(req.level);
    if (!Array.isArray(req.ids) || req.ids.length!==l.count || new Set(req.ids).size!==l.count ||
        req.ids.some(id=>typeof id!=='string'||id.length>200)) throw Error('題目無效');
    if (l.n>1 && user.isTeacher!==true) {
      const size=sheet.getLastRow()-1;
      const rows=size>0?sheet.getRange(2,PET_ROOM_COLUMN_,size,1).getValues():[];
      // Skip malformed cells so one bad row cannot block level > 1 tickets for everyone.
      const parseWallet=cell=>{ try { return typeof cell==='string' && cell ? JSON.parse(cell) : null; } catch (_) { return null; } };
      const wallet=rows.map(([cell])=>parseWallet(cell)).find(s=>s && s.subject===user.sub);
      campaignCheckLevel_(wallet?.campaignStars,l.n,user);
    }
    const ticket=Utilities.getUuid();
    cache.put('campaign-'+ticket,JSON.stringify({sub:user.sub,n:l.n,ids:req.ids,start:Date.now()}),3600);
    return jsonOut({result:'success',ticket});
  }
  const run=JSON.parse(cache.get('campaign-'+req.ticket)||'null');
  if (!run || run.sub!==user.sub || !Array.isArray(req.choices) || req.choices.length>run.ids.length) throw Error('挑戰已過期');
  const l=campaignLevel(run.n);
  if (!Number.isFinite(req.remaining) || req.remaining<0 || req.remaining>l.duration) throw Error('時間無效');
  const grace=Math.min(180,Math.max(0,req.choices.length-1)*15);
  const remaining=l.kind==='timed'?Math.max(0,Math.min(req.remaining,l.duration+grace-(Date.now()-run.start)/1000)):req.remaining;
  const index=JSON.parse(cache.get(BOSS_INDEX_KEY_)||'null');
  const ids=new Set(run.ids);
  const keys=index?[...new Set(index.ids.filter(([id])=>ids.has(id)).map(([,chunk])=>index.prefix+chunk))]:[];
  const bank=new Map();
  if (keys.length) for (const chunk of Object.values(cache.getAll(keys))) {
    for (const q of JSON.parse(chunk)) bank.set(q.id,q);
  }
  const source=run.ids.every(id=>bank.has(id))?bank:bossBank_(cache,doc);
  let state=campaignInitial(l);
  for (const choice of req.choices) {
    const q=source.get(run.ids[state.turn]);
    if (!q || state.done || !(choice===null || Number.isInteger(choice))) throw Error('題庫有更新，請重新挑戰');
    const qualifies=l.kind==='weakpoint'?campaignLocal(l,q.category):l.kind!=='collect'||q.diagram;
    // The reported finish time applies only to the last answer.
    const last=state.turn+1===req.choices.length;
    state=campaignStep(l,state,choice===q.correct,qualifies,last?remaining:l.duration);
  }
  if (!state.done) throw Error('挑戰未完成');
  return {ticket:req.ticket,level:l.n,stars:state.stars,hits:state.hits,expires:run.start+3600000};
}

function campaignPayout_(state,claim,user) {
  campaignCheckLevel_(state.campaignStars,claim.level,user);
  const receipts=(state.campaignReceipts||[]).filter(r=>r.expires>Date.now());
  const previous=receipts.find(r=>r.ticket===claim.ticket);
  if (previous) return {...previous,duplicate:true};
  if (claim.expires<=Date.now() || receipts.length>=180) throw Error('請稍後再試');
  const stars=state.campaignStars||(state.campaignStars={});
  const old=stars[claim.level]||0;
  const before=Object.values(stars).reduce((a,b)=>a+b,0);
  const gain=Math.max(0,claim.stars-old);
  if (gain) stars[claim.level]=claim.stars;
  const chest=Math.floor((before+gain)/10)>Math.floor(before/10);
  const day=bossDay_(Date.now());
  if (state.campaignPaidDay!==day) {
    state.campaignPaidDay=day;
    state.campaignReplays={};
    state.campaignConsolation=0;
  }
  let coins=chest?30:0;
  if (!claim.stars) {
    const consolation=Math.min(3,claim.hits,10-state.campaignConsolation);
    state.campaignConsolation+=consolation;
    coins+=consolation;
  } else if (!old) {
    coins+=30+Math.ceil(claim.level/10)*10;
  } else if (!state.campaignReplays[claim.level]) {
    state.campaignReplays[claim.level]=true;
    coins+=5;
  }
  const receipt={stars:claim.stars,ticket:claim.ticket,expires:claim.expires,coins,food:Number(!old&&claim.stars>0),chest};
  state.campaignReceipts=receipts.concat(receipt);
  return receipt;
}

// One private row per participant. Total HP is derived from those same rows,
// so a single write records both a player's attempt and the shared damage.
const BOSS_RULES_ = { hp:1500, lives:20, threshold:10, reward:200, duration:60000 };
const BOSS_SHEET_ = 'WorldBossV1';
const BOSS_HEADER_ = 'WorldBossPlayerJSON';
const BOSS_INDEX_KEY_ = 'boss-index-v1';

// Hong Kong UTC+8, with a 05:00 day boundary.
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
  return {id:String(q.id),text,image:src,options,correct};
}

// Only the shared question bank is cached. No identities or answers from
// clients are used to build it. Keep each cache item below 100 KB in UTF-8.
function bossBank_(cache) {
  const base = 'https://sohinrick-spec.github.io/hinhinstudywithyou/assets/past-paper-mcq/';
  const urls = [
    'https://script.google.com/macros/s/AKfycbykunoXUXnsCsjqzvHHsOGs4sG-B74Ia5Qz4eip-cNkfkilxZago15Vpe7u_LODtfqBEg/exec',
    base+'questions.json', base+'image-corrections.json'
  ];
  const [live,past,fixes] = UrlFetchApp.fetchAll(urls).map(response=>JSON.parse(response.getContentText()));
  const corrections = new Map(fixes.map(f=>[f.id,f]));
  const bank = new Map();
  for (const row of live.concat(past)) {
    if (bank.has(String(row.id))) continue;
    const fix = corrections.get(row.id);
    if (fix) for (const key of Object.keys(fix.after)) {
      if (row[key]===fix.before[key]) row[key]=fix.after[key];
    }
    const q = bossQuestion_(row);
    if (q) bank.set(q.id,q);
  }
  if (!bank.size) throw new Error('題庫暫時未能載入，請稍後重試。');
  const prefix = 'boss-'+Utilities.getUuid()+'-';
  const ids = [], parts = {};
  let chunk = 0, length = 0;
  for (const q of bank.values()) {
    const size = JSON.stringify(q).length+1;
    if (size>12000) continue;
    if (length+size>26000) { chunk++; length=0; }
    const key = prefix+chunk;
    if (!parts[key]) parts[key]=[];
    parts[key].push(q);
    length+=size;
    ids.push([q.id,chunk]);
  }
  for (const key of Object.keys(parts)) parts[key]=JSON.stringify(parts[key]);
  // Cache eviction must never prevent a new challenge.
  try {
    cache.putAll(parts,1800);
    cache.put(BOSS_INDEX_KEY_,JSON.stringify({prefix,ids}),1500);
  } catch (error) {
    console.warn('Boss question cache unavailable',String(error));
  }
  return bank;
}

function bossPick_(doc,user,previous,chain=false) {
  const cache = CacheService.getScriptCache();
  // A manual draw (including every retry after a mistake) refreshes this
  // account's pool. Only consecutive correct answers reuse it.
  const key='boss-wrong-'+user.sub;
  const saved=chain && cache.get(key);
  const wrong=new Set(saved ? JSON.parse(saved) : []);
  if (!saved) {
    const sheet=doc.getSheetByName('WrongBook');
    const rows=sheet?.getLastRow() || 0;
    const name=canonicalKey_(user.name);
    if (name && rows>1) {
      for (const [owner,id] of sheet.getRange(2,1,rows-1,2).getValues()) {
        if (canonicalKey_(owner)===name) wrong.add(String(id));
      }
    }
    try { cache.put(key,JSON.stringify([...wrong]),60); } catch (_) { /* optional cache */ }
  }
  const index = JSON.parse(cache.get(BOSS_INDEX_KEY_) || 'null');
  const fresh = index ? null : bossBank_(cache);
  const ids = index ? index.ids : Array.from(fresh.keys(),id=>[id]);
  const priority = ids.filter(([id])=>wrong.has(id));
  const pool = priority.length ? priority : ids;
  const choices = pool.length>1 ? pool.filter(([id])=>id!==previous) : pool;
  const [id,chunk] = choices[Math.floor(Math.random()*choices.length)];
  let q = fresh ? fresh.get(id) : JSON.parse(cache.get(index.prefix+chunk) || '[]').find(item=>item.id===id);
  if (!q) q = bossBank_(cache).get(id);
  if (!q) throw new Error('題庫正在更新，請重試。');
  // Shuffle the displayed positions, retaining original indices for grading.
  for (let i=q.options.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [q.options[i],q.options[j]]=[q.options[j],q.options[i]];
  }
  return {...q,fromBook:priority.length>0};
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
  const forms=new Set(), history=[];
  for (const [date,scores] of days) {
    const damage=scores.find(([sub])=>sub===user.sub)?.[1] || 0;
    const hp=Math.max(0,BOSS_RULES_.hp-scores.reduce((n,[,hit])=>n+hit,0));
    peak=Math.max(peak,damage);
    total+=damage;
    if (!hp && damage>0) { wins++; forms.add(date%7); }
    if (date<day || !hp) history.push({day:date,players:scores.length,hp,damage});
  }
  return {history:history.slice(-30).reverse(),peak,wins,total,forms:[...forms]};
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
    result:'success',day,now,reset:(day+1)*86400000-10800000,form:day%7,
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
  if (!user.sub || !['preview','status','draw','answer'].includes(req.command)) throw new Error('無效的挑戰。');
  const received=Date.now();
  const previous=req.command==='answer' ? {players:[]} : bossRead_(doc);
  const mine=previous.players.find(p=>p.sub===user.sub);
  const day=bossDay_(received);
  if (req.command==='preview') {
    const damage=previous.players.reduce((n,p)=>n+(p.day===day?p.damage:0),0);
    return jsonOut({result:'success',day,form:day%7,hp:Math.max(0,BOSS_RULES_.hp-damage)});
  }
  const needsPayout=previous.players.some(p=>p.kill && !p.settled);
  const finished=previous.players.some(p=>p.day===day && p.kill);
  if (req.command==='status' && !needsPayout && (finished || !(mine?.day===day && mine.current?.expires<=received))) {
    return jsonOut(bossSnapshot_(previous.players,user,received,doc,req.journal===true));
  }
  // Expensive downloads and wrong-book lookups never hold the wallet lock.
  const today=mine?.day===day ? mine : null;
  const candidate=req.command==='draw' && req.day===day && !today?.current && !finished &&
    (!today || today.errors<BOSS_RULES_.lives) ? bossPick_(doc,user,today?.feedback?.id) : null;
  let next=null;
  if (req.command==='answer' && req.chain===true && req.day===day) {
    // Keep grading available even if the bank is temporarily unreachable.
    try { next=bossPick_(doc,user,req.previousId,true); }
    catch (_) { console.warn('Next raid question unavailable'); }
  }
  const start=q=>({...q,token:Utilities.getUuid(),expires:Date.now()+BOSS_RULES_.duration});
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('對戰繁忙，請稍後重試。');
  try {
    const board=bossRead_(doc);
    bossSettle_(doc,board);
    const now=Date.now(), currentDay=bossDay_(now);
    if (board.players.length && board.players[0].day!==currentDay) {
      bossArchive_(doc,board.players);
      board.sheet.getRange(2,1,board.players.length,1).clearContent();
      board.players=[];
    }
    let player=board.players.find(p=>p.sub===user.sub);
    const result=()=>jsonOut(bossSnapshot_(board.players,user,Date.now(),doc,req.journal===true));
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
      if (next && player.feedback.correct && !player.kill && bossDay_(Date.now())===day) {
        player.current=start(next);
      }
      if (!player.feedback.correct) {
        handleWrongBookAdd(getWrongBookSheet(doc),{name:user.name,questionId:player.feedback.id});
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
  }
}

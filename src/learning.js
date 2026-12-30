// All dates are epoch milliseconds. Review intervals are elapsed days.
const REVIEW_DAY = 86400000;
function reviewDueAt(entry) {
  const stage = Number(entry.correctStreak) || 0;
  return Number(entry.nextReviewAt) || (stage ? Number(entry.lastReviewAt || entry.addedAt || 0) +
    [0,1,3,7,14][Math.min(4, stage)] * REVIEW_DAY : 0);
}

function buildDailyPlan(pool, book, history, now = Date.now(), limit = 10) {
  const due = [], weak = [], confirm = [], mixed = [];
  const byChapter = new Map();
  const seen = new Set();
  for (const h of [...history].reverse()) {
    const cat = normalizeCategoryName(h.category);
    if (h.id != null) {
      if (seen.has(h.id)) continue;
      seen.add(h.id);
    }
    const counts = byChapter.get(cat) || [0,0];
    counts[0] += Number(!h.correct);
    counts[1]++;
    byChapter.set(cat, counts);
  }
  const weakness = q => {
    const [errors,total] = byChapter.get(normalizeCategoryName(q.category)) || [0,0];
    return (errors + 1) / (total + 2);
  };
  for (const q of deduplicateQuestions(pool).filter(isQuestionComplete)) {
    const id = getQuestionId(q);
    const entry = book[id];
    const [errors, total] = byChapter.get(normalizeCategoryName(q.category)) || [0,0];
    if (entry) {
      if (reviewDueAt(entry) <= now) due.push(q);
    } else if (total >= 4 && errors / total >= 0.3) weak.push(q);
    else if (total < 4 && errors && !seen.has(id)) confirm.push(q);
    else mixed.push(q);
  }
  due.sort((a,b) => {
    const ea = book[getQuestionId(a)], eb = book[getQuestionId(b)];
    const sw = (eb.tags?.includes('sure_wrong') ? 1 : 0) - (ea.tags?.includes('sure_wrong') ? 1 : 0);
    return sw || reviewDueAt(ea) - reviewDueAt(eb);
  });
  weak.sort((a,b) => weakness(b) - weakness(a));
  const confirmation = confirm.slice(0,2);
  const weakCount = 3 - confirmation.length;
  const pick = [...due.slice(0,5), ...weak.slice(0,weakCount), ...confirmation, ...mixed.slice(0,2),
    ...due.slice(5), ...weak.slice(weakCount), ...mixed.slice(2), ...confirm.slice(confirmation.length)].slice(0,limit);
  const topWeakCat = normalizeCategoryName(weak[0]?.category);
  return { questions: pick, challenge: topWeakCat ? weak.filter(q => normalizeCategoryName(q.category) === topWeakCat).slice(0,3) : [],
    due: pick.filter(q => due.includes(q)).length, weak: pick.filter(q => weak.includes(q)).length,
    confirm: pick.filter(q => confirmation.includes(q)).length };
}

function assignmentQuestions(questionPool, assignment) {
  const tokens = assignment.scope.split('|')
    .flatMap(p => p.split(',').map(s => s.trim().toUpperCase()))
    .filter(Boolean);
  return deduplicateQuestions(questionPool.filter(q => {
    const cat = (q.category || '').toUpperCase();
    return tokens.some(tok => {
      // 將 tok 中的點轉義（例如 CH.2 變成 CH\.2）
      const escapedTok = tok.replace(/\./g, '\\.');
      // 使用正則表達式，(?![0-9]) 代表「後面不能緊接著數字」
      // 這樣 CH.2 就不會配對到 CH.27
      const regex = new RegExp(escapedTok + '(?![0-9])');
      return regex.test(cat);
    });
  }));
}

// The caller has already de-duplicated the scope. Reserve one slot per five
// questions for due reviews and use early repeats only if the scope is tiny.
function selectPracticeQuestions(pool, count, book, now = Date.now()) {
  const due = [], early = [], fresh = [];
  for (const q of shuffleArray(pool)) {
    const entry = book[getQuestionId(q)];
    if (!entry) fresh.push(q);
    else if (reviewDueAt(entry) <= now) due.push(q);
    else early.push(q);
  }
  due.sort((a,b) => {
    const ea = book[getQuestionId(a)], eb = book[getQuestionId(b)];
    const sw = (eb.tags?.includes('sure_wrong') ? 1 : 0) - (ea.tags?.includes('sure_wrong') ? 1 : 0);
    return sw || reviewDueAt(ea) - reviewDueAt(eb);
  });
  const slots = Math.min(3, Math.floor(count / 5));
  return shuffleArray([...due.slice(0,slots), ...fresh, ...due.slice(slots), ...early].slice(0,count));
}

function gradeRun(results) {
  const valid = results.filter(r => !r.invalid);
  return { valid, total: valid.length, correct: valid.filter(r => r.isCorrect).length };
}

function hkDay() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0,10);
}

function readLearning(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key)) || {};
    if (Array.isArray(data.history)) {
      data.history = data.history.map(h => h?.category ? {...h, category: normalizeCategoryName(h.category)} : h);
    }
    if (Array.isArray(data.decorations)) {
      data.decorations = [...new Set(data.decorations.map(normalizeCategoryName).filter(Boolean))];
    }
    return data;
  } catch { return {}; }
}

// Lifetime unlocks are monotonic. One maximum per HK date avoids counting the
// same 90-day window again on every device or when old rows are archived.
// Ten distinct correct events saturate a square. Keep a zero-score attempt
// as an empty array. Merge by event ID so retries and devices don't add twice.
function activityDays(a={},b={},history=[],today=hkDay()) {
  const dates={};
  const first=new Date(Date.parse(today)-29*REVIEW_DAY).toISOString().slice(0,10);
  function include(day,kind,ids) {
    if (day<first || day>today) return;
    const bucket=dates[day] || (dates[day]={});
    bucket[kind]=[...new Set([...(bucket[kind] || []),...ids])].sort().slice(0,10);
  }
  for (const source of [a,b]) for (const [day,groups] of Object.entries(source)) {
    for (const [kind,ids] of Object.entries(groups)) include(day,kind,ids);
  }
  for (const h of history) {
    if (!h.at || !h.event) continue;
    const day=new Date(h.at+8*3600000).toISOString().slice(0,10);
    include(day,h.review || /^(raid|campaign)-/.test(h.event)?'extra':'mc',h.correct?[h.event]:[]);
  }
  return dates;
}

function activityGrid(records,name,learning,today=hkDay()) {
  const local=activityDays(learning.activity,{},learning.history,today);
  const scores={};
  for (const row of getStudentRecords(records,name)) {
    const date=extractRecordDateStr(row), result=parseScoreTotal(row);
    if (date && result) scores[date]=(scores[date] || 0)+result.score;
  }
  return Array.from({length:30},(_,i)=>{
    const date=new Date(Date.parse(today)-(29-i)*REVIEW_DAY).toISOString().slice(0,10);
    const entry=local[date];
    const correct=Math.max(scores[date] || 0,learning.merits?.mc?.[date] || 0,entry?.mc?.length || 0)+(entry?.extra?.length || 0);
    return {date,tone:correct>=10?'green':entry || scores[date]!=null || correct?'yellow':'red'};
  });
}

function mergeCampaign(...sources) {
  const stars={};
  for (const source of sources) for (const [level,n] of Object.entries(source?.stars||{})) {
    if (/^([1-9]\d?|100)$/.test(level) && [1,2,3].includes(n)) stars[level]=Math.max(stars[level]||0,n);
  }
  let cleared=0;
  while (stars[cleared+1]) cleared++;
  return {cleared,stars,totalStars:Object.values(stars).reduce((a,b)=>a+b,0)};
}

function campaignMerits(campaign) {
  return {formVersion:2,forms:Object.keys(campaign.stars).map(n=>Number(n)-1)};
}

function mergeMerits(a={},b={}) {
  const mc={...a.mc};
  for (const [date,n] of Object.entries(b.mc || {})) mc[date]=Math.max(mc[date] || 0,n);
  const peak=k=>Math.max(a[k] || 0,b[k] || 0);
  return {mc,
    recovered:[...new Set([...(a.recovered || []),...(b.recovered || [])])].sort().slice(0,100),
    mastered:[...new Set([...(a.mastered || []),...(b.mastered || [])])],
    streak:peak('streak'),bond:peak('bond'),wins:peak('wins'),peak:peak('peak'),total:peak('total'),
    formVersion:2,
    legacyForms:[...new Set([a,b].flatMap(x=>x.formVersion===2?x.legacyForms||[]:x.forms||[]))],
    forms:[...new Set([a,b].flatMap(x=>x.formVersion===2?x.forms||[]:[]))]};
}

function learningMerits(records,name,pool,book,history,streak) {
  const mc={};
  for (const row of getStudentRecords(records,name)) {
    const score=parseScoreTotal(row)?.score;
    const date=extractRecordDateStr(row);
    if (date && score) mc[date]=(mc[date] || 0)+score;
  }
  const mastered=[];
  if (pool.length && history?.length && book) {
    const {chapters}=conceptIndex(pool,history,book);
    for (const chapter of chapters.values()) for (const t of chapter.topics) {
      if (conceptLevel(t)==='已掌握') mastered.push(t.key);
    }
  }
  return {mc,mastered,streak};
}

function raidLearning(data,board,byId) {
  const events=new Map((data.history || []).map(h=>[h.event,h]));
  const learned=new Set(data.learned || []);
  let changed=false;
  for (const row of board.attempts || []) {
    const event='raid-'+board.day+'-'+row.turn;
    if (events.has(event)) continue;
    const q=byId.get(row.id);
    const concept=q && questionConcept(q).key;
    if (concept && row.correct) learned.add(concept);
    events.set(event,{event,at:row.at,id:row.id,category:q?.category ? normalizeCategoryName(q.category) : q?.category,correct:row.correct});
    changed=true;
  }
  const merits=mergeMerits(data.merits,{...board.journal,peak:Math.max(board.damage,board.journal?.peak || 0)});
  if (!changed && JSON.stringify(merits)===JSON.stringify(data.merits)) return null;
  return {merits,activity:activityDays(data.activity,{},[...events.values()]),learned:[...learned],history:[...events.values()].sort((a,b)=>a.at-b.at).slice(-150)};
}

function achievementStats(merits={},xp=0) {
  return {...merits, xp, dna:Number(merits.mastered?.includes('26.1') || false),
    cells:Number(merits.mastered?.includes('2.1') || false), mc:Object.values(merits.mc || {}).reduce((n,v)=>n+v,0),
    concepts:merits.mastered?.length || 0, forms:(merits.forms?.length || 0)+(merits.legacyForms?.length || 0),
    recovered:merits.recovered?.length || 0};
}

function titleCollection(merits,xp,level,selected) {
  const stats=achievementStats(merits,xp);
  const entries=ACHIEVEMENT_TIERS.map(([id,name,key,target,goal])=>
    ({id,name,target,goal,value:stats[key] || 0,group:'成就'}));
  for (const {min,name} of [...LEVEL_TITLES].reverse()) {
    entries.push({id:'lv-'+min,name,value:level,target:min,goal:'等級',group:'等級'});
  }
  const available=entries.filter(t=>t.value>=t.target);
  const chosen=available.find(t=>t.id===selected);
  const active=chosen || available[available.length-1];
  return {entries,active,auto:!chosen,count:available.length};
}

// All 31 pets follow one of three lines. Old affinity milestones remain
// alternative ways to unlock the first four looks for that particular pet.
function companionForm(art,peak,merits,choice) {
  const route=/^(otter|penguin|snake|sora|yuki|ramune|polarbear|platypus|capybara)/.test(art)?'tide':
    /^(dog|hamster|rabbit|mikan|kinako|anzu|kangaroo|koala|squirrel|sloth)/.test(art)?'leaf':'star';
  const stats=achievementStats(merits);
  const [line,goal,value,target]={
    leaf:['森林','連續完成每日計劃',stats.streak,7],
    tide:['潮汐','曾掌握概念',stats.concepts,20],
    star:['星空','有貢獻嘅討伐勝場',stats.wins,3]
  }[route];
  const stages=[
    ['幼年','領養寵物',1,1,0],
    ['成長期','MC 答啱',stats.mc,100,20],
    ['成熟期','曾掌握概念',stats.concepts,10,50],
    ['進化期','MC 答啱',stats.mc,500,100],
    [line+'守護者',goal,value || 0,target]
  ];
  let level=0;
  const steps=stages.map(([name,goal,value,target,bond],index)=>{
    if (index===level && (value>=target || (bond!=null && peak>=bond))) level++;
    return {name,goal,value,target,bond,unlocked:level>index};
  });
  const equipped=Number.isInteger(choice) && choice>0 && choice<=level ? choice : level;
  return {line,route,steps,level,equipped,title:steps[equipped-1].name,next:steps[level]};
}

function mergeLearning(local, remote) {
  const rows = new Map();
  for (const h of [...(remote.history || []), ...(local.history || [])]) {
    const normalized = h?.category ? {...h, category: normalizeCategoryName(h.category)} : h;
    rows.set(normalized.event || JSON.stringify(normalized), normalized);
  }
  const newest = (local.updated || 0) >= (remote.updated || 0) ? local : remote;
  const draft = (local.draftAt || 0) >= (remote.draftAt || 0) ? local : remote;
  const daily = (local.day || '') >= (remote.day || '') ? local : remote;
  const plans = [local.fixed, remote.fixed].filter(Boolean)
    .sort((a,b) => b.date.localeCompare(a.date) || a.created - b.created);
  const follow = new Map();
  for (const item of [...(remote.follow || []), ...(local.follow || [])]) {
    if (!follow.has(item.id) || follow.get(item.id).at < item.at) follow.set(item.id, item);
  }
  const room = {...remote.room};
  for (const [slot,item] of Object.entries(local.room || {})) {
    if (!room[slot] || item.at >= room[slot].at) room[slot] = item;
  }
  return {...newest, campaign:mergeCampaign(local.campaign,remote.campaign), activity:activityDays(local.activity,remote.activity,[...rows.values()]), merits:mergeMerits(local.merits,remote.merits), room, learned:[...new Set([...(remote.learned || []), ...(local.learned || [])])],
    fixed:plans[0], draft:draft.draft, draftAt:draft.draftAt,
    day:daily.day, streak:daily.streak, last:daily.last,
    decorations:[...new Set([...(remote.decorations || []), ...(local.decorations || [])].map(normalizeCategoryName).filter(Boolean))].slice(-30),
    history:[...rows.values()].sort((a,b) => (a.at || 0)-(b.at || 0)).slice(-150),
    follow:[...follow.values()].sort((a,b) => b.at-a.at).slice(0,300)};
}

function freezePlan(pool, book, saved, date, now) {
  const available = deduplicateQuestions(pool.filter(isQuestionComplete));
  const byId = new Map(available.map(q => [getQuestionId(q), q]));
  const dueAgain = (saved.follow || []).filter(item => item.due && item.due <= now).sort((a,b) => a.due-b.due);
  const sourceIds = new Set(dueAgain.map(item => item.id));
  const seen = new Set((saved.history || []).map(row => row.id));
  const retests = {};
  const used = new Set();
  const priority = [];
  for (const item of dueAgain) {
    if (priority.length === 5) break;
    const original = byId.get(item.id);
    if (!original) continue;
    const concept = questionConcept(original).key;
    const candidates = concept ? available.filter(q => {
      const id = getQuestionId(q);
      return !sourceIds.has(id) && !used.has(id) && !book[id] && questionConcept(q).key === concept;
    }) : [];
    const candidate = candidates.find(q => !seen.has(getQuestionId(q))) || candidates[0] || original;
    const id = getQuestionId(candidate);
    used.add(id);
    priority.push(candidate);
    if (id !== item.id) retests[id] = {id:item.id, at:item.at};
  }
  const rest = available.filter(q => !used.has(getQuestionId(q)) && !sourceIds.has(getQuestionId(q)));
  const mix = buildDailyPlan(shuffleArray(rest), book, saved.history || [], now, 10 - priority.length);
  const ids = [...priority, ...mix.questions].slice(0,10).map(getQuestionId);
  const due = ids.filter(id => used.has(id) || book[id]).length;
  const follow = priority.length;
  return {date, created:now, ids, retests, challenge:mix.challenge.map(getQuestionId), due, follow,
    weak:mix.weak, confirm:mix.confirm};
}

// Capped sets preserve milestones when the rolling 150-answer history expires.
// Only the verified study account owns the sets. The village receives counts.
function practiceSiteWork(owner, local, remote, history=[], today=hkDay(), tags=typeof mistbudSkills==='undefined'?{}:mistbudSkills) {
  const graded=[];
  const codes = {
    lab:[2,3,11], bakery:[4,5,6,21,'E3'], vines:[9,10,12,20],
    rest:[7,8,15,16,17,18,'E1'], nursery:[13,14,25], press:[26,27,'E4'],
    bay:[19,28,29,30,'E2'], wash:[22,23,24]
  };
  const sites=Object.keys(codes);
  const group=new Map(sites.flatMap(site=>codes[site].map(code=>[String(code),site])));
  const week=practiceWeek(today);
  const work={owner, today, attempts:[], days:[], sites:{},week,weekEvents:[],revisitDays:[]};
  const eventKey=id=>typeof id==='string' && /^[^:]{1,100}:\d{1,6}$/.test(id) && !/^(raid|campaign)-/.test(id);
  const validDate=d=>typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) && d<=today &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  // Retain one date per question until the sixth review day. When two
  // devices both report a first encounter, the later day is a revisit.
  const firstSeen=new Map();
  function encounter(id,date) {
    if (typeof id!=='string' && typeof id!=='number') return;
    const key=String(id).trim();
    if (!key || key.length>120) return;
    const first=firstSeen.get(key);
    if (first && first!==date) work.revisitDays.push(first>date?first:date);
    if (!first || date<first) firstSeen.set(key,date);
  }
  for (const source of [local,remote]) {
    if (!source || source.owner!==owner) continue;
    if (Array.isArray(source.days)) work.days.push(...source.days.filter(validDate));
    if (source.today===today && Array.isArray(source.attempts)) work.attempts.push(...source.attempts.filter(eventKey));
    if (source.week===week && Array.isArray(source.weekEvents)) work.weekEvents.push(...source.weekEvents.filter(eventKey));
    if (Array.isArray(source.revisitDays)) work.revisitDays.push(...source.revisitDays.filter(validDate));
    for (const [date,ids] of Object.entries(source.firstPractice||{})) {
      if (validDate(date) && Array.isArray(ids)) for (const id of ids) encounter(id,date);
    }
    for (const site of sites) {
      const ids=source.sites?.[site];
      if (Array.isArray(ids)) (work.sites[site]??=[]).push(...ids.filter(eventKey));
    }
  }
  for (const h of history) {
    if (!eventKey(h?.event) || typeof h.correct!=='boolean' || h.invalid || h.skipped ||
        !Number.isSafeInteger(h.at) || h.at<=0 || h.at>8640000000000000-28800000) continue;
    const date=new Date(h.at+28800000).toISOString().slice(0,10);
    if (!validDate(date)) continue;
    work.days.push(date);
    if (date===today) work.attempts.push(h.event);
    if (date>=week) work.weekEvents.push(h.event);
    if (h.review===true) work.revisitDays.push(date);
    encounter(h.id,date);
    const tag=/^(?:Ch\.\s*(\d+)|(E\d+))(?=\s|$)/i.exec(String(h.category||'').trim());
    const site=tag && group.get((tag[1]||tag[2]).toUpperCase());
    if (site) {
      (work.sites[site]??=[]).push(h.event);
      graded.push([h,site,(tag[1]||tag[2]).toUpperCase(),date]);
    }
  }
  const cap=(ids,n)=>[...new Set(ids)].sort().slice(0,n);
  work.attempts=cap(work.attempts,10);
  work.days=cap(work.days,10);
  work.weekEvents=cap(work.weekEvents,3);
  work.revisitDays=cap(work.revisitDays,6);
  if (work.revisitDays.length<6) {
    work.firstPractice={};
    for (const [id,date] of [...firstSeen].sort(([a],[b])=>a<b?-1:a>b?1:0)) (work.firstPractice[date]??=[]).push(id);
  }
  for (const site of Object.keys(work.sites)) work.sites[site]=cap(work.sites[site],20);
  work.proof=practiceProof([local,remote].filter(src=>src?.owner===owner).map(src=>src.proof),graded,today,validDate,tags);
  return work;
}

// Merge only bounded, independently verifiable facts. Keep actual question
// keys in StudyProgress. Only counts, milestones and concept summaries leave it.
function practiceProof(sources, rows, today, validDate, tags) {
  const day=86400000;
  const limit=Date.parse(today+'T16:00:00Z');
  const time=t=>Number.isSafeInteger(t)&&t>0&&t<limit;
  const proof={coverage:2,wins:{},dates:{},topics:{},schedule:{},leaves:[],repair:[],errors:{},nights:[]};
  const aliases=typeof mistbudEquivalents==='undefined'?{}:mistbudEquivalents;
  const distinct=k=>Object.hasOwn(aliases,k)?aliases[k]:k;
  const known=new Set(Object.values(tags));
  const successes=new Map();
  const keyOK=k=>typeof k==='string'&&/^[a-z0-9]{2,24}$/.test(k);
  const earlier=(a,b)=>a?Math.min(a,b):b;
  function win(site,key,date,chapter) {
    if(!keyOK(key)||!validDate(date)||!/^([0-9]{1,2}|E[1-4])$/.test(chapter))return;
    key=distinct(key);
    const wins=(proof.wins[site]??={});
    if(!wins[key]||date<wins[key][0])wins[key]=[date,chapter];
  }
  // A separate first and last success preserves the evidence of a later
  // retrieval when two devices complete the same topic while disconnected.
  function topic(skill,key,first,last,miss) {
    if(!keyOK(key)||!known.has(skill))return;
    key=distinct(key);
    const record=(proof.topics[skill]??={});
    const marks=(record[key]??=[0,0,0]);
    if(time(first))marks[0]=earlier(marks[0],first);
    if(time(last))marks[1]=Math.max(marks[1],last);
    if(time(miss))marks[2]=Math.max(marks[2],miss);
    if(!successes.has(skill))successes.set(skill,new Set());
    for(const at of [first,last])if(time(at))successes.get(skill).add(at);
  }
  function correction(key,wrong,right){
    if(!keyOK(key))return;
    key=distinct(key);
    const pair=(proof.errors[key]??=[0,0]);
    if(time(wrong))pair[0]=earlier(pair[0],wrong);
    if(time(right))pair[1]=Math.max(pair[1],right);
  }
  for(const source of sources){
    if(!source)continue;
    for(const [site,wins] of Object.entries(source.wins||{})){
      if(!['lab','bakery','vines','rest','nursery','press','bay','wash'].includes(site))continue;
      for(const [k,pair] of Object.entries(wins||{}))if(Array.isArray(pair))win(site,k,...pair);
    }
    for(const [code,dates] of Object.entries(source.dates||{}))if(/^([0-9]{1,2}|E[1-4])$/.test(code)&&Array.isArray(dates))
      (proof.dates[code]??=[]).push(...dates.filter(validDate));
    for(const [skill,set] of Object.entries(source.topics||{}))for(const [key,pair] of Object.entries(set||{}))
      if(Array.isArray(pair))topic(skill,key,...pair);
    for(const [skill,dates] of Object.entries(source.schedule||{}))if(known.has(skill)&&Array.isArray(dates)){
      if(!successes.has(skill))successes.set(skill,new Set());
      for(const at of dates)if(time(at))successes.get(skill).add(at);
    }
    for(const name of ['leaves','repair'])if(Array.isArray(source[name]))
      proof[name].push(...source[name].filter(keyOK).map(distinct));
    if(Array.isArray(source.nights))proof.nights.push(...source.nights.filter(validDate));
    for(const [k,pair] of Object.entries(source.errors||{}))if(Array.isArray(pair))correction(k,...pair);
  }
  for(const [h,site,code,date] of rows){
    if(!h.id||!site||!time(h.at))continue;
    const key=keyOK(h.studyKey)?h.studyKey:practiceKey(String(h.id));
    const independent=h.correct&&!h.assisted&&!['guess','unsure'].includes(h.confidence);
    if(independent){
      win(site,key,date,code);
      (proof.dates[code]??=[]).push(date);
    }
    if(independent&&code==='20')proof.leaves.push(distinct(key));
    if(!h.correct||independent)correction(key,h.correct?0:h.at,independent?h.at:0);
    if(Object.hasOwn(tags,h.id))topic(tags[h.id],key,independent?h.at:0,independent?h.at:0,independent?0:h.at);
  }
  for(const [site,wins] of Object.entries(proof.wins)){
    proof.wins[site]=Object.fromEntries(Object.entries(wins).sort(([k,a],[j,b])=>a[0].localeCompare(b[0])||k.localeCompare(j)).slice(0,5));
  }
  for(const [code,dates] of Object.entries(proof.dates))proof.dates[code]=[...new Set(dates)].sort().slice(-3);
  for(const [key,[wrong,right]] of Object.entries(proof.errors)){
    if(wrong&&right>=wrong+day)proof.repair.push(key);
  }
  // Preserve matches for opposite-order delivery, without tracking every
  // question forever after all three corrections are complete.
  for(const k of ['repair','leaves'])proof[k]=[...new Set(proof[k])].sort().slice(0,3);
  proof.errors=proof.repair.length===3?{}:Object.fromEntries(Object.entries(proof.errors)
    .sort(([ka,a],[kb,b])=>Number(!!b[0])-Number(!!a[0])||Math.max(...b)-Math.max(...a)||ka.localeCompare(kb)).slice(0,90));
  // An early retry must neither earn another patrol nor postpone the due date.
  for(const [skill,dates] of successes){
    const anchors=[];
    for(const at of [...dates].sort((a,b)=>a-b)){
      const n=anchors.length;
      if(n&&at<anchors[n-1]+[0,1,3,7,7][n]*day)continue;
      if(n)proof.nights.push(new Date(at+28800000).toISOString().slice(0,10));
      if(n===4)anchors.pop();
      anchors.push(at);
    }
    if(anchors.length)proof.schedule[skill]=anchors;
  }
  proof.nights=[...new Set(proof.nights)].sort().slice(0,3);
  return proof;
}

// Compact content key for equality only. The platform's canonical fingerprint
// ignores option order. Never send question text or these keys to the game.
function practiceKey(text) {
  let a=2166136261,b=5381;
  for(let i=0;i<text.length;i++){
    const code=text.charCodeAt(i);
    a=Math.imul(a^code,16777619);
    b=Math.imul(b,33)^code;
  }
  return 'q'+(a>>>0).toString(36)+'z'+(b>>>0).toString(36);
}

// hkDay already returns a Hong Kong calendar date. Use UTC arithmetic on
// that date so the user's device timezone never changes the Monday boundary.
function practiceWeek(today) {
  const d=new Date(today);
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
  return d.toISOString().slice(0,10);
}

function useDailyLearning(userName, pool, book, screen, ready, source) {
  const key = 'bio_learning_v1:' + (userName || 'guest');
  const cloud = !!userName && userName !== '訪客 (未登入)';
  const release = typeof __MISTBUD_RELEASE__ !== 'undefined' && __MISTBUD_RELEASE__ && cloud;
  const preview = release || (typeof __MISTBUD_PREVIEW__ !== 'undefined' && __MISTBUD_PREVIEW__ && cloud && isTeacher(userName));
  const [, refresh] = useState(0);
  const state = useMemo(() => {
    const {pending, ...data} = readLearning(key);
    return {data, pending, ready:!cloud, revision:null};
  }, [key, cloud]);
  const byId = useMemo(() => new Map(pool.map(q => [getQuestionId(q), q])), [pool]);
  if(preview)state.previewQuestions=byId;
  const publish = useCallback(() => {
    try {
      localStorage.setItem(key, JSON.stringify({...state.data, pending:state.pending}));
      state.storageError = false;
    } catch { state.storageError = true; }
    refresh(n => n+1);
  }, [state, key]);

  useEffect(() => {
    if (!cloud) return;
    let closed = false, running = false, timer, opening;
    const schedule = (ms = 750) => {
      clearTimeout(timer);
      timer = setTimeout(sync, ms);
    };
    async function sync() {
      if (closed || running || !navigator.onLine || !accountCredential_(userName)) return;
      running = true;
      const credential=preview && accountCredential_(userName);
      if (preview && state.credential!==credential) state.revision=null;
      const snapshot = state.pending && state.revision !== null ? state.data : null;
      try {
        const payload={action:'study_progress', revision:state.revision, snapshot};
        if (release) payload.villageRelease=true;
        else if (preview) payload.previewStudy=true;
        const response = await postCheckedMainApi_(payload);
        if (closed || !Number.isInteger(response.revision)) return;
        if (preview && credential!==accountCredential_(userName)) { schedule(0); return; }
        if (release) {
          state.villageGate=response.gate?.state || 'unverified';
          clearTimeout(opening);
          if (state.villageGate==='soon' && Number.isFinite(response.gate.remaining)) {
            // Server-relative delay, even when the device clock is wrong.
            opening=setTimeout(()=>schedule(0),Math.min(86400000,Math.max(500,response.gate.remaining+100)));
          }
        }
        if (preview) {
          // If access changed during a write, first fetch the newly permitted
          // view. A write acknowledgement has no history to restore.
          if (response.owner!==state.owner && (response.owner || state.owner) && !response.snapshot) {
            state.revision=null;
            schedule(0);
            return;
          }
          // The original platform cache is keyed by display name. Quarantine a
          // different verified owner's unsent changes before merging any rows.
          const previous=state.data.siteWork?.owner;
          if (previous && previous!==response.owner) {
            if (state.pending) localStorage.setItem(key+'.pending.'+previous,JSON.stringify({...state.data,pending:true}));
            const {pending,...data}=response.owner ? readLearning(key+'.pending.'+response.owner) : {};
            state.data=data;
            state.pending=!!pending;
          } else if (!previous && response.owner) {
            const {pending,...held}=readLearning(key+'.pending.'+response.owner);
            if (pending && held.siteWork?.owner===response.owner) {
              state.data={...mergeLearning(held,state.data),siteWork:held.siteWork};
              state.pending=true;
            }
          }
          state.credential=credential;
          state.owner=response.owner||null;
          if (!state.owner) state.waiting=null;
        }
        state.revision = response.revision;
        if (response.snapshot) {
          const merged=mergeLearning(state.data, response.snapshot);
          if (preview && response.owner) {
            const remote=response.snapshot, local=state.data.siteWork;
            // Backfill only from this account's authenticated school history.
            const previousProof=remote.siteWork?.proof;
            const history=previousProof?.coverage===2 ? [] : (remote.history||[]).filter(h=>
              !previousProof || (typeof mistbudSkills!=='undefined'&&Object.hasOwn(mistbudSkills,h?.id)&&h.studyKey)
            ).map(h=>{
              if(!h?.id||h.studyKey)return h;
              const fp=typeof getQuestionFingerprint==='function'&&getQuestionFingerprint(state.previewQuestions.get(h.id));
              return fp?{...h,studyKey:practiceKey(fp)}:h;
            });
            merged.siteWork=practiceSiteWork(state.owner,local,remote.siteWork,[...history,...(state.waiting||[])]);
            state.waiting=null;
            if (JSON.stringify(merged.siteWork)!==JSON.stringify(remote.siteWork) &&
                (merged.siteWork.days.length || remote.siteWork)) state.pending=true;
          }
          state.data = merged;
          if (!state.revision && state.data.history?.length) state.pending = true;
        } else if (snapshot === state.data) {
          state.pending = false;
          if (preview && state.owner) localStorage.removeItem(key+'.pending.'+state.owner);
        }
        if (state.pending) schedule(250);
      } catch { if (release && !state.villageGate) state.villageGate='offline'; }
      finally {
        running = false;
        if (!closed) { state.ready = true; publish(); }
      }
    }
    state.schedule = schedule;
    const refreshGate=()=>schedule(0);
    if(release){
      window.addEventListener('mistbud-recheck',refreshGate);
      window.addEventListener('app-session-ready',refreshGate);
    }
    const fallback = setTimeout(() => { state.timeout = true; state.ready = true; refresh(n => n+1); }, 4500);
    const retry = setInterval(() => { if (state.pending || state.revision === null) sync(); }, 15000);
    const onHide = () => { if (document.hidden && state.pending) sync(); };
    window.addEventListener('online', sync);
    window.addEventListener('focus', sync);
    window.addEventListener('google-authenticated', sync);
    document.addEventListener('visibilitychange', onHide);
    sync();
    return () => {
      closed = true;
      clearTimeout(opening);
      if(release){
        window.removeEventListener('mistbud-recheck',refreshGate);
        window.removeEventListener('app-session-ready',refreshGate);
      }
      clearTimeout(fallback);
      clearTimeout(timer);
      clearInterval(retry);
      window.removeEventListener('online', sync);
      window.removeEventListener('focus', sync);
      window.removeEventListener('google-authenticated', sync);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [state, publish, cloud, userName, preview, release, key]);

  const save = useCallback((patch, urgent) => {
    state.data = {...state.data, ...patch};
    state.pending = cloud;
    publish();
    state.schedule?.(urgent ? 0 : 750);
  }, [state, cloud, publish]);
  const saveCampaign=useCallback(progress=>{
    const campaign=mergeCampaign(state.data.campaign,progress);
    save({campaign,merits:mergeMerits(state.data.merits,campaignMerits(campaign))},true);
  },[state,save]);
  useEffect(()=>{
    if (!cloud || !accountCredential_(userName)) return;
    for (const guest of ['guest','訪客 (未登入)']) {
      const guestKey='bio_learning_v1:'+guest;
      const local=readLearning(guestKey);
      if (!local.campaign?.totalStars) continue;
      saveCampaign(local.campaign);
      if (!state.storageError) {
        delete local.campaign;
        try {localStorage.setItem(guestKey,JSON.stringify(local));} catch {}
      }
    }
  },[cloud,state,state.ready,userName,saveCampaign]);
  const checkpoint = useCallback(draft => {
    save({draft, draftAt:Date.now()}, !draft);
  }, [save]);
  const today = hkDay();
  useEffect(() => {
    if (screen !== 'start') return;
    const timer = setInterval(() => refresh(n => n+1), 60000);
    return () => clearInterval(timer);
  }, [screen]);
  const saved = state.data;
  const fixed = saved.fixed;
  useEffect(() => {
    if (!userName || screen !== 'start' || pool.length === 0 || !state.ready ||
        (!ready && cloud && navigator.onLine && !state.pending && !state.timeout) ||
        fixed?.date === today) return;
    // A fast home response may arrive one render before the cloud wrong book.
    const mergedBook = !Object.keys(book).length && ready?.wrongBook ? ready.wrongBook : book;
    const next = freezePlan(pool, mergedBook, state.data, today, Date.now());
    if (next.ids.length) save({fixed:next});
  }, [userName, screen, ready, cloud, pool, book, state, state.ready, state.timeout, fixed, today, save]);
  const plan = useMemo(() => {
    if (screen !== 'start') return null;
    const valid = fixed?.date === today;
    const questions = valid ? fixed.ids.map(id => byId.get(id)) : [];
    const complete = questions.every(Boolean);
    return {...fixed, questions:complete ? questions : [], missing:!complete,
      challenge:valid ? fixed.challenge.map(id => byId.get(id)).filter(Boolean) : [],
      done:saved.day === today, last:saved.last, streak:saved.streak || 0,
      source, pending:state.pending, storageError:state.storageError, draft:saved.draft};
  }, [screen, today, fixed, byId, saved, source, state.pending, state.storageError]);
  const record = useCallback((rows, daily, run = crypto.randomUUID(), review=false) => {
    const now = Date.now();
    const saved = {...state.data, updated:now};
    const answers = rows.filter(r => !r.skipped);
    const follow = new Map((saved.follow || []).map(item => [item.id,item]));
    const learned = new Set(saved.learned || []);
    const history = answers.map((r,i) => {
      const concept = questionConcept(r.detail).key;
      if (concept && r.isCorrect) learned.add(concept);
      const id = getQuestionId(r.detail);
      const needsReview = !r.isCorrect || ['guess','unsure'].includes(r.confidence);
      const retest = daily ? saved.fixed?.retests?.[id] : null;
      const source = retest && follow.get(retest.id);
      if (source?.due && source.due <= now && source.at === retest.at) {
        follow.set(source.id, {id:source.id, at:now, due:0});
      }
      const previous = follow.get(id);
      if (needsReview || (previous?.due && previous.due <= now)) {
        follow.set(id, {id, at:now, due:needsReview ? Date.parse(hkDay() + "T00:00:00+08:00") + 7 * REVIEW_DAY : 0});
      }
      const category = r.detail.category ? normalizeCategoryName(r.detail.category) : r.detail.category;
      const item={review,event:run + ':' + i, at:now, id, category, correct:r.isCorrect, confidence:r.confidence};
      if(preview && (!release || state.owner)){
        const fp=typeof getQuestionFingerprint==='function'&&getQuestionFingerprint(r.detail);
        if(fp)item.studyKey=practiceKey(fp);
        if(r.assisted)item.assisted=true;
      }
      return item;
    });
    saved.activity=activityDays(saved.activity,{},history);
    if (preview) {
      if (state.owner) saved.siteWork=practiceSiteWork(state.owner,saved.siteWork,null,history);
      else if (!state.credential) state.waiting=(state.waiting||[]).concat(history);
    }
    saved.learned = [...learned];
    saved.follow = Array.from(follow.values()).sort((a,b) => b.at-a.at).slice(0,300);
    if (answers.length) {
      const wins = answers.filter(r => r.isCorrect).length;
      saved.encouragement = wins === answers.length ? '全對！一齊挑戰下一章啦。' :
        '今次答啱 ' + wins + ' 題，一齊重溫 ' + (normalizeCategoryName(answers.find(r => !r.isCorrect)?.detail.category) || '錯題') + ' 啦！';
      const chapters = new Set((saved.decorations || []).map(normalizeCategoryName).filter(Boolean));
      for (const category of new Set(history.map(h => h.category).filter(Boolean))) {
        const group = history.filter(h => h.category === category);
        if (group.length >= 3 && group.every(h => h.correct)) chapters.add(category);
      }
      saved.decorations = [...chapters].slice(-30);
    }
    const events = new Map(history.map(h => [h.event,h]));
    saved.history = [...(saved.history || []).filter(h => !events.has(h.event)), ...history].slice(-150);
    if (daily && answers.length && answers.length === rows.length) {
      const today = hkDay();
      if (saved.day !== today) {
        saved.streak = Date.parse(today) - Date.parse(saved.day) === REVIEW_DAY ? (saved.streak || 0) + 1 : 1;
        saved.day = today;
      }
      saved.last = answers.filter(r => r.isCorrect).length + '/' + answers.length;
    }
    save(saved, true);
  }, [state, save, preview]);
  const decorate = useCallback((slot,value) => {
    save({room:{...state.data.room,[slot]:{at:Date.now(),value}}});
  }, [state,save]);
  const addMerits=useCallback(next=>{
    const merits=mergeMerits(state.data.merits,next);
    if (JSON.stringify(merits)!==JSON.stringify(state.data.merits)) save({merits});
  },[state,save]);
  useEffect(()=>{
    if (!cloud || !state.ready || screen!=='start' || !ready?.users) return;
    addMerits(learningMerits(ready.records,userName,pool,ready.wrongBook || book,saved.history,saved.streak));
  },[cloud,state.ready,screen,ready,userName,pool,book,saved.history,saved.streak,addMerits]);
  const recordRaid=useCallback(board=>{
    const patch=raidLearning(state.data,board,byId);
    if (patch) save(patch);
  },[state,byId,save]);
  return {plan, saveCampaign, record, checkpoint, addMerits, recordRaid, byId, follow:saved.follow, decorate,
    learning:{campaign:saved.campaign||mergeCampaign(), activity:saved.activity, merits:mergeMerits(saved.merits), history:saved.history, learned:saved.learned, room:saved.room, decorations:saved.decorations,
      ...(preview && {siteWork:saved.siteWork,villageGate:state.villageGate,
        practiceReady:!!state.owner && state.credential===accountCredential_(userName) && (!saved.siteWork || saved.siteWork.owner===state.owner)}),
      pending:state.pending, storageError:state.storageError, draft:saved.draft}};

}

function DailyRewardNotice({status}) {
  const message = {
    paid:'已入帳：每日獎勵 60 金幣及 1 份寵物糧。',
    'already-paid':'今日嘅每日獎勵已入帳，每日派一次。',
    pending:'每日獎勵待同步，連線後會自動確認。',
    rejected:'今次成績未獲接納，未能發放每日獎勵。',
    ineligible:'答晒計劃內所有有效題目並成功同步，先可以獲得每日獎勵。',
    expired:'呢次提交嘅獎勵確認已跨日，請查看帳戶紀錄。',
    unavailable:'成績已同步，暫時未能確認每日獎勵有冇入帳。'
  }[status];
  return message ? <p role="status">{message}</p> : null;
}

function DailyLearningCard({plan, start, resume, discard, study, toggle, signedIn, pet, claimExtra, challenge, refresh, rewardStatus}) {
  const [claimStatus, setClaimStatus] = useState({});
  const [claimBusy, setClaimBusy] = useState('');
  const [claimedMap, setClaimedMap] = useState({});
  async function claimChallenge(questId, rewardCoins) {
    if (claimBusy) return;
    setClaimBusy(questId);
    try {
      const result = await claimExtra(questId);
      const ok = result.result === 'success' || !!result.duplicate;
      if (ok) setClaimedMap(prev => ({ ...prev, [questId]: true }));
      setClaimStatus(prev => ({
        ...prev,
        [questId]: result.result === 'success' ? `已領取 ${rewardCoins} 金幣及 100 XP` : result.message || '暫時未能領取'
      }));
    } catch {
      setClaimStatus(prev => ({ ...prev, [questId]: '未能連線，請稍後再試' }));
    } finally {
      setClaimBusy('');
    }
  }
  if (!plan) return null;
  const {questions, due, weak, confirm = 0, done, streak, last} = plan;
  const todayChallenge = challenge?.day === hkDay() ? challenge : null;
  const serverClaimed = todayChallenge?.quests || { quest_60q: Boolean(todayChallenge?.claimed) };
  const questRows = [
    {
      id: 'quest_60q',
      label: '今日完成 60 題',
      progress: todayChallenge ? `${Math.min(todayChallenge.completedQuestions || 0, 60)}/60` : '0/60',
      ready: (todayChallenge?.completedQuestions || 0) >= 60,
      reward: 30
    },
    {
      id: 'quest_perfect',
      label: '任一測驗達 100% 正確率',
      progress: todayChallenge?.hadPerfect ? '1/1' : '0/1',
      ready: Boolean(todayChallenge?.hadPerfect),
      reward: 50
    },
    {
      id: 'quest_10wrong',
      label: '到期錯題重溫答對 5 題',
      progress: todayChallenge ? `${Math.min(todayChallenge.wrongReviewed || 0, 5)}/5` : '0/5',
      ready: (todayChallenge?.wrongReviewed || 0) >= 5,
      reward: 40
    }
  ];
  const claimableCount = questRows.filter(q => q.ready && !claimedMap[q.id] && !serverClaimed[q.id]).length;
  const count = questions.length;
  return <section className="bio-daily" data-draft={!!plan.draft} aria-label="今日計劃">
    {plan.source === 'saved' && <p className="ink-note" role="status">○ 使用上次儲存嘅題庫，部分圖片需連線。</p>}
    {plan.source === 'papers' && <p className="ink-note" role="status">○ 暫時只提供歷屆試題。</p>}
    {plan.storageError && <p className="ink-note" role="alert">裝置無法儲存進度，請保持連線。</p>}
    {plan.missing && <p className="ink-note">今日部分題目未載入，請連線更新題庫。</p>}
    {plan.draft && <section className="ink-resume" aria-label="未完成練習">
      <div><strong>{plan.draft.title || '未完成練習'}</strong>
        <p>已答 {plan.draft.answers.length}/{plan.draft.ids.length} 題<span> · {plan.pending ? '練習進度待同步' : signedIn ? '練習進度已同步' : '本機儲存'}</span></p></div>
      <button type="button" className="ink-primary" onClick={() => resume(false)}>繼續練習</button>
      <button type="button" onClick={() => resume(true)}>重新開始</button>
      <button type="button" onClick={discard}>放棄</button>
    </section>}
    <div className="bio-banner">
      <div className="bio-plan-title">
      <h1>{done ? '今日個人化溫習計劃已完成' : '今日個人化溫習計劃'}</h1>
      {signedIn && !done && <p>主要獎勵 · 今日首次答晒計劃內所有題目，同步後自動獲得 60 金幣及 1 份寵物糧。</p>}
      <div className="bio-duration"><StudyIcon name="clock"/>
        {count ? `約 ${Math.ceil(count * 0.8)} 分鐘` : plan.missing ? '待更新' : '正在準備題目…'}
        {done && ` · 連續 ${streak} 日 ${streak >= 7 ? '🏆' : ''}`}
      </div>
      </div>
      {done ? <details className="bio-plan-details">
        <summary>查看今日結果</summary>
        {last && <p>答啱 {last} 題 · 連續 {streak} 日</p>}
        <DailyRewardNotice status={rewardStatus} />
        {count > 0 && !plan.draft && <button type="button" onClick={() => start(questions)}>再練習 {count} 題</button>}
      </details> : count > 0 && <>
        <p>到期 {due} · 弱項 {weak}{confirm > 0 && ' · 待確認 '+confirm} · 綜合 {count-due-weak-confirm}{plan.follow > 0 && ' · 當中重測 '+plan.follow}</p>
        {!plan.draft && <div className="bio-banner-actions">
          {pet?.art && <span className="cat-preview-sprite bio-banner-pet" aria-hidden="true"
            style={{backgroundImage:`url("src/cat-room-art/${pet.art}.png?v=126")`}}/>}
          <button type="button" onClick={() => start(questions)}>開始 {count} 題 <StudyIcon name="arrow"/></button>
        </div>}
      </>}
    </div>
    <div className="bio-mode">
      <label><select aria-label="自主練習模式" value={study ? 'study' : 'quick'} onChange={e => toggle(e.target.value === 'study')}>
        <option value="study">學習模式</option><option value="quick">快速模式</option>
      </select><StudyIcon name="down"/></label>
      <small>{study ? '答錯或估中可睇詳解' : '自動跳到下一題'}<span> · 老師任務用快速模式</span>
        {signedIn && count > 0 && <span className="bio-reward">重溫到期題答對加親密度。</span>}
      </small>
    </div>
    {signedIn && <details className="bio-challenge">
      <summary>每日額外挑戰{todayChallenge ? ` · 今日已計入挑戰 ${todayChallenge.completedQuestions || 0} 題` : ''}{claimableCount > 0 ? ` · ${claimableCount} 項可領獎` : ''}</summary>
      <p>以下目標按今日已同步紀錄結算，各項獎勵每日可領一次（另加 100 XP）。</p>
      {!todayChallenge && <button type="button" onClick={() => refresh({fresh:true})}>刷新已同步進度</button>}
      <div className="bio-challenge-list">
        {questRows.map(q => {
          const isClaimed = Boolean(claimedMap[q.id] || serverClaimed[q.id]);
          const canClaim = q.ready && !isClaimed;
          return <div key={q.id} className="bio-challenge-row">
            <div><strong>{q.label}</strong><small>進度 {q.progress} · +{q.reward} 金幣 · +100 XP</small></div>
            {isClaimed ? <span>已領取</span> : canClaim ? (
              <button type="button" disabled={!!claimBusy} onClick={() => claimChallenge(q.id, q.reward)}>
                {claimBusy === q.id ? '確認中…' : '領取'}
              </button>
            ) : <small>未達標</small>}
            {claimStatus[q.id] && <span role="status">{claimStatus[q.id]}</span>}
          </div>;
        })}
      </div>
    </details>}
  </section>;
}

function confidenceLabel(row) {
  if (row.skipped || row.invalid) return '';
  if (row.confidence === 'sure' && !row.isCorrect) return '有把握但答錯';
  if (row.confidence === 'guess' && row.isCorrect) return '估中 · 再確認';
  return row.confidence === 'unsure' ? '未有把握' : '';
}

function chapterSettings(category) {
  const core = String(category).match(/Ch\.\s*(\d+)/i);
  if (core) return {enableCore:true, selectedChapters:[Number(core[1])], enableElective:false, selectedElectives:[]};
  const elective = String(category).match(/\bE[1-4]\b/i);
  return elective ? {enableCore:false, selectedChapters:[], enableElective:true, selectedElectives:[elective[0].toUpperCase()]} : null;
}

function similarPractice(results, pool) {
  const focus = results.filter(r => !r.skipped && (!r.isCorrect || confidenceLabel(r)))
    .sort((a,b) => Number(b.confidence === 'sure') - Number(a.confidence === 'sure'));
  const used = new Set(results.map(r => getQuestionFingerprint(r.detail)));
  const ids = new Set(results.map(r => getQuestionId(r.detail)));
  for (const key of new Set(focus.map(r=>questionConcept(r.detail).key).filter(Boolean))) {
    const choices = pool.filter(q=>questionConcept(q).key===key && !ids.has(getQuestionId(q)) &&
      !used.has(getQuestionFingerprint(q)) && isQuestionComplete(q));
    if (choices.length) return shuffleArray(deduplicateQuestions(choices)).slice(0,3);
  }
  for (const category of new Set(focus.map(r => normalizeCategoryName(r.detail.category)))) {
    const choices = pool.filter(q => normalizeCategoryName(q.category) === category && !ids.has(getQuestionId(q)) &&
      !used.has(getQuestionFingerprint(q)) && isQuestionComplete(q));
    if (choices.length) return shuffleArray(deduplicateQuestions(choices)).slice(0,3);
  }
  return [];
}

function ReviewActions({results, pool, onSimilar}) {
  const retry = useMemo(() => similarPractice(results, pool), [results, pool]);
  const focus = results.filter(r => !r.skipped && (!r.isCorrect || confidenceLabel(r)));
  if (!focus.length) return null;
  return <section className="ink-panel">
    <h3>重點重溫</h3>
    <p>有把握但答錯 {focus.filter(r => r.confidence === 'sure').length} 題 · 估中 {focus.filter(r => r.isCorrect && r.confidence === 'guess').length} 題</p>
    <p>{focus.length} 題需要再確認，完成計分或複習後，一週後會優先排入每日計劃。</p>
    {retry.length > 0 && <button type="button" className="ink-primary" onClick={() => onSimilar(retry)}>
      再練 {retry[0].category} 同類題 · {retry.length} 題
    </button>}
  </section>;
}

function monthActivity(records, month) {
  const days = {}, details = {};
  let correct = 0, total = 0;
  for (const row of records) {
    const date = extractRecordDateStr(row);
    const mark = parseScoreTotal(row);
    if (!date.startsWith(month + '-') || !mark) continue;
    const day = Number(date.slice(-2));
    days[day] = (days[day] || 0) + mark.total;
    const detail = details[day] ||= {correct:0, sessions:[]};
    detail.correct += mark.score;
    detail.sessions.push({...mark, scope:String(row[8] || ''), time:Number(row[4]) || 0});
    correct += mark.score;
    total += mark.total;
  }
  return {days, details, total, active:Object.keys(days).length, rate:total ? correct / total * 100 : null};
}

// A question due on both schedules on the same day needs only one review.
// Outstanding reviews carry over to today instead of appearing as past attempts.
function calendarReviews(book, follow, today) {
  const byDate = new Map();
  const add = (id, at) => {
    const due = at ? getHKDateString(new Date(Number(at))) : today;
    const date = due < today ? today : due;
    if (!byDate.has(date)) byDate.set(date, new Set());
    byDate.get(date).add(String(id));
  };
  for (const [id, entry] of Object.entries(book || {})) add(id, reviewDueAt(entry));
  for (const item of follow || []) if (item.due) add(item.id, item.due);
  return byDate;
}

function calendarMonth(month, offset = 0) {
  const [year, number] = month.split('-').map(Number);
  const start = new Date(Date.UTC(year, number - 1 + offset, 1));
  return {
    name:start.toISOString().slice(0,7),
    column:1 + (start.getUTCDay() + 6) % 7,
    length:new Date(Date.UTC(year, number + offset, 0)).getUTCDate()
  };
}

function calendarDayTone(date, today, earliest, detail, learning, localActivity) {
  if (date < earliest || date > today) return '';
  const entry = localActivity?.[date];
  const correct = Math.max(detail?.correct || 0, learning?.merits?.mc?.[date] || 0, entry?.mc?.length || 0) + (entry?.extra?.length || 0);
  if (correct >= 10) return 'green';
  if (detail || entry || correct > 0) return 'yellow';
  return 'red';
}

function ActivityCalendar({records, book, follow, learning}) {
  const [today, setToday] = useState(hkDay);
  const [selection, select] = useState(null);
  useEffect(() => {
    const update = () => setToday(hkDay());
    const timer = setInterval(update,60000);
    window.addEventListener('focus',update);
    return () => { clearInterval(timer); window.removeEventListener('focus',update); };
  }, []);
  const date = selection || today;
  const day = Number(date.slice(-2));
  const month = calendarMonth(date.slice(0,7));
  const earliest = new Date(Date.parse(today) - 89 * REVIEW_DAY).toISOString().slice(0,10);
  const latest = calendarMonth(today.slice(0,7),1).name;
  const previous = calendarMonth(month.name,-1).name;
  const {days, details, total, active, rate} = useMemo(() => monthActivity(records,month.name),[records,month.name]);
  const lastRate = useMemo(() => monthActivity(records,previous).rate,[records,previous]);
  const reviews = useMemo(() => calendarReviews(book,follow,today),[book,follow,today]);
  const localActivity = useMemo(() => learning ? activityDays(learning.activity, {}, learning.history, today) : {}, [learning, today]);
  const toneLabels = {green:'答啱至少 10 題', yellow:'有練習，答啱不足 10 題', red:'未練習'};
  const delta = rate != null && lastRate != null && previous + '-01' >= earliest ? rate-lastRate : null;
  const detail = details[day];
  const due = reviews.get(date)?.size || 0;
  function move(step) {
    const next = calendarMonth(month.name,step).name;
    if (next === today.slice(0,7)) return select(null);
    const dates = next < today.slice(0,7)
      ? records.map(extractRecordDateStr).filter(d => d.startsWith(next) && d >= earliest).sort().reverse()
      : [...reviews.keys()].filter(d => d.startsWith(next)).sort();
    select(dates[0] || (next + '-01' < earliest ? earliest : next + '-01'));
  }
  return <section className="ink-panel study-calendar" aria-label="學習月曆">
    <div className="ink-month">
      <button type="button" aria-label="上個月" disabled={month.name <= earliest.slice(0,7)} onClick={() => move(-1)}>←</button>
      <h3 aria-live="polite">{month.name.slice(0,4)} 年 {Number(month.name.slice(5))} 月<span className="embedded-calendar-label"> · 學習月曆</span></h3>
      <button type="button" aria-label="下個月" disabled={month.name >= latest} onClick={() => move(1)}>→</button>
    </div>
    <div className="calendar-summary">
      <div>學習日數<strong>{active} 日</strong></div>
      <div>已答題目<strong>{total} 題</strong></div>
      <div>正確率<strong>{rate == null ? '—' : rate.toFixed(1)+'%'}</strong></div>
    </div>
    {delta != null && <p>正確率較上月 {delta >= 0 ? '+' : ''}{delta.toFixed(1)} 個百分點</p>}
    <div className="ink-calendar" role="group" aria-label="選擇日期">
      {Array.from('一二三四五六日', d => <span key={d}>{d}</span>)}
      {Array.from({length:month.length},(_,i) => {
        const n = i + 1;
        const key = month.name + '-' + String(n).padStart(2,'0');
        const pending = reviews.get(key)?.size || 0;
        const tone = calendarDayTone(key, today, earliest, details[n], learning, localActivity);
        return <button type="button" key={key} disabled={key < earliest}
          data-tone={tone || undefined}
          style={i === 0 ? {gridColumnStart:month.column} : undefined}
          aria-label={key + '，已答 ' + (days[n] || 0) + ' 題' + (tone ? '，' + toneLabels[tone] : '') + '，待重溫 ' + pending + ' 題'}
          className={days[n] ? 'studied' : ''} aria-current={key === today ? 'date' : undefined}
          aria-pressed={date === key} onClick={() => select(key === today ? null : key)}>
          <span>{n}{pending > 0 && <b aria-hidden="true">○</b>}</span>
          <strong>{days[n] ? days[n]+'題' : ''}</strong>
        </button>;
      })}
    </div>
    <div className="calendar-key">
      <small className="calendar-legend"><i data-tone="green"/>≥10答啱 <i data-tone="yellow"/>&lt;10題 <i data-tone="red"/>未練習 · ○ 待重溫</small>
      <button type="button" disabled={date === today} onClick={() => select(null)}>今日</button>
    </div>
    <div className="calendar-detail" aria-live="polite">
      <h4>{Number(month.name.slice(5))} 月 {day} 日{date === today ? ' · 今日' : ''}</h4>
      {due > 0 && <p>待重溫 {due} 題，包含錯題或一週重測。</p>}
      {detail ? <>
        <p>完成 {detail.sessions.length} 次練習 · 答啱 {detail.correct} / {days[day]} 題 · {(100*detail.correct/days[day]).toFixed(1)}%</p>
        <ul>{detail.sessions.map((session,i) => <li key={i}>
          <span>{session.scope || 'MC 練習'}</span>
          <strong>{session.score} / {session.total}</strong>
          <span>{session.time > 0 ? formatTime(session.time) : '—'}</span>
        </li>)}</ul>
      </> : date <= today ? <p>呢日未有已同步嘅 MC 練習。</p> : !due && <p>呢日暫時未有到期重溫。</p>}
    </div>
    <small>按香港日期顯示近 90 日已同步嘅 MC 成績。過期未完成嘅重溫會計入今日。</small>
  </section>;
}

function PersonalCalendar({userName, data, error, retry, book, follow, learning, onBack, onStats}) {
  const records = useMemo(() => getStudentRecords(data?.records,userName),[data,userName]);
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); },[]);
  return <div className="personal-calendar">
    <div className="calendar-header">
      <button type="button" onClick={onBack} aria-label="返回主頁"><StudyIcon name="back"/></button>
      <h2 tabIndex={-1} ref={heading}>個人學習月曆</h2>
      <button type="button" onClick={onStats}>個人統計</button>
    </div>
    {error && <div role="status">暫時未能更新練習紀錄。<button className="ink-action" onClick={() => retry({fresh:true})}>重試</button></div>}
    {data ? <ActivityCalendar records={records} book={book} follow={follow} learning={learning} /> :
      !error && <p role="status">正在載入學習紀錄…</p>}
  </div>;
}

function ImprovementBoard({rows, loading}) {
  return <section className="ink-panel">
    <h3>每週進步榜</h3>
    <p>星期一起計，今週同上週各答滿 10 題，按正確率上升嘅百分點排名。</p>
    {loading ? <p>載入中…</p> : !rows.length ? <p>暫時未有符合條件嘅紀錄。</p> :
      <ol>{rows.map((student,i) => <li className="ink-rank" key={student.name}>
        <span className="rank-player">{i+1}
          <PlayerAvatar name={student.name}/>
          {shortenName(student.name)}
        </span><strong>+{student.change.toFixed(1)} 個百分點</strong>
      </li>)}</ol>}
  </section>;
}

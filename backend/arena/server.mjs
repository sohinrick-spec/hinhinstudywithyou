import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { loadQuestionPool } from './question-pool.mjs';

const { PET_ARENA_SECRET: secret, PET_ARENA_ORIGIN: origin } = process.env;
if (!secret || !origin) throw new Error('Set PET_ARENA_SECRET and PET_ARENA_ORIGIN.');
const poolConfig = {
  appUrl: new URL(process.env.PET_ARENA_APP_URL || '/', origin).href.replace(/\/?$/, '/'),
  feedUrl: process.env.PET_ARENA_MCQ_FEED,
  fixturePath: process.env.PET_ARENA_QUESTIONS
};
const MATCH_QUESTIONS = 10;
const STARTING_HP = 20;
const DEFAULT_WAGER = 5;
const MAX_WAGER = 10_000;
const INACTIVE_MS = 60_000;
const ROUND_MS = 15_000;
const ROOM_TTL = 30 * 60_000;
const IDLE_LOBBY_MS = Math.max(50, Number(process.env.PET_ARENA_IDLE_LOBBY_MS) || 5 * 60_000);
const MODE_TEAM_SIZE = { '1v1': 1, '2v2': 2, '3v3': 3 };

let questions = [];
async function refreshPool() {
  const pool = await loadQuestionPool(poolConfig);
  if (pool.length < MATCH_QUESTIONS) throw new Error('The arena requires at least 10 playable MCQs.');
  questions = pool;
}
await refreshPool();
if (!poolConfig.fixturePath) {
  setInterval(() => refreshPool().catch(error => console.error('MCQ refresh failed:', error.message)), 5 * 60_000).unref();
}

const rooms = new Map();
const sessions = new Map();

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    const idleExpired = room.phase === 'lobby' && room.idleLobbySince && now - room.idleLobbySince >= IDLE_LOBBY_MS;
    if (now >= room.expires || idleExpired) {
      clearTimeout(room.timer);
      room.phase = 'cancelled';
      publish(room);
      closeRoom(room);
    }
  }
}, Math.min(30_000, IDLE_LOBBY_MS)).unref();

function parseMode(raw) {
  const mode = String(raw || '1v1').trim().toLowerCase();
  return Object.hasOwn(MODE_TEAM_SIZE, mode) ? mode : '1v1';
}

function parseWager(raw) {
  if (raw === undefined || raw === null || raw === '') return DEFAULT_WAGER;
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 0 || num > MAX_WAGER) return null;
  return num;
}

function isCoinsEligible(coins, wager) {
  if (coins === null) return true;
  return wager === 0 ? coins >= 0 : coins > wager;
}

function extractCoins(profile, clientCoins) {
  if (Number.isFinite(profile?.coins)) return Math.max(0, Math.floor(profile.coins));
  if (Number.isFinite(clientCoins)) return Math.max(0, Math.floor(clientCoins));
  return null;
}

function extractName(profile, clientName) {
  const signed = typeof profile?.name === 'string' ? profile.name.trim() : '';
  if (signed) return signed.slice(0, 80);
  const fallback = typeof clientName === 'string' ? clientName.trim() : '';
  return fallback ? fallback.slice(0, 80) : '玩家';
}

function verify(ticket) {
  if (typeof ticket !== 'string') return null;
  const [body, signature, extra] = ticket.split('.');
  if (!body || !signature || extra !== undefined) return null;
  const expected = createHmac('sha256', secret).update(body).digest();
  const actual = Buffer.from(signature, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  const profile = JSON.parse(Buffer.from(body, 'base64url'));
  return profile.expires > Date.now() ? profile : null;
}

function shuffle(items) {
  const deck = [...items];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function listTopics() {
  const topics = new Map();
  for (const { topicId, category } of questions) {
    if (!topicId) continue;
    const topic = topics.get(topicId) ?? { id: topicId, label: category, count: 0 };
    topic.count++;
    topics.set(topicId, topic);
  }
  return [...topics.values()].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}

function buildDeckForTopics(topicIds) {
  const selectedIds = Array.isArray(topicIds) && topicIds.length ? new Set(topicIds) : null;
  const rawDeck = selectedIds ? questions.filter(q => selectedIds.has(q.topicId)) : questions;
  const seenDeckFps = new Set();
  return rawDeck.filter(q => {
    const key = q.fingerprint || q.text;
    if (seenDeckFps.has(key)) return false;
    seenDeckFps.add(key);
    return true;
  });
}

function listPublicRooms() {
  const out = [];
  for (const room of rooms.values()) {
    if (!room.isPublic || room.phase !== 'lobby' || room.players.length >= room.maxPlayers) continue;
    const host = room.players.find(p => p.sub === room.hostSub) || room.players[0];
    out.push({
      code: room.code,
      mode: room.mode,
      teamSize: room.teamSize,
      maxPlayers: room.maxPlayers,
      playerCount: room.players.length,
      wager: room.wager,
      hostName: host?.name || '房主',
      scope: room.scope
    });
  }
  return out.sort((a, b) => (b.playerCount / b.maxPlayers) - (a.playerCount / a.maxPlayers));
}

function rebindRoomSessions(room) {
  room.players.forEach((p, idx) => {
    if (p.token && sessions.has(p.token)) {
      sessions.set(p.token, { room, index: idx });
    }
  });
}

function pickInitialTeam(room) {
  const blueCount = room.players.filter(p => p.team === 'blue').length;
  const redCount = room.players.filter(p => p.team === 'red').length;
  if (room.mode === '1v1') return redCount === 0 ? 'red' : 'blue';
  if (redCount < room.teamSize && redCount < blueCount) return 'red';
  if (blueCount < room.teamSize && blueCount <= redCount) return 'blue';
  if (redCount < room.teamSize) return 'red';
  return blueCount <= redCount ? 'blue' : 'red';
}

function canStartRoom(room) {
  if (room.phase !== 'lobby' || room.players.length !== room.maxPlayers) return false;
  const redCount = room.players.filter(p => p.team === 'red').length;
  const blueCount = room.players.filter(p => p.team === 'blue').length;
  if (redCount !== room.teamSize || blueCount !== room.teamSize) return false;
  return room.players.every(p =>
    (p.wagerConfirmed || p.sub === room.hostSub) &&
    isCoinsEligible(p.coins, room.wager) &&
    p.ready &&
    Boolean(p.stream)
  );
}

function snapshot(room, index) {
  const {
    phase, round, opens, closes, players, code, result, winner, winningTeam,
    mode, teamSize, maxPlayers, isPublic, wager, teamHp, hostSub
  } = room;
  const q = round && room.deck[round - 1];
  const me = players[index];
  return {
    matchId: room.id,
    code,
    mode,
    teamSize,
    maxPlayers,
    isPublic: Boolean(isPublic),
    wager,
    teamHp,
    isHost: me?.sub === hostSub,
    scope: room.scope,
    phase,
    round,
    opens,
    closes,
    you: index,
    result,
    winner,
    winningTeam,
    totalQuestions: MATCH_QUESTIONS,
    finishReason: room.finishReason,
    forfeited: room.forfeited,
    reward: winner === index ? room.reward : undefined,
    settlement: phase === 'finished' ? room.settlement : undefined,
    serverNow: Date.now(),
    players: players.map((p, i) => ({
      name: p.name,
      pet: p.pet,
      team: p.team,
      hp: teamHp[p.team] ?? STARTING_HP,
      coins: i === index ? p.coins : undefined,
      coinsEligible: isCoinsEligible(p.coins, wager),
      isHost: p.sub === hostSub,
      wagerConfirmed: Boolean(p.wagerConfirmed || p.sub === hostSub),
      ready: Boolean(p.ready),
      rematchReady: Boolean(p.rematchReady),
      attempted: Boolean(p.attempted),
      streak: p.streak || 0,
      forfeited: Boolean(p.forfeited),
      lastDelta: phase === 'finished' ? (p.lastDelta ?? 0) : 0
    })),
    question: q ? { id:q.id, category:q.category, originalIndices:q.originalIndices, text: q.text, image: q.image, options: q.options, optionImages: q.optionImages } : null
  };
}

function publish(room) {
  room.players.forEach((player, index) => {
    if (!player.stream) return;
    if (player.stream.writableLength > 64_000) player.stream.destroy();
    else player.stream.write('data: ' + JSON.stringify(snapshot(room, index)) + '\n\n');
  });
}

function signSettlement(room, winningTeam) {
  const participants = room.players.map(p => ({
    sub: p.sub,
    name: p.name,
    team: p.team,
    pet: p.pet.id,
    delta: p.lastDelta ?? 0
  }));
  const body = Buffer.from(JSON.stringify({
    match: room.id,
    wager: room.wager,
    winningTeam,
    participants,
    expires: Date.now() + 7 * 24 * 60 * 60_000
  })).toString('base64url');
  return body + '.' + createHmac('sha256', secret).update('arena-settle:' + body).digest('base64url');
}

function finish(room, winningTeam, reason, forfeited = null) {
  if (room.phase === 'finished' || room.phase === 'cancelled') return;
  clearTimeout(room.timer);
  room.phase = 'finished';
  room.winningTeam = winningTeam;
  room.finishReason = reason;
  room.forfeited = forfeited;
  room.expires = Date.now() + ROOM_TTL;

  if (winningTeam === null) {
    room.winner = null;
  } else {
    const firstWinnerIdx = room.players.findIndex(p => p.team === winningTeam);
    room.winner = firstWinnerIdx >= 0 ? firstWinnerIdx : null;
  }

  room.players.forEach(p => {
    const delta = (winningTeam === null || room.wager === 0) ? 0 : p.team === winningTeam ? room.wager : -room.wager;
    p.lastDelta = delta;
    if (p.coins !== null) p.coins = Math.max(0, p.coins + delta);
    p.rematchReady = false;
    p.ready = false;
  });

  room.settlement = signSettlement(room, winningTeam);

  if (room.winner !== null && room.mode === '1v1') {
    const player = room.players[room.winner];
    const body = Buffer.from(JSON.stringify({
      match: room.id, sub: player.sub, pet: player.pet.id, expires: Date.now() + 24 * 60 * 60_000
    })).toString('base64url');
    room.reward = body + '.' + createHmac('sha256', secret).update('arena-reward:' + body).digest('base64url');
  } else {
    room.reward = undefined;
  }

  publish(room);
}

function resetRoomToLobby(room) {
  clearTimeout(room.timer);
  room.id = randomBytes(16).toString('hex');
  room.phase = 'lobby';
  room.round = 0;
  room.opens = null;
  room.closes = null;
  room.result = null;
  room.winner = null;
  room.winningTeam = null;
  room.finishReason = null;
  room.forfeited = null;
  room.reward = undefined;
  room.settlement = undefined;
  room.teamHp = { red: STARTING_HP, blue: STARTING_HP };
  room.expires = Date.now() + ROOM_TTL;
  const freshPool = buildDeckForTopics(room.topicIds);
  if (freshPool.length >= MATCH_QUESTIONS) {
    room.deck = shuffle(freshPool).slice(0, MATCH_QUESTIONS);
  }
  room.players.forEach(p => {
    p.hp = STARTING_HP;
    p.ready = false;
    p.rematchReady = false;
    p.wagerConfirmed = p.sub === room.hostSub;
    p.attempted = false;
    p.imagesReady = false;
    p.streak = 0;
    p.forfeited = false;
    p.lastDelta = 0;
  });
  publish(room);
}

function startRematch(room) {
  clearTimeout(room.timer);
  const freshPool = buildDeckForTopics(room.topicIds);
  const poolToUse = freshPool.length >= MATCH_QUESTIONS ? freshPool : questions;
  room.id = randomBytes(16).toString('hex');
  room.deck = shuffle(poolToUse).slice(0, MATCH_QUESTIONS);
  room.round = 0;
  room.opens = null;
  room.closes = null;
  room.result = null;
  room.winner = null;
  room.winningTeam = null;
  room.finishReason = null;
  room.forfeited = null;
  room.reward = undefined;
  room.settlement = undefined;
  room.teamHp = { red: STARTING_HP, blue: STARTING_HP };
  room.expires = Date.now() + ROOM_TTL;
  room.players.forEach(p => {
    p.hp = STARTING_HP;
    p.ready = true;
    p.rematchReady = false;
    p.wagerConfirmed = true;
    p.attempted = false;
    p.imagesReady = false;
    p.streak = 0;
    p.forfeited = false;
    p.lastDelta = 0;
    p.lastSeen = Date.now();
  });
  nextRound(room);
}

function removeLobbyPlayer(room, index) {
  const [removed] = room.players.splice(index, 1);
  if (removed) {
    removed.stream?.end();
    sessions.delete(removed.token);
  }
  if (room.players.length === 0) {
    room.phase = 'cancelled';
    closeRoom(room);
    return;
  }
  rebindRoomSessions(room);
  if (!room.players.some(p => p.sub === room.hostSub)) {
    room.hostSub = room.players[0].sub;
    room.players[0].wagerConfirmed = true;
  }
  if (room.phase === 'finished') {
    resetRoomToLobby(room);
  } else {
    room.players.forEach(p => { p.ready = false; });
    publish(room);
  }
}

function activeMatchPlayers(room) {
  return room.players.filter(p => !p.forfeited);
}

function checkPresence(room, now = Date.now()) {
  if (['finished', 'cancelled'].includes(room.phase)) return;
  if (room.phase === 'lobby') {
    if (room.idleLobbySince && now - room.idleLobbySince >= IDLE_LOBBY_MS && room.players.every(p => !p.stream)) {
      room.phase = 'cancelled';
      closeRoom(room);
      return;
    }
    for (let i = room.players.length - 1; i >= 0; i--) {
      if (room.players.length > 1 && now - room.players[i].lastSeen >= INACTIVE_MS) {
        removeLobbyPlayer(room, i);
      }
    }
    return;
  }

  let changed = false;
  let lastInactiveIdx = null;
  room.players.forEach((p, idx) => {
    if (!p.forfeited && now - p.lastSeen >= INACTIVE_MS) {
      p.forfeited = true;
      lastInactiveIdx = idx;
      changed = true;
    }
  });
  if (!changed) return;

  const redAlive = room.players.some(p => p.team === 'red' && !p.forfeited);
  const blueAlive = room.players.some(p => p.team === 'blue' && !p.forfeited);
  if (!redAlive && !blueAlive) {
    finish(room, null, 'inactive');
  } else if (!redAlive) {
    finish(room, 'blue', 'inactive', lastInactiveIdx);
  } else if (!blueAlive) {
    finish(room, 'red', 'inactive', lastInactiveIdx);
  } else {
    const alive = activeMatchPlayers(room);
    if (room.phase === 'loading' && alive.every(p => p.imagesReady && p.stream)) openRound(room);
    else if (room.phase === 'round' && alive.every(p => p.attempted)) settle(room, null);
    else publish(room);
  }
}

setInterval(() => {
  for (const room of rooms.values()) checkPresence(room);
}, 1_000).unref();

function nextRound(room) {
  if (room.teamHp.red <= 0 || room.teamHp.blue <= 0 || room.round >= room.deck.length) {
    const { red, blue } = room.teamHp;
    finish(room, red === blue ? null : red > blue ? 'red' : 'blue', 'completed');
    return;
  }
  room.round++;
  const question = room.deck[room.round - 1];
  room.result = null;
  room.players.forEach(player => {
    player.attempted = false;
    player.imagesReady = false;
  });
  if (question.image || question.optionImages.some(Boolean)) {
    room.phase = 'loading';
    room.opens = room.closes = null;
    room.timer = setTimeout(() => {
      room.phase = 'skipped';
      publish(room);
      room.timer = setTimeout(() => nextRound(room), 2_000);
    }, 12_000);
    publish(room);
  } else {
    openRound(room);
  }
}

function openRound(room) {
  clearTimeout(room.timer);
  room.phase = 'round';
  room.opens = Date.now() + 2_000;
  room.closes = room.opens + ROUND_MS;
  room.timer = setTimeout(() => settle(room, null), room.closes - Date.now());
  publish(room);
}

function settle(room, winnerIndex) {
  clearTimeout(room.timer);
  const correct = room.deck[room.round - 1].correct;
  if (winnerIndex !== null) {
    const attacker = room.players[winnerIndex];
    attacker.streak = (attacker.streak || 0) + 1;
    room.players.forEach((p, idx) => {
      if (idx !== winnerIndex) p.streak = 0;
    });
    const comboBoost = attacker.streak >= 4;
    const damage = comboBoost ? 2 : 1;
    const targetTeam = attacker.team === 'red' ? 'blue' : 'red';
    room.teamHp[targetTeam] = Math.max(0, room.teamHp[targetTeam] - damage);
    room.players.forEach(p => { p.hp = room.teamHp[p.team]; });
    room.result = {
      winner: winnerIndex,
      winningTeam: attacker.team,
      targetTeam,
      correct,
      damage,
      streak: attacker.streak,
      comboBoost
    };
  } else {
    room.players.forEach(p => { p.streak = 0; });
    room.result = {
      winner: null,
      winningTeam: null,
      targetTeam: null,
      correct,
      damage: 0,
      streak: 0,
      comboBoost: false
    };
  }
  room.phase = 'reveal';
  room.timer = setTimeout(() => nextRound(room), 2_500);
  publish(room);
}

function admit(room, profile, pet, meta = {}) {
  checkPresence(room);
  const coins = extractCoins(profile, meta.clientCoins);
  const name = extractName(profile, meta.clientName);
  let index = room.players.findIndex(player => player.sub === profile.sub);
  if (index < 0) {
    if (room.phase !== 'lobby' || room.players.length >= room.maxPlayers) return null;
    index = room.players.length;
    const isHost = room.players.length === 0 || room.hostSub === profile.sub;
    const team = isHost ? (room.mode === '1v1' ? 'red' : 'blue') : pickInitialTeam(room);
    room.players.push({
      sub: profile.sub,
      name,
      coins,
      pet,
      team,
      hp: room.teamHp[team] ?? STARTING_HP,
      ready: false,
      wagerConfirmed: isHost,
      rematchReady: false,
      attempted: false,
      imagesReady: false,
      streak: 0,
      forfeited: false,
      lastDelta: 0,
      lastSeen: Date.now()
    });
    room.players.forEach(p => { p.lastSeen = Date.now(); });
  }
  const player = room.players[index];
  if (name !== '玩家' || !player.name) player.name = name;
  if (room.phase === 'lobby') {
    if (coins !== null) player.coins = coins;
    if (player.pet.id !== pet.id || player.pet.name !== pet.name) {
      player.pet = pet;
      player.ready = false;
    }
  }
  player.lastSeen = Date.now();
  player.stream?.end();
  sessions.delete(player.token);
  player.token = randomBytes(24).toString('base64url');
  sessions.set(player.token, { room, index });
  publish(room);
  return { token: player.token, state: snapshot(room, index) };
}

function createRoom(profile, pet, deckPool, topicIds, scope, { mode = '1v1', wager = DEFAULT_WAGER, isPublic = false } = {}, meta = {}) {
  for (const existing of rooms.values()) {
    if (existing.phase !== 'lobby') continue;
    if (existing.hostSub === profile.sub && existing.players.length === 1) {
      closeRoom(existing);
    } else if (existing.players.some(p => p.sub === profile.sub)) {
      return admit(existing, profile, pet, meta);
    }
  }
  if (rooms.size >= 150) return null;
  let code;
  do { code = String(randomInt(100000, 1000000)); } while (rooms.has(code));
  const teamSize = MODE_TEAM_SIZE[mode] || 1;
  const room = {
    id: randomBytes(16).toString('hex'),
    code,
    mode,
    teamSize,
    maxPlayers: teamSize * 2,
    isPublic: Boolean(isPublic),
    hostSub: profile.sub,
    wager,
    teamHp: { red: STARTING_HP, blue: STARTING_HP },
    players: [],
    round: 0,
    phase: 'lobby',
    topicIds,
    deck: shuffle(deckPool).slice(0, MATCH_QUESTIONS),
    scope,
    idleLobbySince: Date.now(),
    expires: Date.now() + ROOM_TTL
  };
  rooms.set(code, room);
  return admit(room, profile, pet, meta);
}

function closeRoom(room) {
  clearTimeout(room.timer);
  room.players.forEach(player => {
    player.stream?.end();
    sessions.delete(player.token);
  });
  rooms.delete(room.code);
}

setInterval(() => {
  for (const room of rooms.values()) {
    if (room.expires < Date.now()) closeRoom(room);
    else room.players.forEach(player => player.stream?.write(': heartbeat\n\n'));
  }
}, 10_000).unref();

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const send = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (req.headers.origin && req.headers.origin !== origin) return send(403, {});
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET' && url.pathname === '/topics') return send(200, { topics: listTopics() });
  if (req.method === 'GET' && url.pathname === '/rooms') return send(200, { rooms: listPublicRooms() });
  if (req.method === 'GET' && url.pathname === '/time') return send(200, { now: Date.now(), commit: process.env.RENDER_GIT_COMMIT || null });
  if (req.method === 'GET' && url.pathname === '/live') {
    const session = sessions.get(url.searchParams.get('session'));
    if (!session) return res.writeHead(204).end();
    const { room, index } = session;
    const player = room.players[index];
    if (!player) return res.writeHead(204).end();
    checkPresence(room);
    player.lastSeen = Date.now();
    player.stream?.end();
    player.stream = res;
    room.idleLobbySince = null;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
    res.write('retry: 750\ndata: ' + JSON.stringify(snapshot(room, index)) + '\n\n');
    if (canStartRoom(room)) nextRound(room);
    else if (room.phase === 'loading' && activeMatchPlayers(room).every(p => p.imagesReady && p.stream)) openRound(room);
    else if (room.phase === 'finished' && room.players.length === room.maxPlayers &&
             room.players.every(p => p.rematchReady && p.stream && isCoinsEligible(p.coins, room.wager))) {
      startRematch(room);
    }
    const heartbeat = setInterval(() => {
      if (res.writableLength > 64_000) res.destroy();
      else res.write(': heartbeat\n\n');
    }, 10_000);
    res.on('close', () => {
      clearInterval(heartbeat);
      if (player.stream === res) player.stream = null;
      if (room.phase === 'lobby' && room.players.every(p => !p.stream)) {
        room.idleLobbySince = Date.now();
      }
    });
    return;
  }
  if (req.method !== 'POST' || url.pathname !== '/action') return send(404, {});
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 16384) return send(413, {});
      chunks.push(chunk);
    }
    const input = JSON.parse(Buffer.concat(chunks));

    if (input.type === 'create' || input.type === 'join' || input.type === 'matchmake') {
      const profile = verify(input.ticket);
      const pet = profile?.pets?.find(p => p.id === input.pet);
      if (!pet) return send(401, { error: '請重新登入並選擇已領養的寵物。' });
      const meta = { clientCoins: input.clientCoins, clientName: input.clientName };
      const coins = extractCoins(profile, meta.clientCoins);

      if (input.type === 'join') {
        const room = rooms.get(String(input.code || '').trim());
        if (!room) return send(409, { error: '找不到房間，或房間已關閉。' });
        const alreadyIn = room.players.some(p => p.sub === profile.sub);
        if (!alreadyIn) {
          if (room.phase !== 'lobby' || room.players.length >= room.maxPlayers) {
            return send(409, { error: '找不到房間，或房間已滿。' });
          }
          if (!isCoinsEligible(coins, room.wager)) {
            return send(400, {
              error: `本局對戰金額為 ${room.wager} 金幣，參與玩家必須持有大於 ${room.wager} 金幣（目前持有 ${coins} 金幣）。`
            });
          }
        }
        const admitted = admit(room, profile, pet, meta);
        return admitted ? send(200, admitted) : send(409, { error: '找不到房間，或房間已滿。' });
      }

      if (input.type === 'matchmake') {
        const mode = parseMode(input.mode);
        if (!isCoinsEligible(coins, DEFAULT_WAGER)) {
          return send(400, {
            error: `快速配對默認金額為 ${DEFAULT_WAGER} 金幣，參與玩家必須持有大於 ${DEFAULT_WAGER} 金幣（目前持有 ${coins} 金幣）。`
          });
        }
        for (const existing of rooms.values()) {
          if (existing.phase !== 'lobby') continue;
          if (existing.players.some(p => p.sub === profile.sub)) {
            if (existing.mode === mode && existing.isPublic) {
              return send(200, admit(existing, profile, pet, meta));
            }
            if (existing.players.length === 1 && existing.hostSub === profile.sub) {
              closeRoom(existing);
            } else {
              return send(200, admit(existing, profile, pet, meta));
            }
          }
        }
        const candidates = [...rooms.values()]
          .filter(r => r.isPublic && r.phase === 'lobby' && r.mode === mode && r.players.length < r.maxPlayers && isCoinsEligible(coins, r.wager))
          .sort((a, b) => b.players.length - a.players.length);
        if (candidates.length > 0) {
          const admitted = admit(candidates[0], profile, pet, meta);
          if (admitted) return send(200, admitted);
        }
        const allTopics = listTopics();
        const reqTopics = Array.isArray(input.topics) ? input.topics : [];
        const selected = allTopics.filter(t => reqTopics.includes(t.id));
        const useSelected = selected.length > 0 && selected.length === new Set(reqTopics).size;
        let deckPool = useSelected ? buildDeckForTopics(selected.map(t => t.id)) : buildDeckForTopics([]);
        let scopeLabels = useSelected ? selected.map(t => t.label) : [];
        let topicIds = useSelected ? selected.map(t => t.id) : [];
        if (deckPool.length < MATCH_QUESTIONS) {
          deckPool = buildDeckForTopics([]);
          scopeLabels = [];
          topicIds = [];
        }
        const created = createRoom(profile, pet, deckPool, topicIds, scopeLabels, {
          mode,
          wager: DEFAULT_WAGER,
          isPublic: true
        }, meta);
        return created ? send(200, created) : send(409, { error: '對戰伺服器已滿，請稍後再試。' });
      }

      // input.type === 'create'
      const mode = parseMode(input.mode);
      const wager = parseWager(input.wager);
      if (wager === null) {
        return send(400, { error: `對局金額須為 0 至 ${MAX_WAGER} 的整數金幣。` });
      }
      if (!isCoinsEligible(coins, wager)) {
        return send(400, {
          error: `參與玩家必須持有大於對局金額（${wager} 金幣）的金幣（目前持有 ${coins} 金幣）。`
        });
      }
      const topics = input.topics ?? [];
      const selected = listTopics().filter(topic => Array.isArray(topics) && topics.includes(topic.id));
      if (!Array.isArray(topics) || selected.length !== new Set(topics).size) {
        return send(400, { error: '題目範圍已更新，請重新選擇。' });
      }
      const topicIds = selected.map(t => t.id);
      const deck = buildDeckForTopics(topicIds);
      if (deck.length < MATCH_QUESTIONS) {
        return send(400, { error: '所選課題不足 10 題，請多選一些課題。' });
      }
      const admitted = createRoom(profile, pet, deck, topicIds, selected.map(topic => topic.label), {
        mode,
        wager,
        isPublic: Boolean(input.isPublic)
      }, meta);
      return admitted ? send(200, admitted) : send(409, { error: '已有等候中的房間，或對戰伺服器已滿。' });
    }

    const session = sessions.get(input.token);
    if (!session) return send(401, { error: '房間已關閉，請重新加入。' });
    const { room, index } = session;
    const player = room.players[index];
    if (!player) return send(401, { error: '房間已關閉，請重新加入。' });
    checkPresence(room);
    player.lastSeen = Date.now();

    if (input.type === 'presence') return send(200, {});

    if (input.type === 'leave') {
      if (room.phase === 'lobby' || room.phase === 'finished') {
        removeLobbyPlayer(room, index);
      } else {
        player.forfeited = true;
        player.stream?.end();
        player.stream = null;
        sessions.delete(player.token);
        const redAlive = room.players.some(p => p.team === 'red' && !p.forfeited);
        const blueAlive = room.players.some(p => p.team === 'blue' && !p.forfeited);
        if (!redAlive) finish(room, 'blue', 'give-up', index);
        else if (!blueAlive) finish(room, 'red', 'give-up', index);
        else {
          const alive = activeMatchPlayers(room);
          if (room.phase === 'loading' && alive.every(p => p.imagesReady && p.stream)) openRound(room);
          else if (room.phase === 'round' && alive.every(p => p.attempted)) settle(room, null);
          else publish(room);
        }
      }
      return send(200, {});
    }

    if (input.type === 'select-team' && room.phase === 'lobby') {
      const team = input.team === 'blue' ? 'blue' : input.team === 'red' ? 'red' : null;
      if (!team) return send(400, { error: '請選擇紅隊或藍隊。' });
      if (player.team !== team) {
        player.team = team;
        room.players.forEach(p => { p.ready = false; });
        publish(room);
      }
      return send(200, {});
    }

    if (input.type === 'set-mode' && room.phase === 'lobby') {
      if (player.sub !== room.hostSub) return send(403, { error: '只有房主可以更改對戰人數模式。' });
      const nextMode = parseMode(input.mode);
      const nextTeamSize = MODE_TEAM_SIZE[nextMode];
      const nextMax = nextTeamSize * 2;
      if (room.players.length > nextMax) {
        return send(409, { error: `目前房間已有 ${room.players.length} 人，無法切換為 ${nextMode}。` });
      }
      room.mode = nextMode;
      room.teamSize = nextTeamSize;
      room.maxPlayers = nextMax;
      let otherIdx = 0;
      room.players.forEach((p, idx) => {
        p.ready = false;
        if (nextMode === '1v1') {
          p.team = idx === 0 ? 'red' : 'blue';
        } else if (p.sub === room.hostSub) {
          p.team = 'blue';
        } else {
          p.team = otherIdx % 2 === 0 ? 'red' : 'blue';
          otherIdx++;
        }
      });
      publish(room);
      return send(200, {});
    }

    if (input.type === 'set-wager' && room.phase === 'lobby') {
      if (player.sub !== room.hostSub) return send(403, { error: '只有房主可以設定對局金額。' });
      const nextWager = parseWager(input.wager);
      if (nextWager === null) {
        return send(400, { error: `對局金額須為 0 至 ${MAX_WAGER} 的整數金幣。` });
      }
      if (!isCoinsEligible(player.coins, nextWager)) {
        return send(400, {
          error: `房主持有金幣（${player.coins}）必須大於設定的對局金額（${nextWager} 金幣）。`
        });
      }
      room.wager = nextWager;
      room.players.forEach(p => {
        p.ready = false;
        p.wagerConfirmed = p.sub === room.hostSub;
      });
      publish(room);
      return send(200, {});
    }

    if (input.type === 'confirm-wager' && room.phase === 'lobby') {
      if (player.coins === null && Number.isFinite(input.clientCoins)) {
        player.coins = Math.max(0, Math.floor(input.clientCoins));
      }
      if (player.name === '玩家' && typeof input.clientName === 'string' && input.clientName.trim()) {
        player.name = input.clientName.trim().slice(0, 80);
      }
      if (input.wager !== undefined && Number(input.wager) !== room.wager) {
        return send(409, { error: '房主已更新對局金額，請重新確認最新金額。' });
      }
      if (!isCoinsEligible(player.coins, room.wager)) {
        return send(400, {
          error: `持有金幣不足！參與玩家必須持有大於 ${room.wager} 金幣（目前持有 ${player.coins} 金幣）。`
        });
      }
      player.wagerConfirmed = true;
      publish(room);
      return send(200, {});
    }

    if (input.type === 'ready' && room.phase === 'lobby') {
      if (player.coins === null && Number.isFinite(input.clientCoins)) {
        player.coins = Math.max(0, Math.floor(input.clientCoins));
      }
      if (player.name === '玩家' && typeof input.clientName === 'string' && input.clientName.trim()) {
        player.name = input.clientName.trim().slice(0, 80);
      }
      if (!player.wagerConfirmed && player.sub !== room.hostSub) {
        return send(409, { error: '請先確認本局對戰金額後再按準備。' });
      }
      if (!isCoinsEligible(player.coins, room.wager)) {
        return send(400, {
          error: `持有金幣不足！參與玩家必須持有大於 ${room.wager} 金幣（目前持有 ${player.coins} 金幣）。`
        });
      }
      player.ready = true;
      if (canStartRoom(room)) nextRound(room);
      else publish(room);
      return send(200, {});
    }

    if (input.type === 'rematch' && room.phase === 'finished') {
      if (input.ticket) {
        const refreshed = verify(input.ticket);
        if (refreshed && refreshed.sub === player.sub) {
          const nextCoins = extractCoins(refreshed, input.clientCoins);
          if (nextCoins !== null) player.coins = nextCoins;
          const nextName = extractName(refreshed, input.clientName);
          if (nextName !== '玩家' || !player.name) player.name = nextName;
        }
      }
      const redCount = room.players.filter(p => p.team === 'red').length;
      const blueCount = room.players.filter(p => p.team === 'blue').length;
      const allPresentAndSolvent =
        room.players.length === room.maxPlayers &&
        redCount === room.teamSize &&
        blueCount === room.teamSize &&
        room.players.every(p => isCoinsEligible(p.coins, room.wager));
      if (!allPresentAndSolvent) {
        resetRoomToLobby(room);
        return send(200, { movedToLobby: true });
      }
      player.rematchReady = true;
      if (room.players.every(p => p.rematchReady && p.stream)) {
        startRematch(room);
      } else {
        publish(room);
      }
      return send(200, {});
    }

    if (input.type === 'back-to-lobby' && room.phase === 'finished') {
      if (input.ticket) {
        const refreshed = verify(input.ticket);
        if (refreshed && refreshed.sub === player.sub) {
          const nextCoins = extractCoins(refreshed, input.clientCoins);
          if (nextCoins !== null) player.coins = nextCoins;
          const nextName = extractName(refreshed, input.clientName);
          if (nextName !== '玩家' || !player.name) player.name = nextName;
        }
      }
      resetRoomToLobby(room);
      return send(200, {});
    }

    if (input.type === 'images-ready' && room.phase === 'loading' && input.round === room.round) {
      player.imagesReady = true;
      if (activeMatchPlayers(room).every(p => p.imagesReady && p.stream)) openRound(room);
      return send(200, {});
    }

    const now = Date.now();
    const q = room.deck[room.round - 1];
    if (input.type !== 'answer' || room.phase !== 'round' || input.round !== room.round ||
        now < room.opens || now >= room.closes || player.attempted || player.forfeited ||
        !Number.isInteger(input.choice) || input.choice < 0 || input.choice >= q.options.length) {
      return send(409, { error: '這題目前無法提交答案。' });
    }
    player.attempted = true;
    const correct = input.choice === q.correct;
    if (!correct) player.streak = 0;
    if (correct || activeMatchPlayers(room).every(p => p.attempted)) settle(room, correct ? index : null);
    else publish(room);
    return send(200, { correct, round: room.round });
  } catch {
    return send(400, { error: '對戰要求格式有誤。' });
  }
});
server.listen(Number(process.env.PORT || 8787), process.env.HOST || '0.0.0.0');

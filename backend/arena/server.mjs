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
const INACTIVE_MS = 60_000;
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
const ROOM_TTL = 30 * 60_000;
setInterval(() => {
  for (const room of rooms.values()) {
    if (Date.now() >= room.expires) {
      clearTimeout(room.timer);
      room.phase = 'cancelled';
      publish(room);
      closeRoom(room);
    }
  }
}, 30_000).unref();
const ROUND_MS = 15_000;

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

function snapshot(room, index) {
  const { phase, round, opens, closes, players, code, result, winner } = room;
  const q = round && room.deck[round - 1];
  return {
    code, scope: room.scope, phase, round, opens, closes, you: index, result, winner,
    totalQuestions: MATCH_QUESTIONS, finishReason: room.finishReason,
    forfeited: room.forfeited, reward: winner === index ? room.reward : undefined,
    serverNow: Date.now(),
    players: players.map(({ pet, hp, ready, attempted }) => ({ pet, hp, ready, attempted })),
    question: q ? { text: q.text, image: q.image, options: q.options, optionImages: q.optionImages } : null
  };
}

function publish(room) {
  room.players.forEach((player, index) => {
    if (!player.stream) return;
    if (player.stream.writableLength > 64_000) player.stream.destroy();
    else player.stream.write('data: ' + JSON.stringify(snapshot(room, index)) + '\n\n');
  });
}

function finish(room, winner, reason, forfeited = null) {
  if (room.phase === 'finished' || room.phase === 'cancelled') return;
  clearTimeout(room.timer);
  room.phase = 'finished';
  room.winner = winner;
  room.finishReason = reason;
  room.forfeited = forfeited;
  if (winner !== null) {
    const player = room.players[winner];
    const body = Buffer.from(JSON.stringify({
      match: room.id, sub: player.sub, pet: player.pet.id, expires: Date.now() + 24 * 60 * 60_000
    })).toString('base64url');
    room.reward = body + '.' + createHmac('sha256', secret).update('arena-reward:' + body).digest('base64url');
  }
  publish(room);
}

function checkPresence(room, now = Date.now()) {
  if (room.players.length !== 2 || ['finished', 'cancelled'].includes(room.phase)) return;
  const inactive = room.players.map(player => now - player.lastSeen >= INACTIVE_MS);
  if (inactive[0] && inactive[1]) finish(room, null, 'inactive');
  else if (inactive[0] || inactive[1]) {
    const loser = inactive[0] ? 0 : 1;
    finish(room, 1 - loser, 'inactive', loser);
  }
}

setInterval(() => {
  for (const room of rooms.values()) checkPresence(room);
}, 1_000).unref();

function nextRound(room) {
  if (room.round === room.deck.length) {
    const [a, b] = room.players.map(player => player.hp);
    finish(room, a === b ? null : a > b ? 0 : 1, 'completed');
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

function settle(room, winner) {
  clearTimeout(room.timer);
  room.result = { winner, correct: room.deck[room.round - 1].correct };
  if (winner !== null) room.players[1 - winner].hp--;
  room.phase = 'reveal';
  room.timer = setTimeout(() => nextRound(room), 2_500);
  publish(room);
}

function admit(room, profile, pet) {
  checkPresence(room);
  let index = room.players.findIndex(player => player.sub === profile.sub);
  if (index < 0) {
    if (room.players.length === 2) return null;
    index = room.players.length;
    room.players.push({ sub: profile.sub, pet, hp: 20, ready: false, attempted: false, lastSeen: Date.now() });
    if (index === 1) room.players[0].lastSeen = Date.now();
  }
  const player = room.players[index];
  if (room.phase === 'lobby' && player.pet.id !== pet.id) {
    player.pet = pet;
    player.ready = false;
  }
  player.lastSeen = Date.now();
  player.stream?.end();
  sessions.delete(player.token);
  player.token = randomBytes(24).toString('base64url');
  sessions.set(player.token, { room, index });
  publish(room);
  return { token: player.token, state: snapshot(room, index) };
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

function createRoom(profile, pet, deck, scope) {
  const existing = [...rooms.values()].find(room => room.phase === 'lobby' && room.players[0]?.sub === profile.sub);
  if (existing) return admit(existing, profile, pet);
  if (rooms.size >= 100) return null;
  let code;
  do { code = String(randomInt(100000, 1000000)); } while (rooms.has(code));
  const room = { id: randomBytes(16).toString('hex'), code, players: [], round: 0,
    phase: 'lobby', deck: shuffle(deck).slice(0, MATCH_QUESTIONS), scope,
    expires: Date.now() + ROOM_TTL };
  rooms.set(code, room);
  return admit(room, profile, pet);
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
  if (req.method === 'GET' && url.pathname === '/time') return send(200, { now: Date.now() });
  if (req.method === 'GET' && url.pathname === '/live') {
    const session = sessions.get(url.searchParams.get('session'));
    if (!session) return res.writeHead(204).end();
    const { room, index } = session;
    const player = room.players[index];
    checkPresence(room);
    player.lastSeen = Date.now();
    player.stream?.end();
    player.stream = res;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
    res.write('retry: 750\ndata: ' + JSON.stringify(snapshot(room, index)) + '\n\n');
    if (room.phase === 'lobby' && room.players.length === 2 && room.players.every(p => p.ready && p.stream)) nextRound(room);
    if (room.phase === 'loading' && room.players.every(p => p.imagesReady && p.stream)) openRound(room);
    const heartbeat = setInterval(() => {
      if (res.writableLength > 64_000) res.destroy();
      else res.write(': heartbeat\n\n');
    }, 10_000);
    res.on('close', () => {
      clearInterval(heartbeat);
      if (player.stream === res) player.stream = null;
    });
    return;
  }
  if (req.method !== 'POST' || url.pathname !== '/action') return send(404, {});
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 8192) return send(413, {});
      chunks.push(chunk);
    }
    const input = JSON.parse(Buffer.concat(chunks));
    if (input.type === 'create' || input.type === 'join') {
      const profile = verify(input.ticket);
      const pet = profile?.pets.find(p => p.id === input.pet);
      if (!pet) return send(401, { error: '請重新登入並選擇已領養的寵物。' });
      const room = rooms.get(input.code);
      const topics = input.topics ?? [];
      const selected = listTopics().filter(topic => Array.isArray(topics) && topics.includes(topic.id));
      if (input.type === 'create' && (!Array.isArray(topics) || selected.length !== new Set(topics).size)) {
        return send(400, { error: '題目範圍已更新，請重新選擇。' });
      }
      const selectedIds = new Set(selected.map(topic => topic.id));
      const rawDeck = selected.length ? questions.filter(q => selectedIds.has(q.topicId)) : questions;
      const seenDeckFps = new Set();
      const deck = rawDeck.filter(q => {
        const key = q.fingerprint || q.text;
        if (seenDeckFps.has(key)) return false;
        seenDeckFps.add(key);
        return true;
      });
      if (input.type === 'create' && deck.length < MATCH_QUESTIONS) {
        return send(400, { error: '所選課題不足 10 題，請多選一些課題。' });
      }
      const admitted = input.type === 'create' ? createRoom(profile, pet, deck, selected.map(topic => topic.label))
        : room && (room.phase === 'lobby' || room.players.some(p => p.sub === profile.sub))
          ? admit(room, profile, pet) : null;
      return admitted ? send(200, admitted) : send(409, {
        error: input.type === 'create' ? '已有等候中的房間，或對戰伺服器已滿。' : '找不到房間，或房間已滿。'
      });
    }
    const session = sessions.get(input.token);
    if (!session) return send(401, { error: '房間已關閉，請重新加入。' });
    const { room, index } = session;
    const player = room.players[index];
    checkPresence(room);
    player.lastSeen = Date.now();
    if (input.type === 'presence') return send(200, {});
    if (input.type === 'leave') {
      if (room.phase === 'lobby' && room.players.length === 1) {
        room.phase = 'cancelled';
        publish(room);
        closeRoom(room);
      } else {
        finish(room, 1 - index, 'give-up', index);
      }
      return send(200, {});
    }
    if (input.type === 'ready' && room.phase === 'lobby') {
      player.ready = true;
      if (room.players.length === 2 && room.players.every(p => p.ready && p.stream)) nextRound(room);
      else publish(room);
      return send(200, {});
    }
    if (input.type === 'images-ready' && room.phase === 'loading' && input.round === room.round) {
      player.imagesReady = true;
      if (room.players.every(p => p.imagesReady && p.stream)) openRound(room);
      return send(200, {});
    }
    const now = Date.now();
    const q = room.deck[room.round - 1];
    if (input.type !== 'answer' || room.phase !== 'round' || input.round !== room.round ||
        now < room.opens || now >= room.closes || player.attempted || !Number.isInteger(input.choice) ||
        input.choice < 0 || input.choice >= q.options.length) {
      return send(409, { error: '這題目前無法提交答案。' });
    }
    player.attempted = true;
    const correct = input.choice === q.correct;
    if (correct || room.players.every(p => p.attempted)) settle(room, correct ? index : null);
    else publish(room);
    return send(200, { correct, round: room.round });
  } catch {
    return send(400, { error: '對戰要求格式有誤。' });
  }
});
server.listen(Number(process.env.PORT || 8787), process.env.HOST || '0.0.0.0');

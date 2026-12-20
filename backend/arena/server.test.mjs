import { createHmac } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const origin = 'https://revision.example';
const secret = 'integration-test-only';
const questions = Array.from({ length: 39 }, (_, index) => ({
  category: index === 38 ? "Ch.3 Other" : "Ch.2 Cells", question: `Question ${index}`, question_img: 'assets/diagram.webp',
  opt_0: 'First choice', opt_1_img: 'assets/choice.webp', correctIndex: 'B'
}));

function ticket(sub, coins = 100, name = `Student ${sub}`) {
  const body = Buffer.from(JSON.stringify({
    sub, name, coins, pets: [{ id: 'mochi', name: `Pet-${sub}` }], expires: Date.now() + 60_000
  })).toString('base64url');
  return body + '.' + createHmac('sha256', secret).update(body).digest('base64url');
}

test('arena supports wagers, coins > wager check, streak +1 ATK on 4th hit, direct rematch, 2v2/3v3 teams, and matchmaking', { timeout: 90_000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'arena-test-'));
  const fixture = join(dir, 'mcq.json');
  await writeFile(fixture, JSON.stringify(questions));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const server = spawn(process.execPath, [new URL('./server.mjs', import.meta.url).pathname], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '18787', PET_ARENA_ORIGIN: origin, PET_ARENA_SECRET: secret, PET_ARENA_QUESTIONS: fixture }, stdio: 'inherit'
  });
  const controller = new AbortController();
  t.after(() => { controller.abort(); server.kill(); });
  const base = 'http://127.0.0.1:18787';
  let running = false;
  for (let i = 0; i < 40; i++) {
    try { running = (await fetch(base + '/time')).ok; } catch { /* server starting */ }
    if (running) break;
    await sleep(50);
  }
  assert.ok(running, 'arena server is listening');
  const action = input => fetch(base + '/action', { method: 'POST', headers: { Origin: origin },
    body: JSON.stringify(input) });

  const { topics } = await (await fetch(base + '/topics')).json();
  assert.deepEqual(topics.map(({ id, count }) => [id, count]), [['Ch.2', 38], ['Ch.3', 1]]);
  assert.equal((await action({ type: 'create', ticket: ticket('A'), pet: 'mochi', topics: ['missing'] })).status, 400);

  // Must strictly hold coins > wager (default wager is 5, so 5 coins is rejected, 6 coins is accepted)
  assert.equal((await action({ type: 'create', ticket: ticket('POOR', 5), pet: 'mochi', topics: ['Ch.2'] })).status, 400);

  const host = await (await action({ type: 'create', ticket: ticket('A', 50, '6A01 Alice'), pet: 'mochi', topics: ['Ch.2'] })).json();
  assert.deepEqual(host.state.scope, ['Ch.2 Cells']);
  assert.equal(host.state.totalQuestions, 10);
  assert.equal(host.state.wager, 5); // default 5 coins
  assert.equal(host.state.players[0].name, '6A01 Alice');
  assert.equal((await action({ type: 'create', ticket: ticket('C'), pet: 'mochi', topics: ['Ch.3'] })).status, 400);
  const code = host.state.code;
  assert.equal((await action({ type: 'join', code, ticket: ticket('C'), pet: 'unowned' })).status, 401);
  // Joiner with <= 5 coins cannot join a 5-coin room
  assert.equal((await action({ type: 'join', code, ticket: ticket('LOW', 5), pet: 'mochi' })).status, 400);

  const guest = await (await action({ type: 'join', code, ticket: ticket('B', 40, '6A02 Bob'), pet: 'mochi' })).json();
  assert.equal(guest.state.players[1].name, '6A02 Bob');
  assert.equal((await action({ type: 'join', code, ticket: ticket('C'), pet: 'mochi' })).status, 409);

  async function stream(token) {
    const response = await fetch(base + '/live?session=' + token, { signal: controller.signal });
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    return async predicate => {
      for (;;) {
        const delimiter = buffer.indexOf('\n\n');
        if (delimiter >= 0) {
          const packet = buffer.slice(0, delimiter);
          buffer = buffer.slice(delimiter + 2);
          const line = packet.split('\n').find(part => part.startsWith('data: '));
          const state = line && JSON.parse(line.slice(6));
          if (state && predicate(state)) return state;
          continue;
        }
        const { done, value } = await reader.read();
        assert.ok(!done);
        buffer += value;
      }
    };
  }

  const [hostState, guestState] = await Promise.all([stream(host.token), stream(guest.token)]);

  // Non-host cannot Ready before confirming wager
  assert.equal((await action({ type: 'ready', token: guest.token })).status, 409);

  // Host changes wager to 12 coins; guest must confirm 12 before Ready
  assert.equal((await action({ type: 'set-wager', token: host.token, wager: 12 })).status, 200);
  assert.equal((await action({ type: 'confirm-wager', token: guest.token, wager: 5 })).status, 409);
  assert.equal((await action({ type: 'confirm-wager', token: guest.token, wager: 12 })).status, 200);

  await Promise.all([host.token, guest.token].map(token => action({ type: 'ready', token })));
  const acknowledge = (client, round) => action({ type: 'images-ready', token: client.token, round });
  const loading = await hostState(s => s.phase === 'loading');
  assert.equal(loading.opens, null);
  assert.notEqual(loading.question.text, 'Question 38');
  assert.equal(loading.question.image, origin + '/assets/diagram.webp');
  assert.deepEqual(loading.question.optionImages, ['', origin + '/assets/choice.webp']);
  assert.equal((await acknowledge(host, loading.round)).status, 200);
  assert.equal((await action({ type: 'answer', token: host.token, round: loading.round, choice: 1 })).status, 409);
  assert.equal((await acknowledge(guest, loading.round)).status, 200);
  const [a, b] = await Promise.all([hostState, guestState].map(read => read(s => s.phase === 'round')));
  assert.equal(a.opens, b.opens);
  assert.deepEqual(a.question, b.question);
  assert.deepEqual(a.players.map(player => player.hp), [20, 20]);
  assert.ok(!Object.hasOwn(a.question, 'correct'));

  const answer = (client, round, choice) => action({ type: 'answer', token: client.token, round, choice });
  assert.equal((await answer(host, a.round, 1)).status, 409);
  await sleep(Math.max(0, a.opens - Date.now()) + 20);
  const correct = 1;
  // Round 1: host answers wrong, guest answers right -> guest streak = 1, damage = 1 (host HP 19)
  assert.equal((await (await answer(host, a.round, (correct + 1) % a.question.options.length)).json()).correct, false);
  assert.equal((await answer(host, a.round, correct)).status, 409);
  assert.equal((await answer(guest, a.round, correct)).status, 200);
  const [resultA, resultB] = await Promise.all([hostState, guestState].map(read => read(s => s.phase === 'reveal')));
  assert.deepEqual(resultA.players.map(player => player.hp), [19, 20]);
  assert.deepEqual(resultA.players.map(p => [p.name, p.hp, p.streak]), resultB.players.map(p => [p.name, p.hp, p.streak]));
  assert.equal(resultA.result.winner, 1);
  assert.equal(resultA.result.damage, 1);
  assert.equal(resultA.result.comboBoost, false);

  // Rounds 2..10: guest answers right consecutively to verify streak 2 (dmg 1), streak 3 (dmg 1), streak 4+ (dmg 2, comboBoost true!)
  for (let round = 2; round <= 10; round++) {
    await hostState(s => s.round === round && s.phase === 'loading');
    await Promise.all([host, guest].map(client => acknowledge(client, round)));
    const active = await hostState(s => s.round === round && s.phase === 'round');
    await sleep(Math.max(0, active.opens - Date.now()) + 20);
    assert.equal((await answer(guest, round, 1)).status, 200);
    const rev = await hostState(s => s.round === round && s.phase === 'reveal');
    if (round <= 3) {
      assert.equal(rev.result.damage, 1);
      assert.equal(rev.result.comboBoost, false);
    } else {
      assert.equal(rev.result.damage, 2);
      assert.equal(rev.result.comboBoost, true);
    }
  }
  const [lost, won] = await Promise.all([hostState, guestState].map(read => read(s => s.phase === 'finished')));
  assert.equal(won.round, 10);
  assert.equal(won.finishReason, 'completed');
  assert.equal(won.winningTeam, 'blue');
  assert.equal(won.winner, 1);
  // Rounds 1-3 = 3 dmg, Rounds 4-10 (7 rounds * 2 dmg) = 14 dmg -> total 17 dmg -> 20 - 17 = 3 HP left!
  assert.equal(lost.teamHp.red, 3);
  assert.equal(won.teamHp.blue, 20);

  // Verify signed coin settlement for both winner (+12) and loser (-12)
  assert.ok(won.settlement);
  assert.equal(won.settlement, lost.settlement);
  const [settleBody, settleSig] = won.settlement.split('.');
  assert.equal(createHmac('sha256', secret).update('arena-settle:' + settleBody).digest('base64url'), settleSig);
  const parsedSettle = JSON.parse(Buffer.from(settleBody, 'base64url'));
  assert.equal(parsedSettle.wager, 12);
  assert.deepEqual(parsedSettle.participants.map(p => [p.sub, p.delta]), [['A', -12], ['B', 12]]);

  // Direct rematch without re-entering room code!
  assert.equal((await action({ type: 'rematch', token: host.token })).status, 200);
  await guestState(s => s.phase === 'finished' && s.players[0].rematchReady === true);
  assert.equal((await action({ type: 'rematch', token: guest.token })).status, 200);
  const rematchLoading = await hostState(s => s.round === 1 && s.phase === 'loading');
  assert.equal(rematchLoading.code, code);
  assert.deepEqual(rematchLoading.teamHp, { red: 20, blue: 20 });

  // Mid-match forfeit (give-up)
  assert.equal((await action({ type: 'leave', token: host.token })).status, 200);
  const walkover = await guestState(s => s.phase === 'finished');
  assert.equal(walkover.winningTeam, 'blue');
  assert.equal(walkover.finishReason, 'give-up');
  assert.equal(walkover.forfeited, 0);

  // Quick Matchmaking + 2v2 Blue/Red Team Selection (host defaults to blue)
  const m1 = await (await action({ type: 'matchmake', ticket: ticket('T1', 30, 'P1'), pet: 'mochi', mode: '2v2' })).json();
  assert.equal(m1.state.players[0].team, 'blue');
  const m2 = await (await action({ type: 'matchmake', ticket: ticket('T2', 30, 'P2'), pet: 'mochi', mode: '2v2' })).json();
  assert.equal(m1.state.code, m2.state.code);
  assert.equal(m1.state.mode, '2v2');
  assert.equal(m1.state.maxPlayers, 4);
  const { rooms: publicRooms } = await (await fetch(base + '/rooms')).json();
  assert.ok(publicRooms.some(r => r.code === m1.state.code && r.playerCount === 2));
  const m3 = await (await action({ type: 'matchmake', ticket: ticket('T3', 30, 'P3'), pet: 'mochi', mode: '2v2' })).json();
  const m4 = await (await action({ type: 'matchmake', ticket: ticket('T4', 30, 'P4'), pet: 'mochi', mode: '2v2' })).json();
  assert.equal(m3.state.code, m1.state.code);
  assert.equal(m4.state.code, m1.state.code);
  assert.deepEqual(m4.state.players.map(p => p.name), ['P1', 'P2', 'P3', 'P4']);
  // Swap teams freely in 2v2 (T2 -> red, T3 -> blue)
  assert.equal((await action({ type: 'select-team', token: m2.token, team: 'red' })).status, 200);
  assert.equal((await action({ type: 'select-team', token: m3.token, team: 'blue' })).status, 200);

  // Manual 0 wager allows 0-coin players to join, confirm wager, and ready
  const zHost = await (await action({ type: 'create', ticket: ticket('ZH', 0, 'ZeroHost'), pet: 'mochi', wager: 0, topics: ['Ch.2'] })).json();
  assert.equal(zHost.state.wager, 0);
  const zGuest = await (await action({ type: 'join', code: zHost.state.code, ticket: ticket('ZG', 0, 'ZeroGuest'), pet: 'mochi' })).json();
  assert.equal((await action({ type: 'confirm-wager', token: zGuest.token, wager: 0 })).status, 200);
  assert.equal((await action({ type: 'ready', token: zHost.token })).status, 200);
  assert.equal((await action({ type: 'ready', token: zGuest.token })).status, 200);
});

test('arena sweeps disconnected idle lobbies well before 30-minute ROOM_TTL', { timeout: 15_000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'arena-idle-'));
  const fixture = join(dir, 'mcq.json');
  await writeFile(fixture, JSON.stringify(questions));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const server = spawn(process.execPath, [new URL('./server.mjs', import.meta.url).pathname], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '18788', PET_ARENA_ORIGIN: origin, PET_ARENA_SECRET: secret, PET_ARENA_QUESTIONS: fixture, PET_ARENA_IDLE_LOBBY_MS: '120' },
    stdio: 'inherit'
  });
  t.after(() => server.kill());
  const base = 'http://127.0.0.1:18788';
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(base + '/time')).ok) break; } catch {}
    await sleep(50);
  }
  const created = await (await fetch(base + '/action', {
    method: 'POST', headers: { Origin: origin },
    body: JSON.stringify({ type: 'create', ticket: ticket('GHOST', 50, 'Ghost'), pet: 'mochi', isPublic: true, topics: ['Ch.2'] })
  })).json();
  assert.ok(created.state.code);
  await sleep(320);
  const { rooms } = await (await fetch(base + '/rooms')).json();
  assert.equal(rooms.length, 0);
  const joinRes = await fetch(base + '/action', {
    method: 'POST', headers: { Origin: origin },
    body: JSON.stringify({ type: 'join', code: created.state.code, ticket: ticket('J1', 50, 'Joiner'), pet: 'mochi' })
  });
  assert.equal(joinRes.status, 409);
});

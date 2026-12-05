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

function ticket(sub) {
  const body = Buffer.from(JSON.stringify({
    sub, pets: [{ id: 'mochi', name: sub }], expires: Date.now() + 60_000
  })).toString('base64url');
  return body + '.' + createHmac('sha256', secret).update(body).digest('base64url');
}

test('two live clients share countdown, wrong-answer lock and a single HP deduction', { timeout: 65_000 }, async t => {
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
  const host = await (await action({ type: 'create', ticket: ticket('A'), pet: 'mochi', topics: ['Ch.2'] })).json();
  assert.deepEqual(host.state.scope, ['Ch.2 Cells']);
  assert.equal(host.state.totalQuestions, 10);
  assert.equal((await action({ type: 'create', ticket: ticket('C'), pet: 'mochi', topics: ['Ch.3'] })).status, 400);
  const code = host.state.code;
  assert.equal((await action({ type: 'join', code, ticket: ticket('C'), pet: 'unowned' })).status, 401);
  const guest = await (await action({ type: 'join', code, ticket: ticket('B'), pet: 'mochi' })).json();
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
  assert.equal((await (await answer(host, a.round, (correct + 1) % a.question.options.length)).json()).correct, false);
  assert.equal((await answer(host, a.round, correct)).status, 409);
  assert.equal((await answer(guest, a.round, correct)).status, 200);
  const [resultA, resultB] = await Promise.all([hostState, guestState].map(read => read(s => s.phase === 'reveal')));
  assert.deepEqual(resultA.players.map(player => player.hp), [19, 20]);
  assert.deepEqual(resultA.players, resultB.players);
  assert.equal(resultA.result.winner, 1);

  await hostState(s => s.round === 2 && s.phase === 'loading');
  await Promise.all([host, guest].map(client => acknowledge(client, 2)));
  const next = await hostState(s => s.round === 2 && s.phase === 'round');
  assert.notEqual(next.question.text, 'Question 38');
  await sleep(Math.max(0, next.opens - Date.now()) + 20);
  const responses = await Promise.all([host, guest].map(client => answer(client, next.round, 1)));
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
  const result = await guestState(s => s.round === 2 && s.phase === 'reveal');
  assert.equal(result.players[0].hp + result.players[1].hp, 38);

  for (let round = 3; round <= 10; round++) {
    await hostState(s => s.round === round && s.phase === 'loading');
    await Promise.all([host, guest].map(client => acknowledge(client, round)));
    const active = await hostState(s => s.round === round && s.phase === 'round');
    await sleep(Math.max(0, active.opens - Date.now()) + 20);
    assert.equal((await answer(guest, round, 1)).status, 200);
  }
  const [lost, won] = await Promise.all([hostState, guestState].map(read => read(s => s.phase === 'finished')));
  assert.equal(won.round, 10);
  assert.equal(won.finishReason, 'completed');
  assert.equal(won.winner, 1);
  assert.equal(lost.reward, undefined);
  const [body, signature] = won.reward.split('.');
  assert.equal(createHmac('sha256', secret).update('arena-reward:' + body).digest('base64url'), signature);
  assert.equal(JSON.parse(Buffer.from(body, 'base64url')).sub, 'B');

  const nextHost = await (await action({ type: 'create', ticket: ticket('A'), pet: 'mochi' })).json();
  const nextGuest = await (await action({ type: 'join', ticket: ticket('B'), pet: 'mochi', code: nextHost.state.code })).json();
  const readOpponent = await stream(nextGuest.token);
  assert.equal((await action({ type: 'leave', token: nextHost.token })).status, 200);
  const walkover = await readOpponent(s => s.phase === 'finished');
  assert.equal(walkover.winner, 1);
  assert.equal(walkover.finishReason, 'give-up');
  assert.equal(walkover.forfeited, 0);
});

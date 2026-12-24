// Run from the project folder:  node tests/server.test.mjs
import { spawn } from 'node:child_process';
import assert from 'node:assert';
import { io } from 'socket.io-client';

const PORT = 3999;
const URL = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn('node', ['server/index.js'], {
  env: { ...process.env, PORT, LIVE_SECONDS: '6' }, stdio: ['ignore', 'ignore', 'pipe'],
});
let errors = '';
server.stderr.on('data', (d) => (errors += d));

async function client(name, roomId) {
  const s = io(URL, { transports: ['websocket'], forceNew: true });
  const c = { s, state: null, hits: 0, corrections: 0, epoch: 0, kills: 0 };
  s.on('match:state', (m) => (c.state = m));
  s.on('room:joined', (p) => { c.id = p.playerId; c.team = p.team; c.epoch = p.epoch; c.state = p.snapshot; });
  s.on('round:spawn', (p) => (c.epoch = p.epoch));
  s.on('hit:confirm', (h) => { c.hits += 1; if (h.killed) c.kills += 1; });
  s.on('player:correct', () => (c.corrections += 1));
  await new Promise((r) => s.on('connect', r));
  s.emit('room:join', { roomId, name });
  await sleep(150);
  return c;
}
const me = (c) => c.state.players.find((p) => p.id === c.id);
async function until(fn, ms = 15000) {
  const end = Date.now() + ms;
  while (!fn()) {
    assert(Date.now() < end, `timed out: ${fn}`);
    await sleep(50);
  }
}
const move = (c, x, z, y = 0) => c.s.emit('player:update', { x, y, z, yaw: 0, pitch: 0, epoch: c.epoch });
// Walk in legal steps (about sprint speed)
async function walk(c, points) {
  let { x, z } = me(c);
  for (const [tx, tz] of points) {
    while (Math.hypot(tx - x, tz - z) > 0.01) {
      const d = Math.hypot(tx - x, tz - z);
      const k = Math.min(1, 0.45 / d);
      x += (tx - x) * k; z += (tz - z) * k;
      move(c, x, z);
      await sleep(50);
    }
  }
  await sleep(400);
}
const shootAt = (c, target) => {
  const a = me(c), b = me(target);
  const v = { x: b.x - a.x, y: 1.1 - 1.68, z: b.z - a.z };
  const l = Math.hypot(v.x, v.y, v.z);
  c.s.emit('player:shoot', { dir: { x: v.x / l, y: v.y / l, z: v.z / l }, epoch: c.epoch });
};
const pass = (t) => console.log('ok -', t);

try {
  await sleep(700);
  const a = await client('Anu', 'T1');
  assert.equal(a.state.phase, 'waiting');
  pass('a lone player waits instead of winning rounds');
  const b = await client('Binu', 'T1');
  assert.equal(a.state.phase, 'prep');
  assert.equal(a.state.barriersActive, true);
  assert.notEqual(a.team, b.team);
  pass('second player starts round 1 with barriers up');

  // Malformed input
  for (const s of [a.s, b.s]) {
    for (const ev of ['room:join', 'player:select_weapon', 'player:update', 'player:shoot', 'player:reload', 'match:rematch']) {
      s.emit(ev);
      for (const bad of [null, 5, 'x', [], {}, { roomId: {}, name: 7 }, { dir: null, epoch: 1 }, { weapon: '__proto__' }]) s.emit(ev, bad);
    }
  }
  await sleep(300);
  assert.equal(server.exitCode, null);
  assert.equal((await fetch(`${URL}/health`)).status, 200);
  pass('malformed messages do not crash the server');

  const red = a.team === 'red' ? a : b;
  const blue = red === a ? b : a;
  const before = me(red);
  move(red, before.x, 0);
  await sleep(200);
  assert(red.corrections > 0 && me(red).z === before.z);
  pass('teleporting through the barrier is rejected');

  shootAt(red, blue);
  await until(() => red.state.phase === 'live');
  assert.equal(red.state.barriersActive, false);
  assert.equal(me(blue).hp, 100);
  pass('no damage during preparation; barriers drop when fighting starts');

  blue.s.emit('player:shoot', { hitPlayerId: red.id, headshot: true, epoch: blue.epoch });
  red.s.emit('match:rematch');
  await sleep(200);
  assert.equal(me(red).hp, 100);
  assert.equal(red.state.round, 1);
  pass('claimed hits and mid-match rematches are ignored');

  // Time runs out with nobody hit: round 1 is drawn
  await until(() => red.state.round === 2);
  assert.equal(red.state.lastRoundWinner, null);
  assert.deepEqual(red.state.scores, { red: 0, blue: 0 });
  red.s.emit('player:select_weapon', { weapon: 'ak47' });
  await sleep(200);
  assert.equal(me(red).weapon, 'ak47');
  assert.equal(me(blue).weapon, 'pistol');
  pass('weapon choice works in round 2 preparation');

  // Fire-rate limit: a burst of 30 pistol shots may only land a few
  await until(() => red.state.phase === 'live');
  blue.s.emit('player:select_weapon', { weapon: 'ak47' });
  // Both walk into the same open lane (the west gully)
  await Promise.all([walk(red, [[-12, -26], [-17.5, -23]]), walk(blue, [[-12, 26], [-17.5, 23]])]);
  assert.equal(me(blue).weapon, 'pistol');
  pass('weapon cannot be changed mid-fight; legal walking is accepted');
  await until(() => red.state.round === 3, 20000);
  await until(() => red.state.phase === 'live');
  await Promise.all([walk(red, [[-12, -26], [-17.5, -23]]), walk(blue, [[-12, 26], [-17.5, 23]])]);
  red.hits = 0;
  // Stand in clear line of sight down the west gully
  for (let i = 0; i < 30; i += 1) shootAt(red, blue);
  await sleep(300);
  assert(red.hits >= 1 && red.hits <= 3, `burst hits: ${red.hits}`);
  pass(`fire rate is enforced (${red.hits} of 30 instant shots counted)`);

  // Red finishes rounds 3, 4 and 5 by elimination
  for (let round = 3; round <= 5; round += 1) {
    await until(() => red.state.round === round && red.state.phase === 'live');
    if (round > 3) await Promise.all([walk(red, [[-12, -26], [-17.5, -23]]), walk(blue, [[-12, 26], [-17.5, 23]])]);
    while (red.state.phase === 'live') { shootAt(red, blue); await sleep(130); }
    assert.equal(red.state.lastRoundWinner, 'red');
    pass(`round ${round}: elimination is scored to red`);
  }
  assert.equal(red.state.phase, 'match_end');
  assert.equal(red.state.winner, 'red');
  assert.deepEqual(red.state.scores, { red: 3, blue: 0 });
  pass('match ends after round 5 with the correct winner');

  red.s.emit('match:rematch');
  await sleep(200);
  assert.equal(red.state.round, 1);
  assert.equal(red.state.phase, 'prep');
  assert.equal(me(red).kills, 0);
  pass('rematch resets the match');

  const c = await client('Cini', 'T1');
  await until(() => red.state.phase === 'live');
  const d = await client('Devu', 'T1');
  assert.equal(me(d).alive, false);
  pass('a mid-round joiner waits for the next round');
  blue.s.close(); c.s.close(); d.s.close();
  await sleep(300);
  assert(['waiting', 'round_end'].includes(red.state.phase));
  pass('match pauses when the opposing team leaves');
  assert.equal(errors, '', errors);
  console.log('\nALL TESTS PASSED');
  process.exitCode = 0;
} catch (e) {
  console.error('FAILED:', e.message, errors);
  process.exitCode = 1;
} finally {
  server.kill();
  setTimeout(() => process.exit(), 200);
}

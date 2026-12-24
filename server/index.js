import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';
import { SPAWNS } from './map.js';
import { EYE_HEIGHT, rayPlayer, rayWorld, crossesWall } from './physics.js';

const PORT = Number(process.env.PORT || 3001);
// Comma-separated list of allowed site origins, e.g. https://gully.example.com (empty = any)
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);

const TOTAL_ROUNDS = 5;
const LIVE_ROUND_SECONDS = Number(process.env.LIVE_SECONDS) || 90;
const ROUND_END_SECONDS = 3;
const MAX_PLAYERS_PER_ROOM = 8;
const MAX_ROOMS = 100;

const ROUND_CONFIGS = [
  { title: 'PISTOL ROUND', rule: 'pistol', prepSeconds: 4 },
  { title: 'CHOICE ROUND', rule: 'choice', prepSeconds: 6 },
  { title: 'AK-47 ROUND', rule: 'ak47', prepSeconds: 4 },
  { title: 'AK-47 ROUND', rule: 'ak47', prepSeconds: 4 },
  { title: 'FINAL ROUND', rule: 'ak47', prepSeconds: 4 },
];

// cooldown/reload must match WEAPON_STATS in src/game/GullyEngine.ts
const WEAPONS = {
  pistol: { body: 34, head: 65, mag: 12, reserve: 48, cooldown: 240, reload: 1050 },
  ak47: { body: 28, head: 62, mag: 30, reserve: 90, cooldown: 115, reload: 1400 },
};

const MAX_SPEED = 9.4;          // sprint speed
const MOVE_BUDGET_CAP = 6;      // metres of slack for network bunching
const BARRIER_Z = 21.75;
const MAX_REWIND_MS = 250;      // lag compensation limit
const JITTER_MS = 150;

const app = express();
app.use(cors(ALLOWED_ORIGINS.length ? { origin: ALLOWED_ORIGINS } : {}));
const rooms = new Map();
app.get('/health', (_req, res) => {
  res.json({ ok: true, game: 'GULLY OPS — KERALA EDITION', rooms: rooms.size });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: ALLOWED_ORIGINS.length ? ALLOWED_ORIGINS : '*', methods: ['GET', 'POST'] },
  maxHttpBufferSize: 4096,
  // CORS alone does not stop WebSocket connections, so check the origin here too
  allowRequest: (req, cb) =>
    cb(null, !ALLOWED_ORIGINS.length || ALLOWED_ORIGINS.includes(req.headers.origin)),
});

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const roundCfg = (n) => ROUND_CONFIGS[Math.max(0, Math.min(ROUND_CONFIGS.length - 1, n - 1))];
const defaultWeapon = (rule) => (rule === 'ak47' ? 'ak47' : 'pistol');

function cleanRoomId(raw) {
  const s = typeof raw === 'string' ? raw : '';
  return s.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16) || 'KERALA-1';
}

function cleanName(raw) {
  const s = typeof raw === 'string' ? raw : '';
  return s.replace(/[\p{Cc}\p{Cf}<>]/gu, '').trim().slice(0, 14) || 'Machan';
}

function getOrCreateRoom(id) {
  let room = rooms.get(id);
  if (!room) {
    if (rooms.size >= MAX_ROOMS) return null;
    room = {
      id,
      round: 1,
      phase: 'waiting', // waiting | prep | live | round_end | match_end
      phaseEndsAt: 0,
      sentSeconds: -1,
      scores: { red: 0, blue: 0 },
      lastRoundWinner: null,
      winner: null,
      players: new Map(),
    };
    rooms.set(id, room);
  }
  return room;
}

const secondsLeft = (room) =>
  room.phaseEndsAt ? Math.max(0, Math.ceil((room.phaseEndsAt - Date.now()) / 1000)) : 0;

// Only these fields ever leave the server
function publicPlayer(p) {
  const { id, name, team, weapon, x, y, z, yaw, pitch, hp, maxHp, kills, deaths, alive, moving, sprinting } = p;
  return { id, name, team, weapon, x, y, z, yaw, pitch, hp, maxHp, kills, deaths, alive, moving, sprinting };
}

function snapshot(room) {
  const cfg = roundCfg(room.round);
  return {
    roomId: room.id,
    round: room.round,
    totalRounds: TOTAL_ROUNDS,
    roundRule: cfg.rule,
    roundTitle: cfg.title,
    phase: room.phase,
    phaseTimeLeft: secondsLeft(room),
    barriersActive: room.phase === 'waiting' || room.phase === 'prep',
    scores: { ...room.scores },
    lastRoundWinner: room.lastRoundWinner,
    winner: room.winner,
    players: Array.from(room.players.values(), publicPlayer),
  };
}

function broadcast(room) {
  room.sentSeconds = secondsLeft(room);
  io.to(room.id).emit('match:state', snapshot(room));
}

const teamCount = (room, team) => [...room.players.values()].filter((p) => p.team === team).length;
const bothTeamsPresent = (room) => teamCount(room, 'red') > 0 && teamCount(room, 'blue') > 0;

function refill(p, weapon) {
  p.weapon = weapon;
  p.ammo = WEAPONS[weapon].mag;
  p.reserve = WEAPONS[weapon].reserve;
  p.reloadDoneAt = 0;
  p.nextShotAt = 0;
}

function placeAtSpawn(room, p) {
  const taken = [...room.players.values()].filter((q) => q !== p && q.team === p.team && q.alive);
  const list = SPAWNS[p.team];
  const sp = list.find((s) => !taken.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < 1)) || list[0];
  Object.assign(p, { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw, pitch: 0, moving: false, sprinting: false });
  p.epoch += 1; // movement and shots sent before this spawn are ignored
  p.moveBudget = MOVE_BUDGET_CAP / 2;
  p.movedAt = Date.now();
  p.history = [];
}

function startRound(room, roundNumber) {
  const cfg = roundCfg(roundNumber);
  room.round = roundNumber;
  room.phase = 'prep';
  room.phaseEndsAt = Date.now() + cfg.prepSeconds * 1000;
  room.lastRoundWinner = null;

  for (const p of room.players.values()) p.alive = false; // frees every spawn point
  for (const p of room.players.values()) {
    p.hp = 100;
    refill(p, defaultWeapon(cfg.rule));
    placeAtSpawn(room, p);
    p.alive = true;
    io.to(p.id).emit('round:spawn', {
      x: p.x, y: p.y, z: p.z, yaw: p.yaw, weapon: p.weapon, epoch: p.epoch,
    });
  }
  broadcast(room);
}

function finishRound(room, winnerTeam) {
  if (room.phase !== 'live') return;
  room.lastRoundWinner = winnerTeam;
  if (winnerTeam === 'red' || winnerTeam === 'blue') room.scores[winnerTeam] += 1;

  if (room.round >= TOTAL_ROUNDS) {
    room.phase = 'match_end';
    room.phaseEndsAt = 0;
    const { red, blue } = room.scores;
    room.winner = red > blue ? 'red' : blue > red ? 'blue' : 'draw';
  } else {
    room.phase = 'round_end';
    room.phaseEndsAt = Date.now() + ROUND_END_SECONDS * 1000;
  }
  broadcast(room);
}

function resetMatch(room) {
  room.scores = { red: 0, blue: 0 };
  room.winner = null;
  room.lastRoundWinner = null;
  room.round = 1;
  for (const p of room.players.values()) {
    p.kills = 0;
    p.deaths = 0;
  }
  io.to(room.id).emit('match:reset');
  startRound(room, 1);
  if (!bothTeamsPresent(room)) enterWaiting(room);
}

// A team is empty: pause, keep the score, and replay this round once someone joins
function enterWaiting(room) {
  room.phase = 'waiting';
  room.phaseEndsAt = 0;
  broadcast(room);
}

function checkTeamWipe(room) {
  if (room.phase !== 'live') return;
  const players = [...room.players.values()];
  const redAlive = players.some((p) => p.team === 'red' && p.alive);
  const blueAlive = players.some((p) => p.team === 'blue' && p.alive);
  if (!redAlive && !blueAlive) finishRound(room, 'draw');
  else if (!redAlive) finishRound(room, 'blue');
  else if (!blueAlive) finishRound(room, 'red');
}

function decideOnTime(room) {
  const tally = { red: [0, 0], blue: [0, 0] }; // [alive, hp]
  for (const p of room.players.values()) {
    if (p.alive) {
      tally[p.team][0] += 1;
      tally[p.team][1] += p.hp;
    }
  }
  const diff = tally.red[0] - tally.blue[0] || tally.red[1] - tally.blue[1];
  finishRound(room, diff > 0 ? 'red' : diff < 0 ? 'blue' : 'draw');
}

function settleReload(p, now) {
  if (!p.reloadDoneAt || now < p.reloadDoneAt) return;
  const load = Math.min(WEAPONS[p.weapon].mag - p.ammo, p.reserve);
  p.ammo += load;
  p.reserve -= load;
  p.reloadDoneAt = 0;
}

// Where a player was at a past moment, so shots match what the shooter saw
function poseAt(p, time) {
  for (let i = p.history.length - 1; i >= 0; i -= 1) {
    if (p.history[i].t <= time) return p.history[i];
  }
  return p.history[0] || p;
}

function removePlayer(room, socket) {
  const p = room.players.get(socket.id);
  if (!p) return;
  room.players.delete(socket.id);
  socket.leave(room.id);
  console.log(`[GULLY OPS] ${p.name} left ${room.id}`);
  if (room.players.size === 0) {
    rooms.delete(room.id);
  } else if (room.phase !== 'match_end' && room.phase !== 'round_end' && !bothTeamsPresent(room)) {
    enterWaiting(room);
  } else {
    checkTeamWipe(room);
    broadcast(room);
  }
}

io.on('connection', (socket) => {
  let room = null;

  // Flood limit: the game sends about 30 messages a second
  let tokens = 180;
  let refilledAt = Date.now();
  let dropped = 0;
  socket.use((_packet, next) => {
    const now = Date.now();
    tokens = Math.min(180, tokens + ((now - refilledAt) / 1000) * 90);
    refilledAt = now;
    if (tokens < 1) {
      dropped += 1;
      if (dropped > 600) socket.disconnect(true);
      return;
    }
    tokens -= 1;
    next();
  });

  // Every handler goes through here: bad payloads are dropped and bugs can't stop the process
  const on = (event, handler) => {
    socket.on(event, (payload) => {
      try {
        handler(isObject(payload) ? payload : {});
      } catch (err) {
        console.error(`[GULLY OPS] ${event} failed:`, err);
      }
    });
  };
  const me = () => room?.players.get(socket.id);

  on('room:join', ({ roomId, name }) => {
    if (typeof name !== 'string' && typeof roomId !== 'string') return;
    const id = cleanRoomId(roomId);
    if (room?.id === id && me()) return;

    const next = getOrCreateRoom(id);
    if (!next) return socket.emit('room:error', { message: 'Server is full. Try again later.' });
    if (next.players.size >= MAX_PLAYERS_PER_ROOM) {
      return socket.emit('room:error', { message: `Room ${id} is full. Pick another room code.` });
    }
    if (room) removePlayer(room, socket);
    room = next;
    socket.join(room.id);

    const team = teamCount(room, 'red') <= teamCount(room, 'blue') ? 'red' : 'blue';
    // Anyone joining mid-round sits out until the next one
    const canSpawn = room.phase === 'waiting' || room.phase === 'prep';
    const player = {
      id: socket.id, name: cleanName(name), team,
      hp: canSpawn ? 100 : 0, maxHp: 100, kills: 0, deaths: 0,
      alive: false, epoch: 0,
    };
    refill(player, defaultWeapon(roundCfg(room.round).rule));
    room.players.set(socket.id, player);
    placeAtSpawn(room, player);
    player.alive = canSpawn;

    socket.emit('room:joined', {
      playerId: socket.id,
      roomId: room.id,
      team,
      epoch: player.epoch,
      snapshot: snapshot(room),
    });
    console.log(`[GULLY OPS] ${player.name} joined ${room.id} (${team})`);

    if (room.phase === 'waiting' && bothTeamsPresent(room)) startRound(room, room.round);
    else broadcast(room);
  });

  on('player:select_weapon', ({ weapon }) => {
    const p = me();
    if (!p || !p.alive || room.phase !== 'prep' || roundCfg(room.round).rule !== 'choice') return;
    if (weapon !== 'pistol' && weapon !== 'ak47') return;
    refill(p, weapon);
    socket.emit('player:weapon', { weapon });
    broadcast(room);
  });

  on('player:update', (data) => {
    const p = me();
    if (!p || !p.alive || data.epoch !== p.epoch) return;
    const { x, y, z, yaw, pitch } = data;
    if (![x, y, z, yaw, pitch].every(isNum)) return;

    const now = Date.now();
    p.moveBudget = Math.min(MOVE_BUDGET_CAP, p.moveBudget + ((now - p.movedAt) / 1000) * MAX_SPEED * 1.2);
    p.movedAt = now;

    const to = { x, y: Math.max(0, Math.min(1.5, y)), z };
    const dist = Math.hypot(to.x - p.x, to.z - p.z);
    const barriers = room.phase === 'waiting' || room.phase === 'prep';
    const pastBarrier = barriers && (p.team === 'red' ? to.z > -BARRIER_Z + 0.05 : to.z < BARRIER_Z - 0.05);
    if (dist > p.moveBudget + 0.05 || pastBarrier || Math.abs(x) > 34 || Math.abs(z) > 40 || crossesWall(p, to)) {
      socket.emit('player:correct', { x: p.x, y: p.y, z: p.z, epoch: p.epoch });
      return;
    }
    p.moveBudget = Math.max(0, p.moveBudget - dist);
    Object.assign(p, to, {
      yaw,
      pitch: Math.max(-1.5, Math.min(1.5, pitch)),
      moving: data.moving === true,
      sprinting: data.sprinting === true,
    });
    p.history.push({ t: now, x: p.x, y: p.y, z: p.z, yaw: p.yaw });
    while (p.history.length > 2 && now - p.history[0].t > 600) p.history.shift();
  });

  on('player:reload', () => {
    const p = me();
    if (!p || !p.alive) return;
    const now = Date.now();
    settleReload(p, now);
    const w = WEAPONS[p.weapon];
    if (p.reloadDoneAt || p.ammo >= w.mag || p.reserve <= 0) return;
    p.reloadDoneAt = now + w.reload - JITTER_MS;
  });

  // The client only says which way it aimed. The server decides what was hit.
  on('player:shoot', ({ dir, viewT, epoch }) => {
    const p = me();
    if (!p || !p.alive || room.phase !== 'live' || epoch !== p.epoch) return;
    if (!isObject(dir) || ![dir.x, dir.y, dir.z].every(isNum)) return;
    const len = Math.hypot(dir.x, dir.y, dir.z);
    if (!(len > 0.5 && len < 1.5)) return;
    const d = [dir.x / len, dir.y / len, dir.z / len];

    const now = Date.now();
    const w = WEAPONS[p.weapon];
    settleReload(p, now);
    if (p.reloadDoneAt || p.ammo <= 0 || now < p.nextShotAt - JITTER_MS) return;
    p.ammo -= 1;
    p.nextShotAt = Math.max(p.nextShotAt, now) + w.cooldown;

    const origin = [p.x, p.y + EYE_HEIGHT, p.z];
    const rewindTo = isNum(viewT) ? Math.max(now - MAX_REWIND_MS, Math.min(now, viewT)) : now;
    let distance = rayWorld(origin, d, 85);
    let target = null;
    let headshot = false;
    for (const q of room.players.values()) {
      if (q.team === p.team || !q.alive) continue;
      const hit = rayPlayer(origin, d, poseAt(q, rewindTo));
      if (hit && hit.t < distance) {
        distance = hit.t;
        target = q;
        headshot = hit.head;
      }
    }

    socket.to(room.id).emit('shot:event', {
      shooterId: p.id,
      shooterTeam: p.team,
      weapon: p.weapon,
      origin: { x: origin[0], y: origin[1] - 0.15, z: origin[2] },
      endPoint: {
        x: origin[0] + d[0] * distance,
        y: origin[1] + d[1] * distance,
        z: origin[2] + d[2] * distance,
      },
      hitPlayerId: target?.id ?? null,
      headshot,
    });
    if (!target) return;

    const damage = headshot ? w.head : w.body;
    target.hp = Math.max(0, target.hp - damage);
    const killed = target.hp <= 0;
    socket.emit('hit:confirm', { targetId: target.id, damage, headshot, killed });
    io.to(target.id).emit('player:damaged', { hp: target.hp, fromId: p.id, damage });

    if (killed) {
      target.alive = false;
      target.deaths += 1;
      p.kills += 1;
      io.to(room.id).emit('kill:feed', {
        id: `${now}-${Math.random().toString(36).slice(2, 6)}`,
        killerId: p.id, killerName: p.name, killerTeam: p.team,
        victimId: target.id, victimName: target.name, victimTeam: target.team,
        weapon: p.weapon, headshot, timestamp: now,
      });
      checkTeamWipe(room);
    }
    broadcast(room);
  });

  on('match:rematch', () => {
    if (me() && room.phase === 'match_end') resetMatch(room);
  });

  on('disconnect', () => {
    if (room) removePlayer(room, socket);
  });
});

function tick(room) {
  const expired = room.phaseEndsAt && Date.now() >= room.phaseEndsAt;
  if (expired && room.phase === 'prep') {
    room.phase = 'live';
    room.phaseEndsAt = Date.now() + LIVE_ROUND_SECONDS * 1000;
    io.to(room.id).emit('round:fight');
    broadcast(room);
  } else if (expired && room.phase === 'live') {
    decideOnTime(room);
  } else if (expired && room.phase === 'round_end') {
    startRound(room, room.round + 1);
    if (!bothTeamsPresent(room)) enterWaiting(room);
  } else if (secondsLeft(room) !== room.sentSeconds) {
    broadcast(room);
  }
}

// Server-owned round clock
setInterval(() => {
  for (const room of rooms.values()) {
    try {
      tick(room);
    } catch (err) {
      console.error(`[GULLY OPS] tick failed in ${room.id}:`, err);
    }
  }
}, 100);

// 20 Hz position broadcast
setInterval(() => {
  for (const room of rooms.values()) {
    io.to(room.id).volatile.emit('players:tick', {
      t: Date.now(),
      players: Array.from(room.players.values(), publicPlayer),
    });
  }
}, 50);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`GULLY OPS — Kerala Edition server running on http://localhost:${PORT}`);
});

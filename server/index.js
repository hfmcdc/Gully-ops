import express from 'express';
import http from 'http';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';

const PORT = Number(process.env.PORT || 3001);
const MATCH_SECONDS = 180;
const SCORE_LIMIT = 5;
const RESPAWN_MS = 3000;
const MAX_PLAYERS = 2;

const WEAPON_DAMAGE = {
  pistol: { body: 34, head: 65 },
  ak47: { body: 28, head: 62 },
};

const SPAWNS = {
  red: [
    { x: -4, y: 0, z: -31, yaw: Math.PI },
    { x: 4, y: 0, z: -31, yaw: Math.PI },
    { x: -9, y: 0, z: -29, yaw: Math.PI },
    { x: 9, y: 0, z: -29, yaw: Math.PI },
  ],
  blue: [
    { x: -4, y: 0, z: 31, yaw: 0 },
    { x: 4, y: 0, z: 31, yaw: 0 },
    { x: -9, y: 0, z: 29, yaw: 0 },
    { x: 9, y: 0, z: 29, yaw: 0 },
  ],
};

const app = express();
app.use(cors());
app.get('/health', (_req, res) => {
  res.json({ ok: true, game: 'GULLY OPS — KERALA EDITION', rooms: rooms.size });
});

app.use(express.static(fileURLToPath(new URL('../dist', import.meta.url))));

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
});

const rooms = new Map();

function getRoom(roomId) {
  const id = String(roomId || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16) || 'KERALA-1';
  if (!rooms.has(id)) {
    rooms.set(id, { id, status: 'waiting', timeRemaining: MATCH_SECONDS, scores: { red: 0, blue: 0 }, winner: null, players: new Map() });
  }
  return rooms.get(id);
}

function snapshot(room) {
  return {
    roomId: room.id,
    status: room.status,
    timeRemaining: room.timeRemaining,
    scoreLimit: SCORE_LIMIT,
    scores: { ...room.scores },
    winner: room.winner,
    players: Array.from(room.players.values()),
  };
}

const sendState = (room) => io.to(room.id).emit('match:state', snapshot(room));

// Open spots across the town used after a death
const RANDOM_SPAWNS = [
  [-30, -33], [-19, -33], [0, -30], [19, -33], [30, -33], [-19, -10], [-8, -16], [0, -15],
  [14, -8], [-30, 4], [-11, 0], [0, 0], [12, 4], [-18, 10], [0, 15], [14, 22],
  [-30, 30], [-19, 33], [0, 30], [19, 33], [30, 33], [30, 0], [-9, 27], [9, -27],
];

// Random spot, preferring ones well away from the other player
function randomSpawn(room, p) {
  const enemies = [...room.players.values()].filter((o) => o.id !== p.id && o.alive);
  const far = RANDOM_SPAWNS.filter(([x, z]) => enemies.every((o) => Math.hypot(o.x - x, o.z - z) > 22));
  const list = far.length ? far : RANDOM_SPAWNS;
  const [x, z] = list[Math.floor(Math.random() * list.length)];
  return { x, y: 0, z, yaw: Math.atan2(x, z) };
}

function respawn(p, sp = SPAWNS[p.team][0]) {
  Object.assign(p, sp, { pitch: 0, hp: 100, alive: true, respawnAt: 0, weapon: p.nextWeapon });
  io.to(p.id).emit('player:respawn', { ...sp, weapon: p.weapon });
}

function resetMatch(room) {
  room.scores = { red: 0, blue: 0 };
  room.winner = null;
  room.timeRemaining = MATCH_SECONDS;
  room.status = room.players.size === MAX_PLAYERS ? 'live' : 'waiting';
  io.to(room.id).emit('match:reset');
  for (const p of room.players.values()) {
    p.kills = 0;
    p.deaths = 0;
    respawn(p);
  }
  sendState(room);
}

function endMatch(room) {
  const { red, blue } = room.scores;
  room.status = 'ended';
  room.winner = red > blue ? 'red' : blue > red ? 'blue' : 'draw';
  sendState(room);
}

io.on('connection', (socket) => {
  let activeRoom = null;

  socket.on('room:join', ({ roomId, name, weapon }) => {
    if (activeRoom) return;
    const room = getRoom(roomId);
    if (room.players.size >= MAX_PLAYERS) {
      socket.emit('room:full');
      return;
    }
    activeRoom = room;
    socket.join(room.id);

    const team = [...room.players.values()].some((p) => p.team === 'red') ? 'blue' : 'red';
    const player = {
      id: socket.id,
      name: String(name || 'Machan').trim().slice(0, 14) || 'Machan',
      team,
      weapon: weapon === 'ak47' ? 'ak47' : 'pistol',
      nextWeapon: weapon === 'ak47' ? 'ak47' : 'pistol',
      ...SPAWNS[team][0],
      pitch: 0,
      hp: 100,
      maxHp: 100,
      kills: 0,
      deaths: 0,
      alive: true,
      respawnAt: 0,
      moving: false,
      sprinting: false,
    };
    room.players.set(socket.id, player);

    socket.emit('room:joined', { playerId: socket.id, roomId: room.id, team, snapshot: snapshot(room) });
    if (room.players.size === MAX_PLAYERS) resetMatch(room);
    else sendState(room);
  });

  // Takes effect at the next respawn or rematch
  socket.on('player:select_weapon', ({ weapon }) => {
    const p = activeRoom?.players.get(socket.id);
    if (p && (weapon === 'pistol' || weapon === 'ak47')) p.nextWeapon = weapon;
  });

  socket.on('player:update', (data) => {
    if (!activeRoom) return;
    const p = activeRoom.players.get(socket.id);
    if (!p || !p.alive) return;
    p.x = Number(data.x) || 0;
    p.y = Number(data.y) || 0;
    p.z = Number(data.z) || 0;
    p.yaw = Number(data.yaw) || 0;
    p.pitch = Number(data.pitch) || 0;
    p.moving = Boolean(data.moving);
    p.sprinting = Boolean(data.sprinting);
  });

  socket.on('player:shoot', ({ origin, endPoint, hitPlayerId, headshot }) => {
    if (!activeRoom || activeRoom.status !== 'live') return;
    const shooter = activeRoom.players.get(socket.id);
    if (!shooter || !shooter.alive) return;

    const weap = shooter.weapon;
    const dmgTable = WEAPON_DAMAGE[weap];

    let validHit = null;
    if (hitPlayerId) {
      const target = activeRoom.players.get(hitPlayerId);
      if (target && target.alive && target.team !== shooter.team) {
        const dmg = headshot ? dmgTable.head : dmgTable.body;
        target.hp = Math.max(0, target.hp - dmg);
        const killed = target.hp <= 0;
        validHit = target.id;

        socket.emit('hit:confirm', {
          targetId: target.id,
          damage: dmg,
          headshot: Boolean(headshot),
          killed,
        });

        io.to(target.id).emit('player:damaged', {
          hp: target.hp,
          fromId: shooter.id,
          damage: dmg,
        });

        if (killed) {
          target.alive = false;
          target.deaths += 1;
          shooter.kills += 1;
          target.respawnAt = Date.now() + RESPAWN_MS;
          activeRoom.scores[shooter.team] += 1;

          io.to(activeRoom.id).emit('kill:feed', {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            killerId: shooter.id,
            killerName: shooter.name,
            killerTeam: shooter.team,
            victimId: target.id,
            victimName: target.name,
            victimTeam: target.team,
            weapon: weap,
            headshot: Boolean(headshot),
            timestamp: Date.now(),
          });

          if (activeRoom.scores[shooter.team] >= SCORE_LIMIT) endMatch(activeRoom);
        }
      }
    }

    socket.to(activeRoom.id).emit('shot:event', {
      shooterId: shooter.id,
      shooterTeam: shooter.team,
      weapon: weap,
      origin,
      endPoint,
      hitPlayerId: validHit,
      headshot: Boolean(headshot),
    });

    io.to(activeRoom.id).emit('match:state', snapshot(activeRoom));
  });

  socket.on('match:rematch', () => {
    if (!activeRoom) return;
    resetMatch(activeRoom);
  });

  socket.on('disconnect', () => {
    if (!activeRoom) return;
    activeRoom.players.delete(socket.id);
    if (activeRoom.players.size === 0) rooms.delete(activeRoom.id);
    else resetMatch(activeRoom);
  });
});

setInterval(() => {
  for (const room of rooms.values()) {
    if (room.status !== 'live') continue;
    for (const p of room.players.values()) {
      if (!p.alive && Date.now() >= p.respawnAt) respawn(p, randomSpawn(room, p));
    }
    room.timeRemaining -= 1;
    if (room.timeRemaining <= 0) endMatch(room);
    else sendState(room);
  }
}, 1000);

// 20 Hz lightweight position broadcast
setInterval(() => {
  for (const room of rooms.values()) {
    if (room.players.size > 0) {
      io.to(room.id).emit('players:tick', Array.from(room.players.values()));
    }
  }
}, 50);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`GULLY OPS — Kerala Edition server running on http://localhost:${PORT}`);
});

import React, { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import TouchControls from './TouchControls';
import { GullyEngine, HudTelemetry, IS_TOUCH } from './game/GullyEngine';
import { MAP_HALF_D, MAP_HALF_W } from './game/mapLayout';
import { fpsSound } from './game/sound';
import {
  HitConfirmPayload,
  KillFeedItem,
  MatchSnapshot,
  PlayerState,
  RoomInitPayload,
  ShotEventPayload,
  Team,
  WeaponId,
} from './types';

function formatClock(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GullyEngine | null>(null);
  const socketRef = useRef<Socket | null>(null);

  // Lobby state
  const [name, setName] = useState(() => `Machan${Math.floor(10 + Math.random() * 89)}`);
  const [roomId, setRoomId] = useState('KERALA-1');
  const [weapon, setWeapon] = useState<WeaponId>('pistol');
  const [connected, setConnected] = useState(false);
  const [inMatch, setInMatch] = useState(false);

  // Player / Match state
  const [myId, setMyId] = useState<string | null>(null);
  const [myTeam, setMyTeam] = useState<Team>('blue');
  const [hp, setHp] = useState(100);
  const [alive, setAlive] = useState(true);
  const [respawnCountdown, setRespawnCountdown] = useState(0);
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);
  const [killFeed, setKillFeed] = useState<KillFeedItem[]>([]);
  const [showTabBoard, setShowTabBoard] = useState(false);

  // Juice / Feedback state
  const [hud, setHud] = useState<HudTelemetry>({
    ammo: 12,
    reserve: 48,
    weapon: 'pistol',
    reloading: false,
    locked: false,
    spread: 0,
    x: 0,
    z: 31,
    yaw: 0,
  });
  const [hitmarkerKey, setHitmarkerKey] = useState(0);
  const [hitHeadshot, setHitHeadshot] = useState(false);
  const [hurtKey, setHurtKey] = useState(0);

  // Initialize 3D Three.js engine & Socket.IO connection
  useEffect(() => {
    if (!hostRef.current) return;

    const serverUrl =
      (import.meta as unknown as { env: Record<string, string> }).env?.VITE_SERVER_URL ||
      undefined; // uses Vite proxy -> localhost:3001 in dev

    const socket = io(serverUrl, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });
    socketRef.current = socket;

    const engine = new GullyEngine(hostRef.current, {
      onSendTransform: (data) => socket.emit('player:update', data),
      onSendShot: (data) => socket.emit('player:shoot', data),
      onTelemetry: (t) => setHud(t),
      onPointerLockChange: () => {},
    });
    engineRef.current = engine;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('room:joined', (payload: RoomInitPayload) => {
      setMyId(payload.playerId);
      setMyTeam(payload.team);
      setSnapshot(payload.snapshot);
      setHp(100);
      setAlive(true);
      setInMatch(true);
      const me = payload.snapshot.players.find((p) => p.id === payload.playerId);
      engine.setIdentity(
        payload.playerId,
        payload.team,
        me?.x ?? 0,
        me?.y ?? 0,
        me?.z ?? 31,
        me?.yaw ?? 0,
        me?.weapon,
      );
      engine.syncPlayers(payload.snapshot.players);
      window.setTimeout(() => engine.requestPointerLock(), 80);
    });

    socket.on('match:state', (snap: MatchSnapshot) => {
      setSnapshot(snap);
      engine.setRoundPhase(snap.status === 'live' ? 'live' : 'prep', false);
      engine.syncPlayers(snap.players);
      const me = snap.players.find((p) => p.id === socket.id);
      if (me) {
        setHp(me.hp);
        setAlive(me.alive);
        engine.setAlive(me.alive);
        if (!me.alive && me.respawnAt > Date.now()) {
          setRespawnCountdown(Math.ceil((me.respawnAt - Date.now()) / 1000));
        } else {
          setRespawnCountdown(0);
        }
      }
      if (snap.status === 'ended') {
        engine.exitPointerLock();
      }
    });

    socket.on('room:full', () => window.alert('That room already has 2 players. Try another room code.'));

    socket.on('players:tick', (players: PlayerState[]) => {
      engine.syncPlayers(players);
    });

    socket.on('shot:event', (evt: ShotEventPayload) => {
      engine.spawnRemoteShot(evt);
    });

    socket.on('hit:confirm', (hit: HitConfirmPayload) => {
      setHitHeadshot(hit.headshot);
      setHitmarkerKey((k) => k + 1);
      fpsSound.playHitmarker(hit.headshot);
      if (hit.killed) {
        fpsSound.playKill();
      }
    });

    socket.on('player:damaged', (data: { hp: number }) => {
      setHp(data.hp);
      setHurtKey((k) => k + 1);
      fpsSound.playHurt();
    });

    socket.on('player:respawn', (sp: { x: number; y: number; z: number; yaw: number; weapon: WeaponId }) => {
      setHp(100);
      setAlive(true);
      setRespawnCountdown(0);
      engine.respawnAt(sp.x, sp.y, sp.z, sp.yaw, sp.weapon);
    });

    socket.on('kill:feed', (item: KillFeedItem) => {
      setKillFeed((prev) => [item, ...prev].slice(0, 5));
    });

    socket.on('match:reset', () => {
      setHp(100);
      setAlive(true);
      setKillFeed([]);
      engine.resetToTeamSpawn();
      window.setTimeout(() => engine.requestPointerLock(), 80);
    });

    return () => {
      engine.dispose();
      socket.disconnect();
    };
  }, []);

  // Tab scoreboard toggle
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Tab' && inMatch) {
        e.preventDefault();
        setShowTabBoard(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Tab') setShowTabBoard(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [inMatch]);

  // Smooth respawn timer countdown
  useEffect(() => {
    if (alive || respawnCountdown <= 0) return;
    const t = window.setTimeout(() => {
      setRespawnCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [alive, respawnCountdown]);

  // Expire kill feed entries
  useEffect(() => {
    if (killFeed.length === 0) return;
    const t = window.setInterval(() => {
      const now = Date.now();
      setKillFeed((prev) => prev.filter((item) => now - item.timestamp < 6000));
    }, 1000);
    return () => window.clearInterval(t);
  }, [killFeed.length]);

  const chooseWeapon = (w: WeaponId) => {
    setWeapon(w);
    socketRef.current?.emit('player:select_weapon', { weapon: w });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!inMatch) return;
      if (e.code === 'Digit1') chooseWeapon('pistol');
      if (e.code === 'Digit2') chooseWeapon('ak47');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inMatch]);

  const weaponPicker = (
    <div className="weapon-pick">
      {(['pistol', 'ak47'] as WeaponId[]).map((w, i) => (
        <button type="button" key={w} className={weapon === w ? 'on' : ''} onClick={() => chooseWeapon(w)}>
          {IS_TOUCH ? '' : `${i + 1} · `}{w === 'ak47' ? 'AK-47' : 'PISTOL'}
        </button>
      ))}
    </div>
  );

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    fpsSound.unlock();
    if (IS_TOUCH) {
      // Android can go fullscreen and lock landscape; iPhone ignores this and shows the rotate message
      document.documentElement
        .requestFullscreen?.()
        .then(() => (screen.orientation as any).lock?.('landscape'))
        .catch(() => {});
    }
    socketRef.current?.emit('room:join', {
      roomId: roomId.trim() || 'KERALA-1',
      name: name.trim() || 'Machan',
      weapon,
    });
  };

  const handleRematch = () => {
    socketRef.current?.emit('match:rematch');
  };

  const mapToPct = (x: number, z: number) => ({
    left: `${((x + MAP_HALF_W) / (MAP_HALF_W * 2)) * 100}%`,
    top: `${((z + MAP_HALF_D) / (MAP_HALF_D * 2)) * 100}%`,
  });

  const sortedPlayers = [...(snapshot?.players ?? [])].sort((a, b) => b.kills - a.kills);
  const matchEnded = snapshot?.status === 'ended';

  return (
    <div className={`gully-root ${IS_TOUCH ? 'touch' : ''}`}>
      <div className="rotate-hint">↻ Rotate your phone to landscape</div>
      {IS_TOUCH && inMatch && !matchEnded && engineRef.current && <TouchControls engine={engineRef.current} />}
      {/* Live 3D Kerala Town Viewport */}
      <div ref={hostRef} className="canvas-host" />

      {/* Lobby Screen hovering over live rotating Kerala Town flyover */}
      {!inMatch && (
        <section className="lobby-overlay">
          <div className="lobby-brand-kicker">
            <span className={`lobby-dot ${connected ? '' : 'offline'}`} />
            <span>
              {connected
                ? 'MULTIPLAYER SERVER ONLINE · KERALA TOWN'
                : 'CONNECTING TO GAME SERVER...'}
            </span>
          </div>

          <div className="lobby-card">
            <h1 className="lobby-title">
              GULLY <span>OPS</span>
            </h1>
            <p className="lobby-tagline">Your Street. Your Squad. Your Fight.</p>

            <form className="lobby-form" onSubmit={handleJoin}>
              <div className="lobby-row">
                <div>
                  <label className="field-label" htmlFor="go-name">
                    CALLSIGN
                  </label>
                  <input
                    id="go-name"
                    className="lobby-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={14}
                    placeholder="Machan"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="go-room">
                    ROOM CODE
                  </label>
                  <input
                    id="go-room"
                    className="lobby-input"
                    value={roomId}
                    onChange={(e) => setRoomId(e.target.value.toUpperCase())}
                    maxLength={16}
                    placeholder="KERALA-1"
                  />
                </div>
              </div>

              {weaponPicker}

              <button type="submit" className="deploy-btn" disabled={!connected}>
                Create / Join Room
              </button>

              <p className="lobby-hint">
                Both players enter the same room code. First to join creates the room. First to 5
                kills wins.
              </p>
            </form>
          </div>

          <div className="controls-bar">
            <span><strong>WASD</strong> Move</span>
            <span><strong>MOUSE</strong> Aim</span>
            <span><strong>LMB</strong> Shoot</span>
            <span><strong>R</strong> Reload</span>
            <span><strong>SPACE</strong> Jump</span>
            <span><strong>SHIFT</strong> Sprint</span>
            <span><strong>TAB</strong> Scoreboard</span>
            <span><strong>ESC</strong> Release Mouse</span>
          </div>
        </section>
      )}

      {/* Active Match HUD */}
      {inMatch && snapshot && (
        <div className="hud-overlay">
          {/* Compact Radar Minimap */}
          <div className="minimap" aria-hidden="true">
            <div className="minimap-road" style={{ left: '44%', top: 0, width: '14%', height: '100%' }} />
            <div className="minimap-road" style={{ left: 0, top: '46%', width: '100%', height: '8%' }} />
            {snapshot.players.map((p) => {
              if (!p.alive) return null;
              const isSelf = p.id === myId;
              // Show self + teammates (and enemies briefly if close)
              if (!isSelf && p.team !== myTeam) return null;
              const pos = mapToPct(isSelf ? hud.x : p.x, isSelf ? hud.z : p.z);
              return (
                <span
                  key={p.id}
                  className={`minimap-dot ${isSelf ? 'self' : p.team}`}
                  style={pos}
                />
              );
            })}
          </div>

          {/* Center Scoreboard Strip */}
          <div className="score-strip">
            <div className="score-team red">
              <span className="score-team-lbl">RED</span>
              <span className="score-team-val">{snapshot.scores.red}</span>
            </div>
            <div className="score-clock">
              <span className="clock-val">{formatClock(snapshot.timeRemaining)}</span>
              <span className="clock-sub">{snapshot.status === 'waiting' ? 'WAITING FOR PLAYER 2' : `FIRST TO ${snapshot.scoreLimit}`} · {snapshot.roomId}</span>
            </div>
            <div className="score-team blue">
              <span className="score-team-lbl">BLUE</span>
              <span className="score-team-val">{snapshot.scores.blue}</span>
            </div>
          </div>

          {/* Kill Feed */}
          <div className="kill-feed">
            {killFeed.map((item) => (
              <div key={item.id} className="kill-item">
                <span className={item.killerTeam === 'red' ? 'red-name' : 'blue-name'}>
                  {item.killerName}
                </span>
                <span style={{ opacity: 0.7 }}>{item.headshot ? '⌖ HS' : '⟶'}</span>
                <span className={item.victimTeam === 'red' ? 'red-name' : 'blue-name'}>
                  {item.victimName}
                </span>
              </div>
            ))}
          </div>

          {/* Crosshair */}
          {alive && hud.locked && !matchEnded && (
            <div
              className="crosshair"
              style={{ '--spread': `${Math.round(hud.spread * 16)}px` } as React.CSSProperties}
            >
              <span className="ch-line ch-top" />
              <span className="ch-line ch-bot" />
              <span className="ch-line ch-left" />
              <span className="ch-line ch-right" />
              <span className="ch-dot" />
            </div>
          )}

          {/* Hitmarker Flash */}
          {hitmarkerKey > 0 && (
            <div key={hitmarkerKey} className={`hitmarker ${hitHeadshot ? 'head' : ''}`} />
          )}

          {/* Damage Flash */}
          {hurtKey > 0 && <div key={hurtKey} className="hurt-vignette" />}

          {/* Bottom-Left Health */}
          <div className="hud-vitals">
            <div className="hp-top">
              <span className="hp-num" style={hp <= 30 ? { color: '#f87171' } : undefined}>
                {hp}
              </span>
              <span className={`team-pill ${myTeam}`}>
                {myTeam} squad · {snapshot.players.length} online
              </span>
            </div>
            <div className="hp-track">
              <div
                className={`hp-fill ${hp <= 30 ? 'low' : ''}`}
                style={{ width: `${Math.max(0, Math.min(100, hp))}%` }}
              />
            </div>
          </div>

          {/* Bottom-Right Ammo */}
          <div className="hud-ammo">
            <div className="ammo-main">
              {hud.ammo}
              <small>/ {hud.reserve}</small>
            </div>
            <div className="ammo-sub">
              {hud.reloading ? 'RELOADING...' : `${hud.weapon === 'ak47' ? 'AK-47' : 'PISTOL'} · [R] RELOAD`}
            </div>
          </div>

          {/* Respawn Banner */}
          {!alive && !matchEnded && (
            <div className="respawn-banner">
              <h2>ELIMINATED</h2>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.86rem', marginTop: 6 }}>
                Respawning in {respawnCountdown || 1}s...
              </p>
              {weaponPicker}
            </div>
          )}

          {/* Click to Lock Mouse Prompt */}
          {!hud.locked && !matchEnded && (
            <div
              className="lock-banner"
              onClick={() => engineRef.current?.requestPointerLock()}
            >
              <div className="lock-card">
                <h2>CLICK TO PLAY</h2>
                <p style={{ fontSize: '0.86rem', color: 'var(--muted)' }}>
                  Locks mouse for FPS aiming · Press <strong>ESC</strong> anytime to release
                </p>
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: '#f4c430', marginTop: 4 }}>
                  ROOM: {snapshot.roomId} · TEAM: {myTeam.toUpperCase()} · {snapshot.players.length} PLAYER(S)
                </p>
              </div>
            </div>
          )}

          {/* Tab Scoreboard */}
          {showTabBoard && !matchEnded && (
            <div className="modal-center">
              <div className="scoreboard">
                <h2>{snapshot.roomId} · SCOREBOARD</h2>
                <table className="sb-table">
                  <thead>
                    <tr>
                      <th>PLAYER</th>
                      <th>TEAM</th>
                      <th>KILLS</th>
                      <th>DEATHS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedPlayers.map((p) => (
                      <tr key={p.id}>
                        <td style={{ fontWeight: p.id === myId ? 700 : 400 }}>
                          {p.name} {p.id === myId ? '(YOU)' : ''}
                        </td>
                        <td style={{ color: p.team === 'red' ? '#f87171' : '#60a5fa' }}>
                          {p.team.toUpperCase()}
                        </td>
                        <td>{p.kills}</td>
                        <td>{p.deaths}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Match End Screen */}
          {matchEnded && (
            <div className="modal-center">
              <div className="scoreboard">
                <h2
                  style={{
                    color:
                      snapshot.winner === 'red'
                        ? '#f87171'
                        : snapshot.winner === 'blue'
                          ? '#60a5fa'
                          : '#f4c430',
                  }}
                >
                  {snapshot.winner === 'draw'
                    ? 'MATCH DRAW'
                    : `${snapshot.winner?.toUpperCase()} SQUAD WINS!`}
                </h2>
                <p
                  style={{
                    textAlign: 'center',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--muted)',
                  }}
                >
                  FINAL SCORE: RED {snapshot.scores.red} — {snapshot.scores.blue} BLUE
                </p>
                <table className="sb-table">
                  <thead>
                    <tr>
                      <th>PLAYER</th>
                      <th>TEAM</th>
                      <th>K</th>
                      <th>D</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedPlayers.map((p) => (
                      <tr key={p.id}>
                        <td>{p.name}</td>
                        <td style={{ color: p.team === 'red' ? '#f87171' : '#60a5fa' }}>
                          {p.team.toUpperCase()}
                        </td>
                        <td>{p.kills}</td>
                        <td>{p.deaths}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {weaponPicker}
                <button type="button" className="deploy-btn" onClick={handleRematch}>
                  Rematch — Play Again
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

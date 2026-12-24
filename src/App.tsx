import React, { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { GullyEngine, HudTelemetry } from './game/GullyEngine';
import { MAP_HALF_D, MAP_HALF_W } from './game/mapLayout';
import { fpsSound } from './game/sound';
import {
  HitConfirmPayload,
  KillFeedItem,
  MatchSnapshot,
  PlayerState,
  RoomInitPayload,
  ShotEventPayload,
  SpawnPayload,
  Team,
  WeaponId,
} from './types';

const WEAPON_LABEL: Record<WeaponId, string> = { pistol: 'Pistol', ak47: 'AK-47' };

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
  const [connected, setConnected] = useState(false);
  const [inMatch, setInMatch] = useState(false);

  // Player / Match state
  const [myId, setMyId] = useState<string | null>(null);
  const [myTeam, setMyTeam] = useState<Team>('blue');
  const [hp, setHp] = useState(100);
  const [alive, setAlive] = useState(true);
  const [joinError, setJoinError] = useState('');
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
      onReload: () => socket.emit('player:reload'),
      onTelemetry: (t) => setHud(t),
      onPointerLockChange: () => {},
    });
    engineRef.current = engine;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => {
      // The server has dropped us from the room, so go back to the lobby
      setConnected(false);
      setInMatch(false);
      setSnapshot(null);
      setKillFeed([]);
      engine.setMatchMode(false);
      engine.syncPlayers([]);
    });
    socket.on('room:error', (e: { message: string }) => setJoinError(e.message));

    const applyState = (snap: MatchSnapshot) => {
      setSnapshot(snap);
      engine.setRoundPhase(snap.phase, snap.barriersActive);
      engine.syncPlayers(snap.players);
      const me = snap.players.find((p) => p.id === socket.id);
      if (me) {
        setHp(me.hp);
        setAlive(me.alive);
        engine.setAlive(me.alive);
      }
      if (snap.phase === 'match_end') engine.exitPointerLock();
    };

    socket.on('room:joined', (payload: RoomInitPayload) => {
      const me = payload.snapshot.players.find((p) => p.id === payload.playerId);
      if (!me) return;
      setJoinError('');
      setMyId(payload.playerId);
      setMyTeam(payload.team);
      setKillFeed([]);
      setInMatch(true);
      engine.setIdentity(
        payload.playerId, payload.team, me.x, me.y, me.z, me.yaw, me.weapon, payload.epoch, me.alive,
      );
      applyState(payload.snapshot);
      window.setTimeout(() => engine.requestPointerLock(), 80);
    });

    socket.on('match:state', applyState);

    socket.on('players:tick', (tick: { t: number; players: PlayerState[] }) => {
      engine.setServerTime(tick.t);
      engine.syncPlayers(tick.players);
    });

    socket.on('round:spawn', (sp: SpawnPayload) => {
      setHp(100);
      setAlive(true);
      engine.respawnAt(sp.x, sp.y, sp.z, sp.yaw, sp.weapon, sp.epoch);
    });

    socket.on('round:fight', () => fpsSound.playReload());

    socket.on('player:weapon', (w: { weapon: WeaponId }) => engine.setWeapon(w.weapon));

    socket.on('player:correct', (c: { x: number; y: number; z: number; epoch: number }) => {
      engine.correctPosition(c.x, c.y, c.z, c.epoch);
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

    socket.on('kill:feed', (item: KillFeedItem) => {
      // Use local arrival time so a wrong device clock can't hide the feed
      setKillFeed((prev) => [{ ...item, timestamp: Date.now() }, ...prev].slice(0, 5));
    });

    socket.on('match:reset', () => {
      setKillFeed([]);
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

  // Round 2 weapon choice: keys 1 and 2 work while the mouse is locked
  const canChoose = snapshot?.phase === 'prep' && snapshot.roundRule === 'choice' && alive;
  const chooseWeapon = (weapon: WeaponId) => socketRef.current?.emit('player:select_weapon', { weapon });
  useEffect(() => {
    if (!canChoose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Digit1') chooseWeapon('pistol');
      if (e.code === 'Digit2') chooseWeapon('ak47');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canChoose]);

  // Expire kill feed entries
  useEffect(() => {
    if (killFeed.length === 0) return;
    const t = window.setInterval(() => {
      const now = Date.now();
      setKillFeed((prev) => prev.filter((item) => now - item.timestamp < 6000));
    }, 1000);
    return () => window.clearInterval(t);
  }, [killFeed.length]);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    fpsSound.unlock();
    setJoinError('');
    socketRef.current?.emit('room:join', {
      roomId: roomId.trim() || 'KERALA-1',
      name: name.trim() || 'Machan',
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
  const matchEnded = snapshot?.phase === 'match_end';
  const phaseLabel = {
    waiting: 'Waiting for an opponent',
    prep: 'Get ready',
    live: 'Fight',
    round_end: 'Round over',
    match_end: 'Match over',
  };

  return (
    <div className="gully-root">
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

              <button type="submit" className="deploy-btn" disabled={!connected}>
                Join match
              </button>

              <p className="lobby-hint">
                Open a second browser window on the same URL &amp; room code (
                <strong style={{ color: '#f4c430' }}>{roomId || 'KERALA-1'}</strong>) to play real
                Red vs Blue multiplayer. A match is five rounds; most rounds won takes it.
              </p>
              {joinError && <p className="join-error" role="alert">{joinError}</p>}
            </form>
          </div>

          <div className="controls-bar">
            <span><strong>WASD</strong> Move</span>
            <span><strong>MOUSE</strong> Aim</span>
            <span><strong>LMB</strong> Shoot</span>
            <span><strong>R</strong> Reload</span>
            <span><strong>1 / 2</strong> Pick weapon (round 2)</span>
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
              <span className="clock-val">
                {snapshot.phase === 'waiting' || matchEnded ? '--:--' : formatClock(snapshot.phaseTimeLeft)}
              </span>
              <span className="clock-sub">
                ROUND {snapshot.round}/{snapshot.totalRounds} · {phaseLabel[snapshot.phase].toUpperCase()}
              </span>
              <span className="clock-sub">{snapshot.roundTitle} · {snapshot.roomId}</span>
            </div>
            <div className="score-team blue">
              <span className="score-team-lbl">BLUE</span>
              <span className="score-team-val">{snapshot.scores.blue}</span>
            </div>
          </div>

          {/* Round announcements */}
          {(snapshot.phase === 'waiting' || snapshot.phase === 'prep' || snapshot.phase === 'round_end') && (
            <div className="round-banner" role="status">
              <h2>
                {snapshot.phase === 'waiting' && 'Waiting for an opponent'}
                {snapshot.phase === 'prep' && `${snapshot.roundTitle} starts in ${snapshot.phaseTimeLeft}`}
                {snapshot.phase === 'round_end' &&
                  (snapshot.lastRoundWinner === 'draw'
                    ? 'Round drawn'
                    : `${snapshot.lastRoundWinner?.toUpperCase()} wins round ${snapshot.round}`)}
              </h2>
              {snapshot.phase === 'waiting' && <p>Share room code {snapshot.roomId}</p>}
              {canChoose && (
                <div className="weapon-choice">
                  {(['pistol', 'ak47'] as const).map((w, i) => (
                    <button
                      key={w}
                      type="button"
                      className={hud.weapon === w ? 'selected' : ''}
                      aria-pressed={hud.weapon === w}
                      onClick={() => chooseWeapon(w)}
                    >
                      {i + 1}. {WEAPON_LABEL[w]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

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
              {hud.reloading ? 'RELOADING...' : `${WEAPON_LABEL[hud.weapon]} · [R] reload`}
            </div>
          </div>

          {/* Respawn Banner */}
          {!alive && !matchEnded && snapshot.phase !== 'round_end' && (
            <div className="respawn-banner">
              <h2>{hp > 0 ? 'SPECTATING' : 'ELIMINATED'}</h2>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.86rem', marginTop: 6 }}>
                You rejoin next round
              </p>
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
                  ROUNDS WON: RED {snapshot.scores.red} — {snapshot.scores.blue} BLUE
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

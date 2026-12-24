# GULLY OPS — Kerala Town 3D Multiplayer FPS

*Your Street. Your Squad. Your Fight.*

A browser-based 3D first-person five-round team shooter set in a sunlit fictional **Kerala town**, powered by **Three.js**, **React + Vite**, **Node.js**, and **Socket.IO**.

## Quick Start (Two Terminals)

### 1. Start the Multiplayer Server (port 3001)
```bash
cd gully-ops/server
npm install
npm start
```

### 2. Start the Frontend Client (port 5174)
```bash
cd gully-ops
npm install
npm run dev
```

Open **`http://localhost:5174`** in **two browser windows** (or share your LAN IP) using the same room code (e.g. `KERALA-1`) to test real **Red vs Blue** multiplayer immediately.

## Controls
- **W A S D** — Move
- **Mouse** — Look & Aim (click screen to lock)
- **Left Click** — Shoot
- **R** — Reload
- **1 / 2** — Pistol or AK-47 (round 2 preparation)
- **Space** — Jump
- **Shift** — Sprint
- **Tab** — Hold for Scoreboard
- **Esc** — Release mouse

## Match Rules
- A match starts once both teams have a player. Up to 8 players per room.
- Five rounds: pistol, choice, then three AK-47 rounds. All five are played.
- A round ends when a team is eliminated, or after 90 seconds (more players alive wins, then more total HP).
- Players who are eliminated or join mid-round come back next round.

## Tests
```bash
node tests/server.test.mjs
```
Takes about a minute and uses port 3999.

## Security
The server decides hits, damage, ammo, fire rate and movement limits.
It does **not** stop aimbots or wallhacks (every client receives all player positions),
and there are no accounts, bans or per-IP limits.
If you change the map or weapon stats, update `server/map.js` and `WEAPONS` in `server/index.js` too.

## Map Landmarks — Kerala Town
- **Chayakkada (Tea Shop)** — sloped Mangalore-tile roof, teal timber columns, glowing bulb, signage (`CHAYA & SNACKS`)
- **Bus Stop Shelter** — concrete/red canopy, bench, `KOCHI ⇄ THRISSUR` board
- **Narrow Gully & Kerala Houses** — pastel mustard, terracotta, teal & cream plaster houses with verandas
- **Central Junction** — laterite cover walls, market crates, parked Yellow-Green Auto-Rickshaws & Kerala Mini-Bus
- **Coconut Trees & Electric Poles** — swaying palm fronds and sagging overhead power wires

## Deploying
- **Frontend (`gully-ops/`)** → Deploy to **Vercel**. Set environment variable `VITE_SERVER_URL` to your hosted Socket.IO server URL.
- **Multiplayer Server (`gully-ops/server/`)** → Deploy to **Render**, **Railway**, or **Fly.io** (`npm start`, listens on `process.env.PORT`). Set `ALLOWED_ORIGINS` to your frontend URL (comma-separated for several).
- Deploy the server and frontend together: older clients don't work with this server.

# GULLY OPS — Kerala Town 3D Multiplayer FPS

*Your Street. Your Squad. Your Fight.*

A browser-based 3D first-person Team Deathmatch shooter set in a sunlit fictional **Kerala town**, powered by **Three.js**, **React + Vite**, **Node.js**, and **Socket.IO**.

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
- **Space** — Jump
- **Shift** — Sprint
- **Tab** — Hold for Scoreboard
- **Esc** — Release mouse

## Map Landmarks — Kerala Town
- **Chayakkada (Tea Shop)** — sloped Mangalore-tile roof, teal timber columns, glowing bulb, signage (`CHAYA & SNACKS`)
- **Bus Stop Shelter** — concrete/red canopy, bench, `KOCHI ⇄ THRISSUR` board
- **Narrow Gully & Kerala Houses** — pastel mustard, terracotta, teal & cream plaster houses with verandas
- **Central Junction** — laterite cover walls, market crates, parked Yellow-Green Auto-Rickshaws & Kerala Mini-Bus
- **Coconut Trees & Electric Poles** — swaying palm fronds and sagging overhead power wires

## Deploying
- **Frontend (`gully-ops/`)** → Deploy to **Vercel**. Set environment variable `VITE_SERVER_URL` to your hosted Socket.IO server URL.
- **Multiplayer Server (`gully-ops/server/`)** → Deploy to **Render**, **Railway**, or **Fly.io** (`npm start`, listens on `process.env.PORT`).

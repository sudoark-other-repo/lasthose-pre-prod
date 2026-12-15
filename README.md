# LastHope App (`frontend` + `backend`)

Self-contained bundle combining the `ui-v3` landing frontend and the `stream-server` WebSocket/HTTP backend.

## Structure
- `frontend/` — Vite + React + Tailwind landing page & live call UI (`loved` and `divine` variants).
- `backend/` — Node HTTP + WebSocket server (`/api/landing-avatars`, `/api/avatars/*`, `/ws/stream`, and static `frontend/dist` in production).
- `vendor/` — Prebuilt `mesh-avatar.tgz` and `mesh-avatar-stream-engine.tgz` tarballs.

## Commands
- Development (separate frontend & backend):
  - `yarn --cwd lasthope-app dev:backend` (port `3001`)
  - `yarn --cwd lasthope-app dev:frontend` (Vite proxy to `:3001`)
- Production (single server serving API/WS + built `frontend/dist`):
  - `yarn --cwd lasthope-app build`
  - `yarn --cwd lasthope-app start`

## Avatar Configuration
- Edit `backend/landing-avatars.json` (`loved` and `divine` lists) or call `PUT /api/landing-avatars`.
- Optional env overrides: `AVATARS_DIR`, `LANDING_AVATAR_IDS_LOVED`, `LANDING_AVATAR_IDS_DIVINE`, `ELEVENLABS_API_KEY`, `DEMO_AGENT_IDS`.

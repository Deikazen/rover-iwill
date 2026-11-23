# AGENTS.md

ROVER IWILL is an ESP32 rover ground-control station split into two independent apps (no monorepo tooling):

- `backend/` — FastAPI + SQLAlchemy + Supabase Postgres/Storage (Python).
- `frontend/` — Next.js 15 App Router, React 19, Tailwind CSS v4, TypeScript.

Root `README.md` is the real setup/API reference (written in Indonesian). `frontend/README.md` is leftover Cruip template docs, not project docs.

## Commands

Backend — always run from `backend/`; imports use `app.*`, so the CWD must be the backend directory:

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install fastapi uvicorn sqlalchemy psycopg2-binary python-dotenv requests websockets
python seed.py           # creates tables + seeds rover data; --clear wipes first
python main.py           # uvicorn on 127.0.0.1:8000 with reload=True
python migration.py      # hand-written idempotent ALTER TABLE for telemetry columns
```

- There is no `requirements.txt`, `pyproject.toml`, Alembic, or Python test suite. The README `pip install` list is the de-facto manifest.
- The video receiver is a standalone blocking OpenCV script, not part of FastAPI: install `opencv-python numpy`, then `python app\services\receiver.py` (listens on UDP 5005).

Frontend — run from `frontend/`:

```powershell
cd frontend
pnpm install
pnpm dev     # http://localhost:3001 — dev script pins port 3001 with Turbopack
pnpm lint    # next lint
pnpm build
```

- `pnpm@10.15.1` is declared in `package.json`; a stale `package-lock.json` also exists — use pnpm.
- No test suite and no CI workflows. Verify changes with lint/build plus a manual dashboard check.

## Environment

`backend/.env` (gitignored) must use these exact lowercase DB keys: `user`, `password`, `host`, `port`, `dbname`, plus `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_BUCKET` (defaults to `media`). `app/core/database.py` builds the connection URL from those lowercase names and connects at import time; do not rename them to uppercase. `load_dotenv()` resolves from the CWD, which is another reason to start the backend from `backend/`.

## Architecture notes

- `backend/app/services/rover_service.py` is a module-level singleton owning the only backend→ESP32 WebSocket (`ws://<ip>:81`). Browser pages attach to `/rover/ws` and receive `{type:"status",data:...}` broadcasts. Do not introduce per-request ESP32 connections.
- The backend sends `h` heartbeat every ~800 ms while idle; the ESP32 failsafe is ~2 s. Command protocol: `w/s/a/d`, `L/R` pulse steer, `c` center, `F<speed>[a|d]` / `B<speed>`, `v<speed>` (PWM 0–150), `x` stop. `rover_service.send_command` mirrors commands into `current_action`; update its parsing when changing the protocol.
- `python main.py` uses `reload=True`: any backend edit restarts the process and drops the ESP32 connection (reconnect from the dashboard).
- The G29/telemetry cockpit is merged into the `/dashboard` control card (`dashboard-content.tsx`): Gamepad API detection, live pedals/wheel, and commands routed through the dashboard's backend WebSocket. `components/pro-telemetry.tsx` (`/telemetry`, `/pro-telemetry`) and `public/telemetry.html` remain standalone direct-browser→ESP32 clients.
- Frontend route groups: `app/(default)/` adds navbar/footer, `app/(auth)/` has its own layout. `(default)/layout.tsx` hides the footer on `/dashboard`.
- Tailwind v4 has no `tailwind.config.*`. Theme tokens, keyframes, and the `@tailwindcss/forms` plugin live in `app/css/style.css` (`@theme`).
- `next.config.js` is empty (no `remotePatterns`) and all `next/image` usages import local files from `public/`. Use plain `<img>` for remote feeds (the dashboard does) unless you add remote config.
- Path alias `@/*` maps to the `frontend/` root, not a `src/` directory.

## Gotchas

- Hardware endpoints are hardcoded in multiple places, not env vars: ESP32 `192.168.1.132:81` (backend service default, dashboard state, pro-telemetry state) and Raspberry Pi `10.42.0.1` with MJPEG at `http://<pi>:5000/video1|video2` (`dashboard-content.tsx` constants). Update every occurrence.
- Drive/command logic is duplicated in `dashboard-content.tsx` (keyboard WASD/arrows, q/e pulse steer, space/x stop) and `pro-telemetry.tsx` (keyboard + Logitech G29 gamepad). Keep both in sync.
- Much of the dashboard telemetry is simulated (speed, ping, FPS, radar sweep, logs, battery, temperatures). Only `connected`, `current_action`, `target_speed`, `speed_bts`, and `rpm` come from the backend — don't treat simulated values as broken wiring.
- Sign-in, sign-up, and reset-password pages exist, but FastAPI has no auth endpoints. Don't assume an auth layer.
- CORS is `allow_origins=["*"]` for development; the direct browser→ESP32 telemetry page also depends on permissive setup.
- User-facing copy, logs, and many backend responses are in Indonesian; match that style for new strings.

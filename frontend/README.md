# Frontend ROVER IWILL

Frontend Next.js 15 (App Router, React 19, Tailwind CSS v4, TypeScript) untuk
landing page dan dashboard kendali rover. Setup lengkap dan referensi API ada
di `../README.md`.

## Menjalankan

```powershell
npm install
npm run dev     # http://localhost:3001 (Turbopack, port dipatok di script dev)
```

Perintah lain:

```powershell
npm run lint
npm run build
npm run start
```

Gunakan **npm** dan `package-lock.json` (bukan pnpm/yarn).

## Dashboard

Buka `http://localhost:3001/dashboard`, lalu isi:

- **Backend URL**: `http://127.0.0.1:8000`
- **IP ESP32**: `192.168.1.132` (hardware) atau `127.0.0.1` (simulator `backend/virtual_esp32.py`)
- **Port ESP32**: `81` (atau sesuai `--port` simulator)

Dashboard terhubung ke backend lewat `/rover/ws`; backend yang membuat koneksi
WebSocket ke ESP32 dan mencatat telemetri ke Supabase. Halaman `/telemetry` dan
`/pro-telemetry` tetap terhubung langsung ke WebSocket ESP32.

## Struktur Singkat

- `app/(default)/` — halaman dengan navbar/footer (`/dashboard` menyembunyikan footer).
- `app/(auth)/` — halaman signin/signup/reset-password dengan layout sendiri.
- `components/dashboard-content.tsx` — kartu kendali utama (keyboard, G29, backend WS).
- `components/pro-telemetry.tsx` — cockpit telemetri langsung ke ESP32.
- `app/css/style.css` — token tema Tailwind v4 (`@theme`), keyframes, plugin forms.
- `public/images/` — aset lokal; `next.config.js` kosong sehingga `next/image`
  hanya untuk file lokal (pakai `<img>` untuk feed remote).

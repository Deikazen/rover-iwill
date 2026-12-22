# ROVER IWILL

<p align="center">
  <img src="frontend/public/images/rover.png" alt="ROVER IWILL" width="400">
</p>

ROVER IWILL adalah aplikasi ground control station (GCS) untuk memantau dan
mengendalikan rover berbasis ESP32. Proyek ini terdiri dari:

- **Frontend**: Next.js, React, TypeScript, dan Tailwind CSS.
- **Backend**: FastAPI dan Python.
- **Database**: PostgreSQL melalui Supabase untuk sesi dan log telemetri rover.
- **Komunikasi rover**: WebSocket antara backend atau frontend dan ESP32.
- **Video receiver**: program UDP opsional untuk menerima frame kamera dari
  Raspberry Pi.

## Fitur

- Landing page informasi proyek rover.
- Dashboard kendali rover dengan tombol maju, mundur, kiri, kanan, pulse
  steering, center steering, pengaturan kecepatan, dan emergency stop.
- Status koneksi ESP32 dan telemetry RPM secara real-time.
- Konfigurasi alamat backend dan alamat ESP32 dari dashboard.
- Halaman pro telemetry untuk input keyboard atau Logitech G29 yang terhubung
  langsung ke WebSocket ESP32.
- Pencatatan otomatis sesi operasi, log input kendali, status motor, dan latensi
  koneksi ESP32 ke Supabase selama dashboard terhubung.
- Endpoint untuk mengirim log konsumsi daya dan koneksi/handover node ESP32.
- Penerimaan video UDP melalui `backend/app/services/receiver.py`.

## Arsitektur

```text
Browser
  ├─ Next.js landing page
  ├─ Dashboard ── HTTP/WebSocket ── FastAPI ── WebSocket ── ESP32
  └─ Pro Telemetry ─────────────────────────── WebSocket ── ESP32

FastAPI ── SQLAlchemy ── Supabase PostgreSQL (telemetri)
Raspberry Pi ── UDP video ── receiver.py ── OpenCV window
```

Dashboard menggunakan backend sebagai perantara untuk koneksi ESP32 dan
broadcast status ke browser. Halaman **Pro Telemetry** membuat koneksi
WebSocket langsung ke ESP32 pada port `81`.

## Struktur Direktori

```text
.
├── backend/
│   ├── app/
│   │   ├── api/              # Router rover dan endpoint telemetri
│   │   ├── core/             # Konfigurasi database dan model SQLAlchemy
│   │   └── services/         # Logika rover, telemetri, dan video
│   ├── main.py               # Entry point FastAPI
│   ├── migration.py          # Terapkan skema telemetri dari docs/query_supabase.sql
│   └── virtual_esp32.py      # Simulator ESP32 untuk uji tanpa hardware
├── frontend/
│   ├── app/                  # Route Next.js App Router
│   ├── components/           # Dashboard, telemetry, dan komponen UI
│   └── public/images/        # Asset gambar dan logo
└── README.md
```

## Prasyarat

- Python 3.10 atau lebih baru.
- Node.js 20 atau lebih baru.
- `npm` (sudah termasuk dengan Node.js 20 atau lebih baru).
- PostgreSQL/Supabase.
- ESP32 yang menjalankan WebSocket server pada port `81` jika ingin menguji
  kendali rover.
- OpenCV dan sumber video UDP jika ingin menjalankan video receiver.

## Konfigurasi Backend

Buat file `backend/.env`. Jangan commit file ini karena berisi kredensial.

```env
user=postgres.<supabase-project-ref>
password=<database-password>
host=<supabase-pooler-host>
port=6543
dbname=postgres
```

Nama variabel database menggunakan huruf kecil (`user`, `password`, `host`,
`port`, dan `dbname`) sesuai implementasi backend.

## Menjalankan Backend

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install fastapi uvicorn sqlalchemy psycopg2-binary python-dotenv websockets
python migration.py
python main.py
```

Backend berjalan di `http://127.0.0.1:8000`. Dokumentasi OpenAPI tersedia di:

- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`

`migration.py` menerapkan skema 7 tabel telemetri dari
`docs/query_supabase.sql` (sesi operasi, input kendali, latensi jaringan, daya,
status motor, node ESP32, dan koneksi node). Skrip ini men-drop tabel telemetri
lama terlebih dahulu sehingga bersifat destruktif; migrasi dibatalkan otomatis
jika ada tabel log yang masih berisi data (kecuali `esp32_nodes`). Gunakan
`python migration.py --force` hanya jika data lama memang boleh dihapus.

Untuk mengosongkan data uji tanpa menjalankan migrasi (menyisakan 5 node
`esp32_nodes`), jalankan di Supabase SQL Editor saat backend tidak terhubung:

```sql
TRUNCATE TABLE
  control_input_logs,
  motor_status_logs,
  network_latency_logs,
  power_usage_logs,
  rover_node_connections,
  operation_sessions
RESTART IDENTITY CASCADE;
```

## Menjalankan Frontend

```powershell
cd frontend
npm install
npm run dev
```

Frontend berjalan di `http://localhost:3001` karena script `dev` menggunakan
port `3001`.

Perintah lain:

```powershell
npm run build
npm run start
npm run lint
```

Pada halaman dashboard, isi:

- **Backend URL**: `http://127.0.0.1:8000`
- **IP ESP32**: alamat IP ESP32 pada jaringan yang sama
- **Port ESP32**: `81`

Pastikan browser, backend, dan ESP32 dapat saling menjangkau melalui jaringan.

## API Backend

### Endpoint umum

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| `GET` | `/` | Health check sederhana |

### Endpoint rover

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| `GET` | `/rover/status` | Status koneksi dan telemetry |
| `POST` | `/rover/connect` | Menghubungkan backend ke ESP32 |
| `POST` | `/rover/disconnect` | Memutuskan koneksi ESP32 |
| `POST` | `/rover/command` | Mengirim command mentah |
| `POST` | `/rover/drive` | Mengirim arah, kecepatan, dan steering |
| `POST` | `/rover/speed` | Mengatur kecepatan default |
| `POST` | `/rover/emergency-stop` | Mengirim command stop (`x`) |
| `POST` | `/rover/telemetry/power` | Menyimpan log konsumsi daya untuk sesi aktif |
| `POST` | `/rover/telemetry/node-connection` | Menyimpan log koneksi/handover node ESP32 untuk sesi aktif |
| `WebSocket` | `/rover/ws` | Kanal dashboard dan status real-time |

Endpoint `/items` dan unggah gambar ke Supabase Storage sudah dihapus. Endpoint
telemetri mengembalikan `409` jika belum ada sesi aktif; `node-connection`
mengembalikan `404` jika `connected_node_id` tidak ada di `esp32_nodes`.

Contoh:

```powershell
curl -X POST http://127.0.0.1:8000/rover/connect `
  -H "Content-Type: application/json" `
  -d '{\"ip\":\"192.168.1.132\",\"port\":81}'

curl -X POST http://127.0.0.1:8000/rover/drive `
  -H "Content-Type: application/json" `
  -d '{\"direction\":\"F\",\"speed\":100,\"steer\":\"a\"}'
```

Command rover yang digunakan antara lain:

| Command | Fungsi |
| --- | --- |
| `w` / `s` | Maju / mundur |
| `a` / `d` | Belok kiri / kanan |
| `L` / `R` | Pulse steering kiri / kanan |
| `c` | Center steering |
| `F100` / `B80` | Maju/mundur dengan speed tertentu |
| `v150` | Mengatur PWM default |
| `x` | Stop darurat |
| `h` | Heartbeat untuk failsafe ESP32 |

Backend mengirim heartbeat setiap sekitar 800 ms dan menggunakan failsafe
ESP32 sekitar 2 detik tanpa pesan.

### Alur Telemetri ke Supabase

Saat backend berhasil terhubung ke ESP32, `rover_service` otomatis membuat baris
baru di `operation_sessions` (status `ACTIVE`), lalu mencatat:

- `control_input_logs` — setiap perintah yang dikirim lewat `send_command()`
  (heartbeat `h` tidak dicatat). `input_source` dapat diisi lewat body
  `/rover/command` atau payload JSON `/rover/ws`, default `DASHBOARD`.
- `motor_status_logs` — sampel RPM dari pesan `r<rpm>` ESP32, maksimal 1 log per
  detik. `applied_pwm` diturunkan dari RPM (`rpm / 20`), bukan sensor RPM asli.
- `network_latency_logs` — hasil ping WebSocket ke ESP32 setiap 5 detik
  (`OPTIMAL` < 100 ms, `DEGRADED` < 300 ms, `TIMEOUT`).

Saat disconnect (atau koneksi ESP32 putus) sesi ditutup (`COMPLETED`/`ABORTED`).
`power_usage_logs` dan `rover_node_connections` baru terisi jika ada klien
(sensor/dashboard/Flutter) yang mengirim ke endpoint telemetri terkait. Sesi
`ACTIVE` yang tertinggal karena backend restart ditandai `ABORTED` saat startup.

Semua kolom waktu (`started_at`, `ended_at`, `recorded_at`, `connected_at`,
`disconnected_at`) bertipe `TIMESTAMP` (tanpa zona waktu) dan menyimpan jam
lokal WIB (UTC+7). Default database `(NOW() AT TIME ZONE 'Asia/Jakarta')`;
backend memakai `_now_wib()` di `telemetry_service.py`. Tampilkan apa adanya di
SQL Editor (tidak perlu dikonversi zona waktu).

### Simulasi ESP32 Tanpa Hardware

`backend/virtual_esp32.py` meniru firmware ESP32 untuk pengujian: WebSocket
server pada port 81, protokol perintah yang sama, ramp PWM, pulse steering,
failsafe 1500 ms, dan broadcast `r<rpm>` tiap 200 ms.

```powershell
cd backend
.\venv\Scripts\Activate.ps1
python virtual_esp32.py            # ws://127.0.0.1:81
```

Jika port 81 bentrok, jalankan `python virtual_esp32.py --port 8765` (opsi
`--verbose` mencetak perintah yang diterima, `--host 0.0.0.0` untuk listen di
semua interface; default `127.0.0.1`). Di dashboard isi **IP ESP32**
`127.0.0.1` dan port sesuai. Data uji tercatat ke Supabase seperti biasa; untuk
membersihkannya hapus baris `operation_sessions` terkait (log anak ikut terhapus
karena `ON DELETE CASCADE`) atau jalankan `TRUNCATE` di bagian migrasi.

### Alur Pengujian Cepat (Tanpa Hardware)

1. Terminal 1 — simulator ESP32:
   ```powershell
   cd backend
   .\venv\Scripts\Activate.ps1
   python virtual_esp32.py
   ```
2. Terminal 2 — backend:
   ```powershell
   cd backend
   .\venv\Scripts\Activate.ps1
   python main.py
   ```
3. Terminal 3 (opsional, untuk UI) — frontend:
   ```powershell
   cd frontend
   npm run dev
   ```
   Buka `http://localhost:3001/dashboard`, isi Backend URL
   `http://127.0.0.1:8000`, IP ESP32 `127.0.0.1`, port `81`.
4. Uji lewat REST (tanpa frontend), biarkan koneksi hidup minimal 10 detik agar
   ping QoS pertama dan beberapa sampel motor tercatat:
   ```powershell
   $b = "http://127.0.0.1:8000"
   Invoke-RestMethod -Method Post -Uri "$b/rover/connect" -ContentType "application/json" -Body '{"ip":"127.0.0.1","port":81}'
   Invoke-RestMethod -Method Post -Uri "$b/rover/command" -ContentType "application/json" -Body '{"command":"F100","input_source":"KEYBOARD"}'
   Start-Sleep 10
   Invoke-RestMethod -Method Post -Uri "$b/rover/command" -ContentType "application/json" -Body '{"command":"x"}'
   Invoke-RestMethod "$b/rover/status"
   Invoke-RestMethod -Method Post -Uri "$b/rover/disconnect"
   ```
5. Verifikasi di Supabase SQL Editor:
   ```sql
   SELECT * FROM operation_sessions ORDER BY session_id DESC LIMIT 1;
   SELECT * FROM control_input_logs ORDER BY log_id DESC LIMIT 10;
   SELECT * FROM motor_status_logs ORDER BY log_id DESC LIMIT 10;
   SELECT * FROM network_latency_logs ORDER BY log_id DESC LIMIT 10;
   ```
   Yang diharapkan: sesi `ACTIVE` saat connect lalu `COMPLETED` + `ended_at`
   setelah disconnect; `control_input_logs` mencatat `FORWARD` dan
   `EMERGENCY_STOP` (heartbeat `h` tidak dicatat); `motor_status_logs` ~1 baris
   per detik dengan `actual_rpm` 2000 untuk PWM 100; `network_latency_logs` ~1
   baris per 5 detik.

## Video UDP Receiver (Opsional)

`backend/app/services/receiver.py` mendengarkan frame gambar UDP pada
`0.0.0.0:5005`, menampilkannya dengan OpenCV, dan berhenti saat tombol `q`
ditekan.

```powershell
cd backend
.\venv\Scripts\Activate.ps1
python app\services\receiver.py
```

Sumber video harus mengirim paket gambar yang dapat didekode oleh
`cv2.imdecode`.

## Catatan Pengembangan

- Backend saat ini mengizinkan CORS dari semua origin untuk kebutuhan
  pengembangan.
- Belum ada `requirements.txt`; dependensi Python perlu dipasang manual seperti
  pada bagian setup backend.
- Halaman signin, signup, dan reset-password tersedia di frontend, tetapi
  implementasi autentikasi backend belum terlihat pada router FastAPI saat ini.
- Penulisan log telemetri berjalan di thread background lewat antrean agar tidak
  memblokir loop WebSocket/heartbeat.

## Lisensi

Belum ada file lisensi proyek yang ditentukan. Tambahkan lisensi jika proyek
akan didistribusikan secara publik.

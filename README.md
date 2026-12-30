# ROVER IWILL

<p align="center">
  <img src="frontend/public/images/rover.png" alt="ROVER IWILL" width="400">
</p>

ROVER IWILL adalah aplikasi ground control station (GCS) untuk memantau dan
mengendalikan rover berbasis ESP32. Proyek ini terdiri dari:

- **Frontend web**: Next.js, React, TypeScript, dan Tailwind CSS.
- **Mobile app**: Flutter (`rover_mobile/`) untuk Android/iOS/desktop/web.
- **Backend**: FastAPI dan Python.
- **Database**: PostgreSQL melalui Supabase untuk sesi dan log telemetri rover.
- **Komunikasi rover**: WebSocket antara backend atau frontend dan ESP32.
- **Video**: stream MJPEG dari Raspberry Pi (`http://<pi>:5000/video1|video2`)
  dan program UDP opsional untuk menerima frame kamera.

## Fitur

- Landing page informasi proyek rover.
- Dashboard kendali rover dengan tombol maju, mundur, kiri, kanan, pulse
  steering, center steering, pengaturan kecepatan, dan emergency stop.
- Input keyboard dan Logitech G29 (Gamepad API) terintegrasi di dashboard,
  termasuk tampilan pedal dan setir secara live.
- Status koneksi ESP32 dan telemetry RPM secara real-time.
- Konfigurasi alamat backend dan alamat ESP32 dari dashboard.
- Dua feed kamera MJPEG Raspberry Pi (depan dan belakang) di dashboard.
- Halaman telemetry terpisah (`/telemetry`, `/pro-telemetry`) dan
  `public/telemetry.html` yang terhubung langsung ke WebSocket ESP32.
- Aplikasi mobile Flutter untuk memantau status, mengendalikan rover lewat
  backend yang sama, dan melihat kedua feed kamera Raspberry Pi.
- Pencatatan otomatis sesi operasi, log input kendali, status motor, dan latensi
  koneksi ESP32 ke Supabase selama rover terhubung.
- Endpoint untuk mengirim log konsumsi daya dan koneksi/handover node ESP32.
- Penerimaan video UDP melalui `backend/app/services/receiver.py`.

## Arsitektur

```text
Browser
  ├─ Next.js landing page
  ├─ Dashboard ── HTTP/WebSocket ── FastAPI ── WebSocket ── ESP32
  └─ Telemetry / Pro Telemetry ───────────────── WebSocket ── ESP32

Flutter mobile app ── HTTP/WebSocket ── FastAPI ── WebSocket ── ESP32
Flutter mobile app / Browser ── MJPEG HTTP :5000 ── Raspberry Pi

FastAPI ── SQLAlchemy ── Supabase PostgreSQL (telemetri)
Raspberry Pi ── UDP video ── receiver.py ── OpenCV window
```

Dashboard web dan aplikasi mobile menggunakan backend sebagai perantara untuk
koneksi ESP32 dan menerima broadcast status lewat `/rover/ws`. Halaman
**Telemetry** dan **Pro Telemetry** membuat koneksi WebSocket langsung ke ESP32
pada port `81`. Backend listen di `0.0.0.0:8000` agar dapat diakses dari HP di
jaringan lokal yang sama.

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
├── rover_mobile/             # Aplikasi mobile Flutter
│   └── lib/main.dart         # Dashboard mobile (status, kamera, kendali)
├── docs/
│   ├── query_supabase.sql    # Skema database telemetri
│   ├── dokumentasi_skema_database.md
│   ├── system_design_document_r_o_v_e_r.md
│   └── *.drawio.svg          # Diagram sistem dan database
├── AGENTS.md                 # Catatan arsitektur untuk kontributor/agen
└── README.md
```

## Prasyarat

- Python 3.10 atau lebih baru.
- Node.js 20 atau lebih baru.
- `npm` (sudah termasuk dengan Node.js 20 atau lebih baru).
- PostgreSQL/Supabase.
- ESP32 yang menjalankan WebSocket server pada port `81` jika ingin menguji
  kendali rover.
- Flutter SDK (Dart `^3.14.0`) dan Android Studio/emulator jika ingin menjalankan
  aplikasi mobile.
- Raspberry Pi dengan stream MJPEG pada port `5000` jika ingin melihat kamera.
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

Backend listen di `0.0.0.0:8000` (dapat diakses dari localhost maupun HP di
jaringan lokal) dan memakai `reload=True`, sehingga setiap perubahan file
backend me-restart proses dan memutus koneksi ESP32 yang sedang aktif.
Dokumentasi OpenAPI tersedia di:

- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`

Jika Windows Firewall menampilkan dialog saat backend pertama kali dijalankan,
izinkan Python pada jaringan Private agar aplikasi mobile dapat terhubung.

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

## Menjalankan Aplikasi Mobile (Flutter)

Aplikasi `rover_mobile/` adalah dashboard mobile yang memakai backend FastAPI
yang sama. Pastikan backend sudah berjalan lebih dulu.

```powershell
cd rover_mobile
flutter pub get
flutter devices
flutter run -d <DEVICE_ID_ANDROID>
```

Device lain juga bisa dipakai: `flutter run -d windows` atau `flutter run -d chrome`.

Di aplikasi, buka ikon pengaturan lalu isi:

- **URL backend**: `http://<IP-komputer>:8000` (jangan `127.0.0.1` dari HP,
  karena itu menunjuk ke HP sendiri).
- **IP Raspberry Pi**: alamat Pi untuk feed kamera, misalnya `10.42.0.1`.

Aplikasi melakukan polling `/rover/status` tiap 2 detik, membuka `/rover/ws`
setelah terhubung, dan mengirim perintah lewat WebSocket (fallback ke HTTP
`/rover/command`). Tombol hubungkan memanggil `/rover/connect` dengan alamat
ESP32 default `192.168.1.132:81`. Detail tambahan ada di `rover_mobile/README.md`.

Validasi sebelum commit:

```powershell
cd rover_mobile
flutter analyze
flutter test
flutter build apk --debug
```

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
- Alamat hardware di-hardcode di beberapa tempat: ESP32 `192.168.1.132:81`
  (backend, dashboard, pro telemetry, dan aplikasi mobile saat tombol connect)
  serta Raspberry Pi `10.42.0.1` dengan MJPEG `http://<pi>:5000/video1|video2`
  (dashboard dan mobile). Perbarui semua kemunculan jika alamat berubah.
- Banyak nilai telemetri di dashboard web (kecepatan tampilan, ping, FPS, radar,
  baterai, suhu, log) masih simulasi; hanya `connected`, `current_action`,
  `target_speed`, `speed_bts`, dan `rpm` yang berasal dari backend.
- `AGENTS.md` berisi ringkasan arsitektur dan catatan gotcha untuk kontributor;
  `frontend/README.md` dan `rover_mobile/README.md` berisi panduan masing-masing
  aplikasi.

## Lisensi

Belum ada file lisensi proyek yang ditentukan. Tambahkan lisensi jika proyek
akan didistribusikan secara publik.

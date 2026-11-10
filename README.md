# ROVER IWILL

ROVER IWILL adalah aplikasi ground control station (GCS) untuk memantau dan
mengendalikan rover berbasis ESP32. Proyek ini terdiri dari:

- **Frontend**: Next.js, React, TypeScript, dan Tailwind CSS.
- **Backend**: FastAPI dan Python.
- **Database**: PostgreSQL melalui Supabase untuk data rover/item.
- **Storage**: Supabase Storage untuk gambar.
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
- CRUD data rover pada endpoint `/items`.
- Upload gambar ke Supabase Storage.
- Penerimaan video UDP melalui `backend/app/services/receiver.py`.

## Arsitektur

```text
Browser
  ├─ Next.js landing page
  ├─ Dashboard ── HTTP/WebSocket ── FastAPI ── WebSocket ── ESP32
  └─ Pro Telemetry ─────────────────────────── WebSocket ── ESP32

FastAPI ── SQLAlchemy ── Supabase PostgreSQL
FastAPI ── REST API ──── Supabase Storage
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
│   │   ├── api/              # Router item dan rover
│   │   ├── core/             # Konfigurasi database dan model SQLAlchemy
│   │   └── services/         # Logika item, rover, storage, dan video
│   ├── main.py               # Entry point FastAPI
│   ├── migration.py          # Migrasi kolom telemetry
│   └── seed.py               # Data awal rover
├── frontend/
│   ├── app/                  # Route Next.js App Router
│   ├── components/           # Dashboard, telemetry, dan komponen UI
│   └── public/images/        # Asset gambar dan logo
└── README.md
```

## Prasyarat

- Python 3.10 atau lebih baru.
- Node.js 20 atau lebih baru.
- `pnpm` 10.x atau `npm`.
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

SUPABASE_URL=https://<supabase-project-ref>.supabase.co
SUPABASE_KEY=<supabase-anon-atau-service-role-key>
SUPABASE_BUCKET=media
```

Nama variabel database menggunakan huruf kecil (`user`, `password`, `host`,
`port`, dan `dbname`) sesuai implementasi backend.

## Menjalankan Backend

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install fastapi uvicorn sqlalchemy psycopg2-binary python-dotenv requests websockets
python seed.py
python main.py
```

Backend berjalan di `http://127.0.0.1:8000`. Dokumentasi OpenAPI tersedia di:

- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`

Jika skema database perlu diperbarui, jalankan:

```powershell
python migration.py
```

`seed.py` membuat tabel bila belum ada dan mengisi data contoh rover. Gunakan
`python seed.py --clear` untuk menghapus data lama sebelum melakukan seeding
ulang.

## Menjalankan Frontend

```powershell
cd frontend
pnpm install
pnpm dev
```

Frontend berjalan di `http://localhost:3001` karena script `dev` menggunakan
port `3001`.

Perintah lain:

```powershell
pnpm build
pnpm start
pnpm lint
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
| `GET` | `/items/` | Mengambil semua item |
| `GET` | `/items/{id}` | Mengambil satu item |
| `POST` | `/items/` | Membuat item |
| `PUT` | `/items/{id}` | Memperbarui item |
| `DELETE` | `/items/{id}` | Menghapus item |
| `POST` | `/items/upload-image` | Upload gambar ke Supabase |
| `POST` | `/items/{id}/upload-image` | Upload dan menyimpan URL gambar ke item |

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
| `WebSocket` | `/rover/ws` | Kanal dashboard dan status real-time |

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
- Gunakan `SUPABASE_KEY` hanya melalui environment variable dan jangan
  menuliskannya ke source code atau commit.

## Lisensi

Belum ada file lisensi proyek yang ditentukan. Tambahkan lisensi jika proyek
akan didistribusikan secara publik.

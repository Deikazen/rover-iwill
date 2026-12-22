# Dokumentasi Skema Database Telemetri Rover

Skema aktif ada di `docs/query_supabase.sql` dan diterapkan ke Supabase dengan
`backend/migration.py`. Dokumen ini merangkum 7 tabel yang dipakai backend.

## Aturan Waktu

Semua kolom waktu bertipe `TIMESTAMP` (tanpa zona waktu) dan menyimpan jam
lokal WIB (UTC+7). Default database `(NOW() AT TIME ZONE 'Asia/Jakarta')`;
nilai dari backend memakai `_now_wib()` di
`backend/app/services/telemetry_service.py`. Tampilkan apa adanya di SQL Editor.

## 1. `operation_sessions` — induk sesi operasi

| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `session_id` | `bigserial` | PK | Identifikator sesi |
| `session_code` | `varchar(50)` | UNIQUE NOT NULL | Contoh `RUN-20261222-132326-FE9F` |
| `operator_name` | `varchar(100)` | - | Default backend `Operator GCS` |
| `origin_location` | `varchar(100)` | default `LAB IWILL` | Lokasi asal |
| `target_location` | `varchar(100)` | default `Gedung Rektorat (Gedung 15)` | Lokasi tujuan |
| `cargo_weight_kg` | `numeric(5,2)` | - | Maks 50.00 kg |
| `status` | `varchar(20)` | NOT NULL default `ACTIVE` | `ACTIVE`, `COMPLETED`, `ABORTED` |
| `started_at` | `timestamp` | NOT NULL default WIB | Waktu mulai (dibuat saat `connect`) |
| `ended_at` | `timestamp` | - | Diisi saat sesi ditutup |

## 2. `control_input_logs` — log input kendali

| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `log_id` | `bigserial` | PK | Identifikator log |
| `session_id` | `bigint` | FK → `operation_sessions`, ON DELETE CASCADE | Sesi terkait |
| `input_source` | `varchar(20)` | NOT NULL | Default dari endpoint `DASHBOARD`; bisa `KEYBOARD`, `LOGITECH_G29`, `DASHBOARD_BUTTON` |
| `raw_input` | `jsonb` | NOT NULL | Contoh `{"command":"F100a"}` |
| `mapped_command` | `varchar(30)` | NOT NULL | `FORWARD`, `BACKWARD_LEFT`, `EMERGENCY_STOP`, dll. |
| `target_pwm` | `smallint` | NOT NULL | 0 atau 80–150 |
| `recorded_at` | `timestamp` | NOT NULL default WIB | Waktu kejadian |

## 3. `network_latency_logs` — log latensi dan QoS

| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `log_id` | `bigserial` | PK | Identifikator log |
| `session_id` | `bigint` | FK → `operation_sessions`, ON DELETE CASCADE | Sesi terkait |
| `source_adapter` | `varchar(50)` | NOT NULL default `ALFA_1_GCS` | Adapter sumber |
| `target_adapter` | `varchar(50)` | NOT NULL default `ALFA_2_RASPI_ROVER` | Adapter tujuan |
| `latency_rtt_ms` | `numeric(7,2)` | NOT NULL | RTT ping WebSocket (ms) |
| `packet_loss_pct` | `numeric(5,2)` | NOT NULL | Estimasi packet loss dari 12 sampel terakhir |
| `throughput_kbps` | `numeric(10,2)` | - | Saat ini `NULL` |
| `hop_count` | `smallint` | NOT NULL default `1` | Saat ini selalu `1` |
| `link_quality_status` | `varchar(20)` | NOT NULL | `OPTIMAL`, `DEGRADED`, `TIMEOUT` |
| `recorded_at` | `timestamp` | NOT NULL default WIB | Waktu sampel |

## 4. `power_usage_logs` — log konsumsi daya

Diisi lewat `POST /rover/telemetry/power` (tidak otomatis).

| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `log_id` | `bigserial` | PK | Identifikator log |
| `session_id` | `bigint` | FK → `operation_sessions`, ON DELETE CASCADE | Sesi terkait |
| `battery_voltage_v` | `numeric(5,2)` | NOT NULL | Tegangan aki (nominal 12 V) |
| `current_draw_a` | `numeric(6,2)` | NOT NULL | Arus total (A) |
| `power_usage_w` | `numeric(7,2)` | NOT NULL | Daya (W) |
| `energy_consumed_wh` | `numeric(8,3)` | - | Akumulasi energi (Wh) |
| `estimated_soc_pct` | `numeric(5,2)` | - | Estimasi sisa kapasitas (%) |
| `recorded_at` | `timestamp` | NOT NULL default WIB | Waktu sampel |

## 5. `motor_status_logs` — log status motor

Diisi otomatis dari pesan `r<rpm>` ESP32, maksimal 1 baris per detik.
`applied_pwm` diturunkan dari RPM (`rpm / 20`), bukan sensor RPM asli.

| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `log_id` | `bigserial` | PK | Identifikator log |
| `session_id` | `bigint` | FK → `operation_sessions`, ON DELETE CASCADE | Sesi terkait |
| `motor_channel` | `varchar(30)` | NOT NULL | Saat ini `MAIN_DRIVE` |
| `motor_state` | `varchar(20)` | NOT NULL | `RUNNING` atau `IDLE` |
| `rotation_direction` | `varchar(15)` | NOT NULL | `FORWARD`, `REVERSE`, `STOP` |
| `applied_pwm` | `smallint` | NOT NULL | PWM aktual 0–150 |
| `actual_rpm` | `numeric(7,2)` | - | Nilai `r<rpm>` dari ESP32 |
| `motor_current_a` | `numeric(6,2)` | - | Saat ini `NULL` |
| `recorded_at` | `timestamp` | NOT NULL default WIB | Waktu sampel |

## 6. `esp32_nodes` — master 5 node ESP32-C3 Mini

Tidak diubah backend; berisi seed dari `docs/query_supabase.sql`.

| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `node_id` | `smallint` | PK | 1–5 |
| `node_code` | `varchar(20)` | UNIQUE NOT NULL | `NODE-1` … `NODE-5` |
| `hardware_type` | `varchar(50)` | NOT NULL default `ESP32-C3 Mini` | Tipe perangkat |
| `mac_address` | `varchar(17)` | UNIQUE NOT NULL | `00:00:00:00:00:01` … `05` |
| `campus_location` | `varchar(120)` | NOT NULL | Lokasi kampus tiap node |
| `is_active` | `boolean` | NOT NULL default `TRUE` | Status aktif |

## 7. `rover_node_connections` — log koneksi/handover node

Diisi lewat `POST /rover/telemetry/node-connection`. Saat `is_current_node`
bernilai `true`, baris node aktif sebelumnya pada sesi yang sama otomatis
diubah menjadi `DISCONNECTED` dengan `disconnected_at` terisi.

| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `connection_id` | `bigserial` | PK | Identifikator koneksi |
| `session_id` | `bigint` | FK → `operation_sessions`, ON DELETE CASCADE | Sesi terkait |
| `connected_node_id` | `smallint` | FK → `esp32_nodes` | Node yang terhubung |
| `previous_node_id` | `smallint` | FK → `esp32_nodes` | Node sebelumnya, `NULL` jika pertama |
| `rssi_dbm` | `smallint` | NOT NULL | Kekuatan sinyal (dBm) |
| `handover_latency_ms` | `numeric(7,2)` | - | Durasi handover (ms) |
| `connection_status` | `varchar(20)` | NOT NULL default `CONNECTED` | `CONNECTED`, `HANDOVER`, `DISCONNECTED` |
| `is_current_node` | `boolean` | NOT NULL default `TRUE` | Penanda node aktif saat ini |
| `connected_at` | `timestamp` | NOT NULL default WIB | Waktu mulai terhubung |
| `disconnected_at` | `timestamp` | - | Waktu terputus |

## Relasi

- `operation_sessions` (1) → (N) `control_input_logs`, `network_latency_logs`,
  `power_usage_logs`, `motor_status_logs`, `rover_node_connections` via
  `session_id` (hapus sesi ikut menghapus log anak karena `ON DELETE CASCADE`).
- `esp32_nodes` (1) → (N) `rover_node_connections` via `connected_node_id` dan
  `previous_node_id`.

## Catatan

- Tabel lama (`teleoperation_sessions`) dan tabel `rover_logs` tidak dipakai
  backend; `rover_logs` dibiarkan apa adanya di Supabase.
- Untuk reset data uji tanpa migrasi, jalankan `TRUNCATE ... RESTART IDENTITY
  CASCADE` di README (menyisakan 5 `esp32_nodes`).

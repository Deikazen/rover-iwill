# Dokumentasi Skema Database Teleoperasi Rover

> **Catatan:** Dokumen ini menjelaskan skema lama (`teleoperation_sessions`). Skema aktif yang dipakai backend ada di `docs/query_supabase.sql`.

Dokumen ini berisi definisi struktur tabel dan relasi basis data berdasarkan diagram ERD untuk sistem teleoperasi rover berbasis ESP32.

---

## Daftar Tabel

### 1. `teleoperation_sessions`
Menyimpan informasi mengenai sesi teleoperasi yang dilakukan oleh operator.

| Kolom | Tipe Data | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `session_id` | `bigserial` | **PK** | Identifikator unik sesi |
| `session_code` | `varchar` | **UK** | Kode unik sesi |
| `operator_name` | `varchar` | - | Nama operator yang mengendalikan |
| `test_mode` | `varchar` | - | Mode pengujian yang digunakan |
| `target_hop_count` | `smallint` | - | Target jumlah hop jaringan |
| `route_segment` | `varchar` | - | Segmen rute yang dilalui |
| `status` | `varchar` | - | Status sesi teleoperasi |
| `started_at` | `timestamp` | - | Waktu mulai sesi |
| `ended_at` | `timestamp` | - | Waktu berakhir sesi |

---

### 2. `esp32_nodes`
Menyimpan data perangkat node ESP32 yang digunakan dalam topologi jaringan.

| Kolom | Tipe Data | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `node_id` | `smallint` | **PK** | Identifikator unik node |
| `node_code` | `varchar` | **UK** | Kode unik node |
| `hop_order` | `smallint` | - | Urutan hop pada jaringan |
| `hardware_type` | `varchar` | - | Tipe perangkat keras |
| `mac_address` | `varchar` | **UK** | Alamat MAC perangkat |
| `campus_location` | `varchar` | - | Lokasi penempatan node di kampus |
| `is_active` | `boolean` | - | Status keaktifan node |

---

### 3. `power_usage_logs`
Mencatat log penggunaan daya dan status baterai selama sesi berlangsung.

| Kolom | Tipe Data | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `log_id` | `bigserial` | **PK** | Identifikator unik log |
| `session_id` | `bigint` | **FK** | Referensi ke `teleoperation_sessions.session_id` |
| `battery_voltage_v` | `numeric` | - | Tegangan baterai (Volt) |
| `current_draw_a` | `numeric` | - | Arus listrik yang digunakan (Ampere) |
| `power_usage_w` | `numeric` | - | Konsumsi daya (Watt) |
| `energy_consumed_*` | `numeric` | - | Total energi yang dikonsumsi *(nama kolom terpotong)* |
| `estimated_soc_pct` | `numeric` | - | Estimasi *State of Charge* baterai (%) |
| `recorded_at` | `timestamp` | - | Waktu pencatatan data |

---

### 4. `control_input_logs`
Mencatat log perintah kontrol yang dikirimkan ke rover.

| Kolom | Tipe Data | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `log_id` | `bigserial` | **PK** | Identifikator unik log |
| `session_id` | `bigint` | **FK** | Referensi ke `teleoperation_sessions.session_id` |
| `active_node_id` | `smallint` | **FK** | Referensi ke `esp32_nodes.node_id` |
| `command_seq` | `bigint` | - | Nomor urut perintah |
| `input_source` | `varchar` | - | Sumber input kontrol |
| `raw_input` | `jsonb` | - | Data input mentah dalam format JSON |
| `mapped_command` | `varchar` | - | Perintah yang telah dipetakan |
| `target_pwm` | `smallint` | - | Nilai target PWM |
| `recorded_at` | `timestamp` | - | Waktu pencatatan data |

---

### 5. `motor_status_logs`
Mencatat status dan performa motor rover selama sesi berlangsung.

| Kolom | Tipe Data | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `log_id` | `bigserial` | **PK** | Identifikator unik log |
| `session_id` | `bigint` | **FK** | Referensi ke `teleoperation_sessions.session_id` |
| `active_node_id` | `smallint` | **FK** | Referensi ke `esp32_nodes.node_id` |
| `motor_channel` | `varchar` | - | Kanal motor |
| `motor_state` | `varchar` | - | Status motor |
| `rotation_direction` | `varchar` | - | Arah putaran motor |
| `applied_pwm` | `smallint` | - | Nilai PWM yang diterapkan |
| `actual_rpm` | `numeric` | - | Kecepatan putaran aktual (RPM) |
| `motor_current_*` | `numeric` | - | Arus motor *(nama kolom terpotong)* |
| `recorded_at` | `timestamp` | - | Waktu pencatatan data |

---

### 6. `network_latency_logs`
Mencatat metrik kualitas jaringan dan latensi komunikasi.

| Kolom | Tipe Data | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `log_id` | `bigserial` | **PK** | Identifikator unik log |
| `session_id` | `bigint` | **FK** | Referensi ke `teleoperation_sessions.session_id` |
| `active_node_id` | `smallint` | **FK** | Referensi ke `esp32_nodes.node_id` |
| `source_adapter` | `varchar` | - | Adapter jaringan sumber |
| `target_adapter` | `varchar` | - | Adapter jaringan tujuan |
| `hop_count` | `smallint` | - | Jumlah hop jaringan |
| `latency_rtt_ms` | `numeric` | - | Latensi *Round-Trip Time* (ms) |
| `packet_loss_pct` | `numeric` | - | Persentase kehilangan paket (%) |
| `throughput_kbps` | `numeric` | - | *Throughput* jaringan (kbps) |
| `link_quality_status` | `varchar` | - | Status kualitas koneksi |
| `recorded_at` | `timestamp` | - | Waktu pencatatan data |

---

### 7. `rover_node_connections`
Mencatat riwayat koneksi dan proses *handover* rover antar node ESP32.

| Kolom | Tipe Data | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `connection_id` | `bigserial` | **PK** | Identifikator unik koneksi |
| `session_id` | `bigint` | **FK** | Referensi ke `teleoperation_sessions.session_id` |
| `connected_node_id` | `smallint` | **FK** | Referensi ke `esp32_nodes.node_id` (node terhubung) |
| `previous_node_id` | `smallint` | **FK** | Referensi ke `esp32_nodes.node_id` (node sebelumnya) |
| `rssi_dbm` | `smallint` | - | Kekuatan sinyal RSSI (dBm) |
| `handover_latency_ms` | `numeric` | - | Latensi saat perpindahan node (ms) |
| `control_interrupted` | `boolean` | - | Status apakah kontrol sempat terputus |
| `video_interrupted` | `boolean` | - | Status apakah video sempat terputus |
| `connection_status` | `varchar` | - | Status koneksi saat ini |
| `is_current_node` | `boolean` | - | Menandakan apakah node ini sedang aktif digunakan |
| `connected_at` | `timestamptz` | - | Waktu mulai terhubung |
| `disconnected_at` | `timestamptz` | - | Waktu terputus |

---

## Ringkasan Relasi (Cardinality)

1. **`teleoperation_sessions` (1) → (N) `power_usage_logs`** via `session_id`
2. **`teleoperation_sessions` (1) → (N) `control_input_logs`** via `session_id`
3. **`teleoperation_sessions` (1) → (N) `motor_status_logs`** via `session_id`
4. **`teleoperation_sessions` (1) → (N) `network_latency_logs`** via `session_id`
5. **`teleoperation_sessions` (1) → (N) `rover_node_connections`** via `session_id`
6. **`esp32_nodes` (1) → (N) `control_input_logs`** via `active_node_id`
7. **`esp32_nodes` (1) → (N) `motor_status_logs`** via `active_node_id`
8. **`esp32_nodes` (1) → (N) `network_latency_logs`** via `active_node_id`
9. **`esp32_nodes` (1) → (N) `rover_node_connections`** via `connected_node_id` dan `previous_node_id`

> **Catatan:** Beberapa nama kolom pada gambar terpotong di bagian kanan (seperti `energy_consumed_*` dan `motor_current_*`), serta tipe data `timestamp` vs `timestamptz` disalin sesuai yang terlihat pada diagram. Silakan disesuaikan jika ada penamaan spesifik.
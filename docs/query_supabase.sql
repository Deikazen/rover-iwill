-- ==========================================================
-- 0. TABEL INDUK SESI OPERASI ROVER
-- ==========================================================
CREATE TABLE operation_sessions (
    session_id      BIGSERIAL PRIMARY KEY,
    session_code    VARCHAR(50) UNIQUE NOT NULL, -- contoh: 'RUN-20261115-01'
    operator_name   VARCHAR(100),
    origin_location VARCHAR(100) DEFAULT 'LAB IWILL',
    target_location VARCHAR(100) DEFAULT 'Gedung Rektorat (Gedung 15)',
    cargo_weight_kg NUMERIC(5,2),                -- maks 50.00 kg sesuai batasan proposal
    status          VARCHAR(20) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, COMPLETED, ABORTED
    started_at      TIMESTAMP NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Jakarta'),
    ended_at        TIMESTAMP
);

-- ==========================================================
-- 1. LOG INPUT KENDALI (LOGITECH G29 & KEYBOARD)
-- ==========================================================
CREATE TABLE control_input_logs (
    log_id          BIGSERIAL PRIMARY KEY,
    session_id      BIGINT NOT NULL REFERENCES operation_sessions(session_id) ON DELETE CASCADE,
    input_source    VARCHAR(20) NOT NULL, -- 'LOGITECH_G29', 'KEYBOARD', 'DASHBOARD_BUTTON'
    raw_input       JSONB NOT NULL,       -- G29: {"steer_deg": -120, "throttle": 0.75, "brake": 0.0}
                                          -- Keyboard: {"key": "W", "action": "KEYDOWN"}
    mapped_command  VARCHAR(30) NOT NULL, -- 'FORWARD', 'BACKWARD', 'LEFT', 'RIGHT', 'CENTER_STEER', 'EMERGENCY_STOP'
    target_pwm      SMALLINT NOT NULL,    -- rentang 0 atau 80-150 sesuai Subbab 3.5.A
    recorded_at     TIMESTAMP NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Jakarta')
);
CREATE INDEX idx_control_logs_session_time ON control_input_logs (session_id, recorded_at DESC);

-- ==========================================================
-- 2. LOG LATENSI KONEKSI ALFA NETWORK 1 (GCS) <-> ALFA NETWORK 2 (RASPI ROVER)
-- ==========================================================
CREATE TABLE network_latency_logs (
    log_id              BIGSERIAL PRIMARY KEY,
    session_id          BIGINT NOT NULL REFERENCES operation_sessions(session_id) ON DELETE CASCADE,
    source_adapter      VARCHAR(50) NOT NULL DEFAULT 'ALFA_1_GCS',
    target_adapter      VARCHAR(50) NOT NULL DEFAULT 'ALFA_2_RASPI_ROVER',
    latency_rtt_ms      NUMERIC(7,2) NOT NULL, -- Round Trip Time (ms) sesuai Persamaan di Subbab 2.2.7
    packet_loss_pct     NUMERIC(5,2) NOT NULL, -- Persentase paket hilang (%)
    throughput_kbps     NUMERIC(10,2),         -- Kecepatan transfer data (Tabel 3.1)
    hop_count           SMALLINT NOT NULL DEFAULT 1, -- Jumlah node ESP32 yang dilewati
    link_quality_status VARCHAR(20) NOT NULL,  -- 'OPTIMAL', 'DEGRADED', 'TIMEOUT'
    recorded_at         TIMESTAMP NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Jakarta')
);
CREATE INDEX idx_latency_logs_session_time ON network_latency_logs (session_id, recorded_at DESC);

-- ==========================================================
-- 3. LOG POWER USAGE (AKI 12V & KONSUMSI DAYA ROVER)
-- ==========================================================
CREATE TABLE power_usage_logs (
    log_id              BIGSERIAL PRIMARY KEY,
    session_id          BIGINT NOT NULL REFERENCES operation_sessions(session_id) ON DELETE CASCADE,
    battery_voltage_v   NUMERIC(5,2) NOT NULL, -- Tegangan aki (nominal 12V)
    current_draw_a      NUMERIC(6,2) NOT NULL, -- Arus terpakai total (Ampere)
    power_usage_w       NUMERIC(7,2) NOT NULL, -- Daya terpakai (V * I dalam Watt)
    energy_consumed_wh  NUMERIC(8,3),          -- Akumulasi energi terpakai (Watt-hour)
    estimated_soc_pct   NUMERIC(5,2),          -- Estimasi sisa kapasitas aki (%)
    recorded_at         TIMESTAMP NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Jakarta')
);
CREATE INDEX idx_power_logs_session_time ON power_usage_logs (session_id, recorded_at DESC);

-- ==========================================================
-- 4. LOG STATUS MOTOR DC RODA ROVER (DRIVER BTS7960 & ENCODER)
-- ==========================================================
CREATE TABLE motor_status_logs (
    log_id              BIGSERIAL PRIMARY KEY,
    session_id          BIGINT NOT NULL REFERENCES operation_sessions(session_id) ON DELETE CASCADE,
    motor_channel       VARCHAR(30) NOT NULL, -- 'DRIVE_LEFT', 'DRIVE_RIGHT', atau 'MAIN_DRIVE'
    motor_state         VARCHAR(20) NOT NULL, -- 'IDLE', 'RUNNING', 'BRAKING', 'STALL_WARNING', 'FAULT'
    rotation_direction  VARCHAR(15) NOT NULL, -- 'FORWARD', 'REVERSE', 'STOP'
    applied_pwm         SMALLINT NOT NULL,    -- Nilai PWM aktual pada ESP32
    actual_rpm          NUMERIC(7,2),         -- Pembacaan RPM roda (Subbab 3.5.A)
    motor_current_a     NUMERIC(6,2),         -- Pembacaan arus dari pin R_IS/L_IS driver BTS7960
    recorded_at         TIMESTAMP NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Jakarta')
);
CREATE INDEX idx_motor_logs_session_time ON motor_status_logs (session_id, recorded_at DESC);

-- ==========================================================
-- 5A. MASTER TOPOLOGI 5 NODE ESP32-C3 MINI DI LINTASAN KAMPUS
-- ==========================================================
CREATE TABLE esp32_nodes (
    node_id         SMALLINT PRIMARY KEY,          -- 1 sampai 5 (Subbab 3.3.A & Gambar 3.2)
    node_code       VARCHAR(20) UNIQUE NOT NULL,   -- 'NODE-1', 'NODE-2', ..., 'NODE-5'
    hardware_type   VARCHAR(50) NOT NULL DEFAULT 'ESP32-C3 Mini',
    mac_address     VARCHAR(17) UNIQUE NOT NULL,   -- BSSID/MAC untuk identifikasi akurat saat roaming
    campus_location VARCHAR(120) NOT NULL,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE
);

-- Data awal sesuai peta topologi Gambar 3.2 (hlm. 31-32)
INSERT INTO esp32_nodes (node_id, node_code, mac_address, campus_location) VALUES
(1, 'NODE-1', '00:00:00:00:00:01', 'Area LAB IWILL dan Gedung 11/12'),
(2, 'NODE-2', '00:00:00:00:00:02', 'Area Gedung Serba Guna (Gedung 13)'),
(3, 'NODE-3', '00:00:00:00:00:03', 'Area Cafeteria (Gedung 24)'),
(4, 'NODE-4', '00:00:00:00:00:04', 'Area Jalur Utara / Titik Kumpul (Gedung 16 & 18)'),
(5, 'NODE-5', '00:00:00:00:00:05', 'Area Gedung Rektorat (Gedung 15)');

-- ==========================================================
-- 5B. LOG STATUS KONEKSI & HANDOVER RASPI (ALFA 2) KE NODE ESP32
-- ==========================================================
CREATE TABLE rover_node_connections (
    connection_id       BIGSERIAL PRIMARY KEY,
    session_id          BIGINT NOT NULL REFERENCES operation_sessions(session_id) ON DELETE CASCADE,
    connected_node_id   SMALLINT NOT NULL REFERENCES esp32_nodes(node_id),
    previous_node_id    SMALLINT REFERENCES esp32_nodes(node_id), -- NULL jika koneksi pertama kali
    rssi_dbm            SMALLINT NOT NULL,       -- Kekuatan sinyal ke node aktif (dBm, Tabel 3.2)
    handover_latency_ms NUMERIC(7,2),            -- Durasi perpindahan koneksi dari node sebelumnya (ms)
    connection_status   VARCHAR(20) NOT NULL DEFAULT 'CONNECTED', -- 'CONNECTED', 'HANDOVER', 'DISCONNECTED'
    is_current_node     BOOLEAN NOT NULL DEFAULT TRUE, -- Penanda node yang SEDANG terhubung saat ini
    connected_at        TIMESTAMP NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Jakarta'),
    disconnected_at     TIMESTAMP
);
CREATE INDEX idx_rover_node_active ON rover_node_connections (session_id, is_current_node, connected_at DESC);
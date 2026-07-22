-- ================================================================
-- FORTRESS IoT — Supabase (PostgreSQL) Database Schema
-- ================================================================
-- Cara pakai:
--   1. Buka https://supabase.com → buat project baru
--   2. Pergi ke: SQL Editor → New Query
--   3. Copy-paste seluruh isi file ini → klik Run
-- ================================================================


-- ─── Extensions ─────────────────────────────────────────────────
-- UUID generator bawaan PostgreSQL
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";


-- ================================================================
-- TABLE: users
-- ================================================================
CREATE TABLE IF NOT EXISTS public.users (
  id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  username    TEXT        NOT NULL UNIQUE,
  name        TEXT        NOT NULL,
  role        TEXT        NOT NULL CHECK (role IN ('Administrator', 'Operator', 'Viewer')),
  is_active   BOOLEAN     NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login  TIMESTAMPTZ
);

COMMENT ON TABLE  public.users IS 'Data akun pengguna FORTRESS IoT';
COMMENT ON COLUMN public.users.role IS 'Administrator | Operator | Viewer';

-- Contoh data awal
INSERT INTO public.users (username, name, role) VALUES
  ('admin',    'Admin Utama',  'Administrator'),
  ('operator', 'Budi Santoso', 'Operator'),
  ('viewer',   'Sari Dewi',    'Viewer')
ON CONFLICT (username) DO NOTHING;


-- ================================================================
-- TABLE: sessions
-- ================================================================
CREATE TABLE IF NOT EXISTS public.sessions (
  id              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id      TEXT        NOT NULL UNIQUE,
  username        TEXT        NOT NULL,
  name            TEXT        NOT NULL,
  role            TEXT        NOT NULL,
  login_time      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  logout_time     TIMESTAMPTZ,
  is_active       BOOLEAN     NOT NULL DEFAULT true,
  public_key_jwk  TEXT,
  last_activity   TIMESTAMPTZ DEFAULT NOW(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_username  ON public.sessions (username);
CREATE INDEX IF NOT EXISTS idx_sessions_is_active ON public.sessions (is_active);
CREATE INDEX IF NOT EXISTS idx_sessions_login_time ON public.sessions (login_time DESC);

COMMENT ON TABLE public.sessions IS 'Riwayat sesi login pengguna';


-- ================================================================
-- TABLE: sensor_readings
-- ================================================================
CREATE TABLE IF NOT EXISTS public.sensor_readings (
  id                BIGSERIAL   PRIMARY KEY,
  sensor_id         TEXT        NOT NULL,
  sensor_name       TEXT        NOT NULL,
  timestamp         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  value             NUMERIC     NOT NULL,
  unit              TEXT        NOT NULL,
  location          TEXT        NOT NULL DEFAULT 'Industrial Zone A',
  status            TEXT        NOT NULL CHECK (status IN ('normal', 'warning', 'critical')),
  packet_id         TEXT        NOT NULL,
  node_id           TEXT,
  algorithm         TEXT        NOT NULL DEFAULT 'AES-256-GCM + RSA-OAEP-2048',
  sha256_hash       TEXT,
  packet_size       INTEGER     DEFAULT 0,
  encrypted_payload TEXT,           -- Base64-encoded
  encrypted_key     TEXT,           -- Base64-encoded AES key (encrypted with RSA)
  iv                TEXT,           -- Base64-encoded IV
  session_id        TEXT,
  is_anomaly        BOOLEAN     NOT NULL DEFAULT false,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index untuk query umum
CREATE INDEX IF NOT EXISTS idx_readings_sensor_id   ON public.sensor_readings (sensor_id);
CREATE INDEX IF NOT EXISTS idx_readings_timestamp   ON public.sensor_readings (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_readings_status      ON public.sensor_readings (status);
CREATE INDEX IF NOT EXISTS idx_readings_session_id  ON public.sensor_readings (session_id);
CREATE INDEX IF NOT EXISTS idx_readings_is_anomaly  ON public.sensor_readings (is_anomaly) WHERE is_anomaly = true;

COMMENT ON TABLE  public.sensor_readings IS 'Data pembacaan sensor IoT yang terenkripsi';
COMMENT ON COLUMN public.sensor_readings.sensor_id IS 'TEMP-001 | HUM-002 | PRES-003 | PH-004 | CO2-005 | VIB-006';


-- ================================================================
-- TABLE: security_logs
-- ================================================================
CREATE TABLE IF NOT EXISTS public.security_logs (
  id          BIGSERIAL   PRIMARY KEY,
  timestamp   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  event_type  TEXT        NOT NULL,
  severity    TEXT        NOT NULL CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL', 'ERROR')),
  details     TEXT        NOT NULL,
  sensor_id   TEXT,
  node_id     TEXT,
  source_ip   TEXT        NOT NULL DEFAULT '192.168.1.1',
  session_id  TEXT,
  username    TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_logs_event_type ON public.security_logs (event_type);
CREATE INDEX IF NOT EXISTS idx_logs_severity   ON public.security_logs (severity);
CREATE INDEX IF NOT EXISTS idx_logs_timestamp  ON public.security_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_logs_sensor_id  ON public.security_logs (sensor_id);
CREATE INDEX IF NOT EXISTS idx_logs_username   ON public.security_logs (username);

COMMENT ON TABLE  public.security_logs IS 'Log event keamanan sistem FORTRESS IoT';
COMMENT ON COLUMN public.security_logs.event_type IS 'LOGIN | LOGOUT | KEY_ROTATION | ENCRYPT_SUCCESS | ANOMALY_DETECTED | INTEGRITY_FAIL | AUTH_FAIL';


-- ================================================================
-- TABLE: system_config
-- ================================================================
CREATE TABLE IF NOT EXISTS public.system_config (
  id                   TEXT        PRIMARY KEY DEFAULT 'current',
  rsa_key_size         INTEGER     NOT NULL DEFAULT 2048,
  aes_key_size         INTEGER     NOT NULL DEFAULT 256,
  session_id           TEXT,
  username             TEXT,
  login_time           TIMESTAMPTZ,
  anomaly_threshold    NUMERIC     NOT NULL DEFAULT 0.05,
  update_interval_ms   INTEGER     NOT NULL DEFAULT 2000,
  max_readings_kept    INTEGER     NOT NULL DEFAULT 10000,
  alert_email          TEXT,
  timezone             TEXT        NOT NULL DEFAULT 'Asia/Jakarta',
  app_version          TEXT        NOT NULL DEFAULT '1.0.0',
  last_updated         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Pastikan selalu ada 1 baris config
INSERT INTO public.system_config (id) VALUES ('current')
ON CONFLICT (id) DO NOTHING;

COMMENT ON TABLE public.system_config IS 'Konfigurasi sistem aktif FORTRESS IoT';


-- ================================================================
-- TABLE: sensor_stats
-- ================================================================
CREATE TABLE IF NOT EXISTS public.sensor_stats (
  sensor_id       TEXT        PRIMARY KEY,
  total_readings  BIGINT      NOT NULL DEFAULT 0,
  anomaly_count   BIGINT      NOT NULL DEFAULT 0,
  warning_count   BIGINT      NOT NULL DEFAULT 0,
  last_value      NUMERIC,
  last_status     TEXT,
  min_value       NUMERIC,
  max_value       NUMERIC,
  avg_value       NUMERIC,
  last_updated    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed stats untuk 6 sensor
INSERT INTO public.sensor_stats (sensor_id, last_value, last_status, min_value, max_value, avg_value) VALUES
  ('TEMP-001', 24.5,   'normal', 24.5,   24.5,   24.5),
  ('HUM-002',  62.0,   'normal', 62.0,   62.0,   62.0),
  ('PRES-003', 1013.25,'normal', 1013.25,1013.25,1013.25),
  ('PH-004',   7.2,    'normal', 7.2,    7.2,    7.2),
  ('CO2-005',  420.0,  'normal', 420.0,  420.0,  420.0),
  ('VIB-006',  1.2,    'normal', 1.2,    1.2,    1.2)
ON CONFLICT (sensor_id) DO NOTHING;

COMMENT ON TABLE public.sensor_stats IS 'Statistik teragregasi per sensor IoT';


-- ================================================================
-- TABLE: alerts
-- ================================================================
CREATE TABLE IF NOT EXISTS public.alerts (
  id           BIGSERIAL   PRIMARY KEY,
  timestamp    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sensor_id    TEXT        NOT NULL,
  sensor_name  TEXT        NOT NULL,
  severity     TEXT        NOT NULL CHECK (severity IN ('WARNING', 'CRITICAL')),
  message      TEXT        NOT NULL,
  value        NUMERIC     NOT NULL,
  unit         TEXT        NOT NULL,
  acknowledged BOOLEAN     NOT NULL DEFAULT false,
  ack_by       TEXT,
  ack_time     TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_timestamp    ON public.alerts (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_sensor_id    ON public.alerts (sensor_id);
CREATE INDEX IF NOT EXISTS idx_alerts_severity     ON public.alerts (severity);
CREATE INDEX IF NOT EXISTS idx_alerts_acknowledged ON public.alerts (acknowledged) WHERE acknowledged = false;

COMMENT ON TABLE public.alerts IS 'Alert / notifikasi anomali sensor';


-- ================================================================
-- FUNCTION: update_sensor_stats()
-- Auto-update sensor_stats setiap ada INSERT di sensor_readings
-- ================================================================
CREATE OR REPLACE FUNCTION update_sensor_stats()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.sensor_stats (
    sensor_id, total_readings, anomaly_count, warning_count,
    last_value, last_status, min_value, max_value, avg_value, last_updated
  )
  VALUES (
    NEW.sensor_id, 1,
    CASE WHEN NEW.status = 'critical' THEN 1 ELSE 0 END,
    CASE WHEN NEW.status = 'warning'  THEN 1 ELSE 0 END,
    NEW.value, NEW.status,
    NEW.value, NEW.value, NEW.value,
    NOW()
  )
  ON CONFLICT (sensor_id) DO UPDATE SET
    total_readings = sensor_stats.total_readings + 1,
    anomaly_count  = sensor_stats.anomaly_count  + CASE WHEN NEW.status = 'critical' THEN 1 ELSE 0 END,
    warning_count  = sensor_stats.warning_count  + CASE WHEN NEW.status = 'warning'  THEN 1 ELSE 0 END,
    last_value     = NEW.value,
    last_status    = NEW.status,
    min_value      = LEAST(sensor_stats.min_value, NEW.value),
    max_value      = GREATEST(sensor_stats.max_value, NEW.value),
    avg_value      = (sensor_stats.avg_value * sensor_stats.total_readings + NEW.value) / (sensor_stats.total_readings + 1),
    last_updated   = NOW();

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Pasang trigger ke tabel sensor_readings
DROP TRIGGER IF EXISTS trg_update_sensor_stats ON public.sensor_readings;
CREATE TRIGGER trg_update_sensor_stats
  AFTER INSERT ON public.sensor_readings
  FOR EACH ROW EXECUTE FUNCTION update_sensor_stats();

COMMENT ON FUNCTION update_sensor_stats IS 'Auto-update statistik sensor setiap ada data baru';


-- ================================================================
-- FUNCTION: auto_create_alert()
-- Otomatis buat alert jika sensor status warning/critical
-- ================================================================
CREATE OR REPLACE FUNCTION auto_create_alert()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status IN ('warning', 'critical') AND NEW.is_anomaly = true THEN
    INSERT INTO public.alerts (sensor_id, sensor_name, severity, message, value, unit, timestamp)
    VALUES (
      NEW.sensor_id,
      NEW.sensor_name,
      UPPER(NEW.status),
      NEW.sensor_name || ' anomali terdeteksi! Nilai: ' || NEW.value || ' ' || NEW.unit,
      NEW.value,
      NEW.unit,
      NEW.timestamp
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_auto_create_alert ON public.sensor_readings;
CREATE TRIGGER trg_auto_create_alert
  AFTER INSERT ON public.sensor_readings
  FOR EACH ROW EXECUTE FUNCTION auto_create_alert();

COMMENT ON FUNCTION auto_create_alert IS 'Otomatis buat alert saat anomali terdeteksi';


-- ================================================================
-- ROW LEVEL SECURITY (RLS)
-- Aktifkan proteksi agar hanya user login yang bisa akses data
-- ================================================================
ALTER TABLE public.users           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sensor_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_logs   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_config   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sensor_stats    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts          ENABLE ROW LEVEL SECURITY;

-- Policy: Semua authenticated user bisa baca & tulis
-- (Bisa diperketat per role nanti)
CREATE POLICY "allow_authenticated_read"  ON public.sensor_readings FOR SELECT TO authenticated USING (true);
CREATE POLICY "allow_authenticated_insert" ON public.sensor_readings FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "allow_authenticated_delete" ON public.sensor_readings FOR DELETE TO authenticated USING (true);

CREATE POLICY "allow_authenticated_all"   ON public.security_logs  FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_authenticated_all"   ON public.system_config  FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_authenticated_all"   ON public.sensor_stats   FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_authenticated_all"   ON public.alerts         FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_authenticated_all"   ON public.sessions       FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_own_profile"         ON public.users          FOR ALL TO authenticated USING (true) WITH CHECK (true);


-- ================================================================
-- VIEW: v_recent_anomalies
-- Anomali terbaru yang belum di-acknowledge
-- ================================================================
CREATE OR REPLACE VIEW public.v_recent_anomalies AS
SELECT
  a.id,
  a.timestamp,
  a.sensor_id,
  a.sensor_name,
  a.severity,
  a.message,
  a.value,
  a.unit,
  a.acknowledged
FROM public.alerts a
WHERE a.acknowledged = false
ORDER BY a.timestamp DESC
LIMIT 50;

COMMENT ON VIEW public.v_recent_anomalies IS 'Alert terbaru yang belum dikonfirmasi';


-- ================================================================
-- VIEW: v_sensor_summary
-- Ringkasan status semua sensor
-- ================================================================
CREATE OR REPLACE VIEW public.v_sensor_summary AS
SELECT
  ss.sensor_id,
  ss.last_value,
  ss.last_status,
  ss.total_readings,
  ss.anomaly_count,
  ss.warning_count,
  ss.min_value,
  ss.max_value,
  ROUND(ss.avg_value::NUMERIC, 3) AS avg_value,
  ss.last_updated
FROM public.sensor_stats ss
ORDER BY ss.sensor_id;

COMMENT ON VIEW public.v_sensor_summary IS 'Ringkasan status dan statistik semua sensor';


-- ================================================================
-- VIEW: v_dashboard_stats
-- Statistik untuk dashboard utama
-- ================================================================
CREATE OR REPLACE VIEW public.v_dashboard_stats AS
SELECT
  (SELECT COUNT(*) FROM public.sensor_readings)                                      AS total_readings,
  (SELECT COUNT(*) FROM public.security_logs)                                         AS total_logs,
  (SELECT COUNT(*) FROM public.security_logs WHERE severity = 'CRITICAL')             AS critical_events,
  (SELECT COUNT(*) FROM public.security_logs WHERE severity = 'WARNING')              AS warning_events,
  (SELECT COUNT(*) FROM public.sensor_readings WHERE status != 'normal')              AS total_anomalies,
  (SELECT COALESCE(SUM(packet_size), 0) FROM public.sensor_readings)                 AS total_encrypted_bytes,
  (SELECT COUNT(*) FROM public.alerts WHERE acknowledged = false)                     AS pending_alerts,
  (SELECT COUNT(*) FROM public.sessions WHERE is_active = true)                       AS active_sessions;

COMMENT ON VIEW public.v_dashboard_stats IS 'Statistik ringkasan untuk halaman dashboard';


-- ================================================================
-- DONE ✅
-- ================================================================
SELECT 'FORTRESS IoT Database berhasil dibuat! 🔒' AS status;

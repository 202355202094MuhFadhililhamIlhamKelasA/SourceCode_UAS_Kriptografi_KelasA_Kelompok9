// @ts-nocheck
/**
 * FORTRESS IoT — Supabase Database Integration
 * Menggantikan IndexedDB lokal dengan Supabase (PostgreSQL cloud)
 *
 * SETUP (5 menit):
 *   1. Buka https://supabase.com → buat project baru
 *   2. Pergi ke SQL Editor → paste isi file supabase-schema.sql → Run
 *   3. Pergi ke Project Settings → API → copy URL dan anon key
 *   4. Isi SUPABASE_URL dan SUPABASE_ANON_KEY di bawah
 *   5. Tambahkan CDN Supabase di HTML (lihat komentar di bawah)
 */

// ─── Konfigurasi Supabase ─────────────────────────────────────────────────────
// Ganti dengan nilai dari: Supabase → Project Settings → API
const SUPABASE_URL      = 'https://vijshswzfardyiryvecm.supabase.co';  // ← ganti
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZpanNoc3d6ZmFyZHlpcnl2ZWNtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQxNDE3MTcsImV4cCI6MjA5OTcxNzcxN30.zZiefbY3qz11oqq07H0qKI4Fp1Np1FmxddNtBFucm3g'; // ← ganti

// ─── Tambahkan di HTML sebelum file ini ───────────────────────────────────────
// <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
// <script src="js/supabase-db.js"></script>

const FortressDB = (() => {
  'use strict';

  let supabase = null;

  // ─── Init ─────────────────────────────────────────────────────────────────
  function init() {
    if (supabase) return supabase;

    if (typeof window.supabase === 'undefined' || !window.supabase.createClient) {
      console.error('[FortressDB] Supabase SDK belum di-load. Tambahkan CDN di HTML.');
      return null;
    }

    supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    console.log('[FortressDB] Supabase terhubung ✅');
    return supabase;
  }

  function db() {
    return init();
  }

  // ─── Helper: lempar error jika query gagal ─────────────────────────────────
  function check({ data, error }) {
    if (error) throw new Error(`[Supabase] ${error.message}`);
    return data;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // AUTH — Login / Logout (menggunakan Supabase Auth)
  // ═══════════════════════════════════════════════════════════════════════════

  async function signIn(email, password) {
    const { data, error } = await db().auth.signInWithPassword({ email, password });
    if (error) throw new Error(`Login gagal: ${error.message}`);
    return data.user;
  }

  async function signOut() {
    await db().auth.signOut();
  }

  function getCurrentUser() {
    return db().auth.getUser();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SENSOR READINGS
  // ═══════════════════════════════════════════════════════════════════════════

  async function saveSensorReading(record) {
    const row = {
      sensor_id:         record.sensorId,
      sensor_name:       record.name,
      timestamp:         record.timestamp,
      value:             record.rawValue,
      unit:              record.unit,
      location:          record.location || 'Industrial Zone A',
      status:            record.status,
      packet_id:         record.packetId,
      node_id:           record.nodeId        || null,
      algorithm:         record.algorithm     || 'AES-256-GCM + RSA-OAEP-2048',
      sha256_hash:       record.sha256Hash    || null,
      packet_size:       record.encryptedPayload ? record.encryptedPayload.length : 0,
      // Simpan sebagai Base64 string agar bisa masuk TEXT column
      encrypted_payload: record.encryptedPayload
        ? btoa(String.fromCharCode(...record.encryptedPayload)) : null,
      encrypted_key:     record.encryptedKey
        ? btoa(String.fromCharCode(...record.encryptedKey)) : null,
      iv:                record.iv
        ? btoa(String.fromCharCode(...record.iv)) : null,
      session_id:        record.sessionId     || null,
      is_anomaly:        record.isAnomaly     || false,
    };

    const result = check(await db().from('sensor_readings').insert(row).select('id').single());
    return result.id;
  }

  async function getAllSensorReadings(limit = 100) {
    return check(
      await db()
        .from('sensor_readings')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(limit)
    );
  }

  async function getSensorReadingById(id) {
    return check(
      await db()
        .from('sensor_readings')
        .select('*')
        .eq('id', id)
        .single()
    );
  }

  async function getReadingsBySensorId(sensorId, limit = 50) {
    return check(
      await db()
        .from('sensor_readings')
        .select('*')
        .eq('sensor_id', sensorId)
        .order('timestamp', { ascending: false })
        .limit(limit)
    );
  }

  async function countReadings() {
    const { count, error } = await db()
      .from('sensor_readings')
      .select('*', { count: 'exact', head: true });
    if (error) throw new Error(error.message);
    return count;
  }

  async function clearAllReadings() {
    check(await db().from('sensor_readings').delete().neq('id', 0));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SECURITY LOGS
  // ═══════════════════════════════════════════════════════════════════════════

  async function addSecurityLog(log) {
    const row = {
      event_type: log.eventType,
      severity:   log.severity   || 'INFO',
      details:    log.details,
      sensor_id:  log.sensorId   || null,
      node_id:    log.nodeId     || null,
      source_ip:  log.sourceIp   || '192.168.1.' + (Math.floor(Math.random() * 200) + 10),
      session_id: log.sessionId  || null,
      username:   log.username   || null,
    };

    return check(await db().from('security_logs').insert(row).select('id').single());
  }

  async function getAllSecurityLogs(limit = 200) {
    return check(
      await db()
        .from('security_logs')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(limit)
    );
  }

  async function getLogsBySeverity(severity) {
    return check(
      await db()
        .from('security_logs')
        .select('*')
        .eq('severity', severity)
        .order('timestamp', { ascending: false })
    );
  }

  async function countLogs() {
    const { count, error } = await db()
      .from('security_logs')
      .select('*', { count: 'exact', head: true });
    if (error) throw new Error(error.message);
    return count;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SYSTEM CONFIG
  // ═══════════════════════════════════════════════════════════════════════════

  async function saveConfig(config) {
    check(
      await db()
        .from('system_config')
        .upsert({ id: 'current', ...config, last_updated: new Date().toISOString() })
    );
  }

  async function getConfig() {
    return check(
      await db()
        .from('system_config')
        .select('*')
        .eq('id', 'current')
        .single()
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SESSIONS
  // ═══════════════════════════════════════════════════════════════════════════

  async function saveSession(sessionId, sessionData) {
    check(
      await db().from('sessions').upsert({
        session_id:     sessionId,
        username:       sessionData.username,
        name:           sessionData.name,
        role:           sessionData.role,
        login_time:     sessionData.loginTime,
        is_active:      true,
        public_key_jwk: sessionData.publicKeyJWK
          ? JSON.stringify(sessionData.publicKeyJWK) : null,
        last_activity:  new Date().toISOString(),
      })
    );
  }

  async function endSession(sessionId) {
    check(
      await db()
        .from('sessions')
        .update({ is_active: false, logout_time: new Date().toISOString() })
        .eq('session_id', sessionId)
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SENSOR STATS (diupdate otomatis oleh trigger DB)
  // ═══════════════════════════════════════════════════════════════════════════

  async function getSensorStats(sensorId) {
    if (sensorId) {
      return check(
        await db()
          .from('sensor_stats')
          .select('*')
          .eq('sensor_id', sensorId)
          .single()
      );
    }
    return check(await db().from('v_sensor_summary').select('*'));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ALERTS
  // ═══════════════════════════════════════════════════════════════════════════

  async function addAlert(alert) {
    return check(
      await db().from('alerts').insert({
        sensor_id:   alert.sensorId,
        sensor_name: alert.sensorName,
        severity:    alert.severity,
        message:     alert.message,
        value:       alert.value,
        unit:        alert.unit,
      }).select('id').single()
    );
  }

  async function getAllAlerts(limit = 100) {
    return check(
      await db()
        .from('alerts')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(limit)
    );
  }

  async function getPendingAlerts() {
    return check(await db().from('v_recent_anomalies').select('*'));
  }

  async function acknowledgeAlert(alertId, username) {
    check(
      await db()
        .from('alerts')
        .update({ acknowledged: true, ack_by: username, ack_time: new Date().toISOString() })
        .eq('id', alertId)
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // DASHBOARD STATS (view teragregasi)
  // ═══════════════════════════════════════════════════════════════════════════

  async function getStats() {
    // Gunakan view v_dashboard_stats yang sudah dibuat di SQL schema
    const row = check(await db().from('v_dashboard_stats').select('*').single());
    return {
      totalReadings:   Number(row.total_readings),
      totalLogs:       Number(row.total_logs),
      criticalEvents:  Number(row.critical_events),
      warningEvents:   Number(row.warning_events),
      anomalies:       Number(row.total_anomalies),
      encryptedBytes:  Number(row.total_encrypted_bytes),
      pendingAlerts:   Number(row.pending_alerts),
      activeSessions:  Number(row.active_sessions),
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // REALTIME SUBSCRIPTION (Supabase Realtime — seperti WebSocket)
  // ═══════════════════════════════════════════════════════════════════════════

  let realtimeChannel = null;

  /**
   * Dengarkan data sensor baru secara real-time
   * @param {Function} onReading   - callback(record)
   * @param {Function} onLog       - callback(log)
   * @param {Function} onAlert     - callback(alert)
   */
  function subscribeRealtime({ onReading, onLog, onAlert } = {}) {
    if (realtimeChannel) realtimeChannel.unsubscribe();

    realtimeChannel = db()
      .channel('fortress-realtime')
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'sensor_readings' },
        payload => onReading && onReading(payload.new)
      )
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'security_logs' },
        payload => onLog && onLog(payload.new)
      )
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'alerts' },
        payload => onAlert && onAlert(payload.new)
      )
      .subscribe();

    return realtimeChannel;
  }

  function unsubscribeRealtime() {
    if (realtimeChannel) {
      realtimeChannel.unsubscribe();
      realtimeChannel = null;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // EXPORT CSV
  // ═══════════════════════════════════════════════════════════════════════════

  async function exportReadingsCSV() {
    const records = await getAllSensorReadings(5000);
    const headers = ['ID','Sensor ID','Sensor Name','Timestamp','Value','Unit','Status','Packet ID','Algorithm','Size (bytes)','SHA256 (16 char)','Is Anomaly'];
    const rows = records.map(r => [
      r.id, r.sensor_id, r.sensor_name, r.timestamp,
      r.value, r.unit, r.status, r.packet_id,
      r.algorithm, r.packet_size,
      r.sha256_hash ? r.sha256_hash.substring(0, 16) + '...' : '',
      r.is_anomaly,
    ]);

    const csv  = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `fortress-iot-supabase-export-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ─── Public API ───────────────────────────────────────────────────────────
  return {
    init,

    // Auth
    signIn,
    signOut,
    getCurrentUser,

    // Sensor Readings
    saveSensorReading,
    getAllSensorReadings,
    getSensorReadingById,
    getReadingsBySensorId,
    countReadings,
    clearAllReadings,

    // Security Logs
    addSecurityLog,
    getAllSecurityLogs,
    getLogsBySeverity,
    countLogs,

    // Config
    saveConfig,
    getConfig,

    // Sessions
    saveSession,
    endSession,

    // Stats
    getSensorStats,

    // Alerts
    addAlert,
    getAllAlerts,
    getPendingAlerts,
    acknowledgeAlert,

    // Dashboard
    getStats,

    // Realtime
    subscribeRealtime,
    unsubscribeRealtime,

    // Export
    exportReadingsCSV,
  };
})();

// Expose globally (kompatibel dengan kode existing)
window.FortressDB = FortressDB;

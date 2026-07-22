/**
 * FORTRESS IoT — Firebase Database Integration
 * Menggantikan IndexedDB lokal dengan Firebase Realtime Database
 * 
 * SETUP:
 *   1. Buat project di https://console.firebase.google.com
 *   2. Aktifkan Realtime Database
 *   3. Aktifkan Authentication (Email/Password)
 *   4. Isi firebaseConfig di bawah dengan config dari Firebase Console
 *   5. Upload database/firebase-database.rules.json ke Firebase Rules
 */

// ─── Firebase Configuration ───────────────────────────────────────────────────
// Ganti dengan config dari: Firebase Console → Project Settings → Your apps → SDK setup
const firebaseConfig = {
  apiKey:            "YOUR_API_KEY",
  authDomain:        "YOUR_PROJECT_ID.firebaseapp.com",
  databaseURL:       "https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com",
  projectId:         "YOUR_PROJECT_ID",
  storageBucket:     "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId:             "YOUR_APP_ID",
};

// ─── Firebase Init ────────────────────────────────────────────────────────────
// Import CDN di HTML sebelum file ini:
// <script type="module" src="js/firebase-db.js"></script>
// ATAU pakai compat SDK (script tag klasik):
// <script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js"></script>
// <script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-auth-compat.js"></script>
// <script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-database-compat.js"></script>

const FortressFirebase = (() => {
  'use strict';

  let app = null;
  let auth = null;
  let db = null;
  let currentUser = null;

  // ─── Init Firebase ─────────────────────────────────────────────────────────
  function init() {
    if (app) return { app, auth, db };

    // Pastikan firebase sudah di-load via CDN
    if (typeof firebase === 'undefined') {
      console.error('[FortressFirebase] Firebase SDK belum di-load. Tambahkan script CDN di HTML.');
      return null;
    }

    app  = firebase.initializeApp(firebaseConfig);
    auth = firebase.auth();
    db   = firebase.database();

    // Auth state listener
    auth.onAuthStateChanged(user => {
      currentUser = user;
      console.log('[FortressFirebase] Auth state:', user ? `logged in as ${user.email}` : 'logged out');
    });

    console.log('[FortressFirebase] Initialized.');
    return { app, auth, db };
  }

  // ─── Auth: Login dengan Firebase ──────────────────────────────────────────
  // (Email/Password yang terdaftar di Firebase Authentication)
  async function signIn(email, password) {
    init();
    const cred = await auth.signInWithEmailAndPassword(email, password);
    currentUser = cred.user;
    return cred.user;
  }

  async function signOut() {
    init();
    await auth.signOut();
    currentUser = null;
  }

  function getCurrentUser() {
    return currentUser || (auth ? auth.currentUser : null);
  }

  // ─── Helper: push with timestamp key ──────────────────────────────────────
  function ref(path) {
    init();
    return db.ref(path);
  }

  // ─── Sensor Readings ──────────────────────────────────────────────────────
  async function saveSensorReading(record) {
    const entry = {
      sensor_id:         record.sensorId,
      sensor_name:       record.name,
      timestamp:         record.timestamp,
      value:             record.rawValue,
      unit:              record.unit,
      location:          record.location || 'Industrial Zone A',
      status:            record.status,
      packet_id:         record.packetId,
      node_id:           record.nodeId || null,
      algorithm:         record.algorithm || 'AES-256-GCM + RSA-OAEP-2048',
      sha256_hash:       record.sha256Hash || '',
      packet_size:       record.encryptedPayload ? record.encryptedPayload.length : 0,
      // Simpan sebagai Base64 string agar Firebase-kompatibel
      encrypted_payload: record.encryptedPayload ? btoa(String.fromCharCode(...record.encryptedPayload)) : '',
      encrypted_key:     record.encryptedKey     ? btoa(String.fromCharCode(...record.encryptedKey))     : '',
      iv:                record.iv               ? btoa(String.fromCharCode(...record.iv))               : '',
      session_id:        record.sessionId || '',
      is_anomaly:        record.isAnomaly || false,
    };
    const newRef = await ref('sensor_readings').push(entry);
    return newRef.key;
  }

  async function getAllSensorReadings(limitCount = 100) {
    const snap = await ref('sensor_readings').limitToLast(limitCount).once('value');
    const data = snap.val() || {};
    return Object.entries(data)
      .map(([key, val]) => ({ firebaseKey: key, ...val }))
      .reverse();
  }

  async function getReadingsBySensorId(sensorId, limitCount = 50) {
    const snap = await ref('sensor_readings')
      .orderByChild('sensor_id')
      .equalTo(sensorId)
      .limitToLast(limitCount)
      .once('value');
    const data = snap.val() || {};
    return Object.entries(data)
      .map(([key, val]) => ({ firebaseKey: key, ...val }))
      .reverse();
  }

  async function countReadings() {
    const snap = await ref('sensor_readings').once('value');
    return snap.numChildren();
  }

  async function clearAllReadings() {
    await ref('sensor_readings').remove();
  }

  // ─── Security Logs ────────────────────────────────────────────────────────
  async function addSecurityLog(log) {
    const user = getCurrentUser();
    const entry = {
      timestamp:  new Date().toISOString(),
      event_type: log.eventType,
      sensor_id:  log.sensorId  || null,
      details:    log.details,
      severity:   log.severity  || 'INFO',
      source_ip:  log.sourceIp  || '192.168.1.' + (Math.floor(Math.random() * 200) + 10),
      node_id:    log.nodeId    || null,
      session_id: log.sessionId || '',
      username:   log.username  || (user ? user.email : ''),
    };
    const newRef = await ref('security_logs').push(entry);
    return newRef.key;
  }

  async function getAllSecurityLogs(limitCount = 200) {
    const snap = await ref('security_logs').limitToLast(limitCount).once('value');
    const data = snap.val() || {};
    return Object.entries(data)
      .map(([key, val]) => ({ firebaseKey: key, ...val }))
      .reverse();
  }

  async function getLogsBySeverity(severity) {
    const snap = await ref('security_logs')
      .orderByChild('severity')
      .equalTo(severity)
      .once('value');
    const data = snap.val() || {};
    return Object.entries(data)
      .map(([key, val]) => ({ firebaseKey: key, ...val }))
      .reverse();
  }

  async function countLogs() {
    const snap = await ref('security_logs').once('value');
    return snap.numChildren();
  }

  // ─── System Config ────────────────────────────────────────────────────────
  async function saveConfig(config) {
    await ref('system_config/current').update({
      ...config,
      last_updated: new Date().toISOString(),
    });
  }

  async function getConfig() {
    const snap = await ref('system_config/current').once('value');
    return snap.val();
  }

  // ─── Sessions ─────────────────────────────────────────────────────────────
  async function saveSession(sessionId, sessionData) {
    await ref(`sessions/${sessionId}`).set({
      ...sessionData,
      isActive:     true,
      lastActivity: new Date().toISOString(),
    });
  }

  async function endSession(sessionId) {
    await ref(`sessions/${sessionId}`).update({
      isActive:   false,
      logoutTime: new Date().toISOString(),
    });
  }

  // ─── Sensor Stats (Aggregated) ────────────────────────────────────────────
  async function updateSensorStats(sensorId, value, status) {
    const statsRef = ref(`sensor_stats/${sensorId}`);
    const snap = await statsRef.once('value');
    const existing = snap.val() || {
      total_readings: 0,
      anomaly_count:  0,
      warning_count:  0,
      min_value:      value,
      max_value:      value,
      avg_value:      value,
    };

    const newTotal = existing.total_readings + 1;
    const newAvg   = ((existing.avg_value * existing.total_readings) + value) / newTotal;

    await statsRef.set({
      total_readings: newTotal,
      anomaly_count:  existing.anomaly_count  + (status === 'critical' ? 1 : 0),
      warning_count:  existing.warning_count  + (status === 'warning'  ? 1 : 0),
      last_value:     value,
      last_status:    status,
      last_updated:   new Date().toISOString(),
      min_value:      Math.min(existing.min_value, value),
      max_value:      Math.max(existing.max_value, value),
      avg_value:      parseFloat(newAvg.toFixed(4)),
    });
  }

  // ─── Alerts ───────────────────────────────────────────────────────────────
  async function addAlert(alert) {
    const entry = {
      timestamp:   new Date().toISOString(),
      sensor_id:   alert.sensorId,
      sensor_name: alert.sensorName,
      severity:    alert.severity,
      message:     alert.message,
      value:       alert.value,
      unit:        alert.unit,
      acknowledged: false,
      ack_by:      null,
      ack_time:    null,
    };
    const newRef = await ref('alerts').push(entry);
    return newRef.key;
  }

  async function getAllAlerts(limitCount = 100) {
    const snap = await ref('alerts').limitToLast(limitCount).once('value');
    const data = snap.val() || {};
    return Object.entries(data)
      .map(([key, val]) => ({ firebaseKey: key, ...val }))
      .reverse();
  }

  async function acknowledgeAlert(alertKey, username) {
    await ref(`alerts/${alertKey}`).update({
      acknowledged: true,
      ack_by:       username,
      ack_time:     new Date().toISOString(),
    });
  }

  // ─── Statistics ───────────────────────────────────────────────────────────
  async function getStats() {
    const [readingCount, logCount] = await Promise.all([
      countReadings(),
      countLogs(),
    ]);

    const logs    = await getAllSecurityLogs(1000);
    const readings = await getAllSensorReadings(1000);

    return {
      totalReadings:  readingCount,
      totalLogs:      logCount,
      criticalEvents: logs.filter(l => l.severity === 'CRITICAL').length,
      warningEvents:  logs.filter(l => l.severity === 'WARNING').length,
      anomalies:      readings.filter(r => r.status !== 'normal').length,
      encryptedBytes: readings.reduce((acc, r) => acc + (r.packet_size || 0), 0),
    };
  }

  // ─── Real-time Listener (Sensor Readings) ─────────────────────────────────
  // Gunakan untuk mendengar data baru secara real-time
  function onNewReading(callback) {
    return ref('sensor_readings').limitToLast(1).on('child_added', snap => {
      callback({ firebaseKey: snap.key, ...snap.val() });
    });
  }

  function offNewReading() {
    ref('sensor_readings').off('child_added');
  }

  // ─── Real-time Listener (Security Logs) ───────────────────────────────────
  function onNewLog(callback) {
    return ref('security_logs').limitToLast(1).on('child_added', snap => {
      callback({ firebaseKey: snap.key, ...snap.val() });
    });
  }

  function offNewLog() {
    ref('security_logs').off('child_added');
  }

  // ─── Export CSV ───────────────────────────────────────────────────────────
  async function exportReadingsCSV() {
    const records = await getAllSensorReadings(5000);
    const headers = ['Firebase Key','Sensor ID','Sensor Name','Timestamp','Value','Unit','Status','Packet ID','Algorithm','Size (bytes)','SHA256 (16 char)','Is Anomaly'];
    const rows = records.map(r => [
      r.firebaseKey,
      r.sensor_id,
      r.sensor_name,
      r.timestamp,
      r.value,
      r.unit,
      r.status,
      r.packet_id,
      r.algorithm,
      r.packet_size,
      r.sha256_hash ? r.sha256_hash.substring(0, 16) + '...' : '',
      r.is_anomaly,
    ]);

    const csv  = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `fortress-iot-firebase-export-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ─── Public API ───────────────────────────────────────────────────────────
  return {
    init,
    signIn,
    signOut,
    getCurrentUser,

    // Sensor Readings
    saveSensorReading,
    getAllSensorReadings,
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

    // Sensor Stats
    updateSensorStats,

    // Alerts
    addAlert,
    getAllAlerts,
    acknowledgeAlert,

    // Statistics
    getStats,

    // Real-time listeners
    onNewReading,
    offNewReading,
    onNewLog,
    offNewLog,

    // Export
    exportReadingsCSV,
  };
})();

window.FortressFirebase = FortressFirebase;

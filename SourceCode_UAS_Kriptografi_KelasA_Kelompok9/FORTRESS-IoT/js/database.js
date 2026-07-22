/**
 * FORTRESS IoT — IndexedDB Database Manager
 * Manages persistent storage of encrypted sensor readings and security logs
 */

const FortressDB = (() => {
  'use strict';

  const DB_NAME = 'FortressIoT';
  const DB_VERSION = 1;
  let db = null;

  const STORES = {
    SENSOR_READINGS: 'sensor_readings',
    SECURITY_LOGS: 'security_logs',
    SYSTEM_CONFIG: 'system_config',
  };

  // ─── Initialize DB ────────────────────────────────────────
  function init() {
    return new Promise((resolve, reject) => {
      if (db) { resolve(db); return; }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const database = event.target.result;

        // sensor_readings store
        if (!database.objectStoreNames.contains(STORES.SENSOR_READINGS)) {
          const store = database.createObjectStore(STORES.SENSOR_READINGS, {
            keyPath: 'id',
            autoIncrement: true,
          });
          store.createIndex('sensor_id', 'sensor_id', { unique: false });
          store.createIndex('timestamp', 'timestamp', { unique: false });
          store.createIndex('status', 'status', { unique: false });
        }

        // security_logs store
        if (!database.objectStoreNames.contains(STORES.SECURITY_LOGS)) {
          const logStore = database.createObjectStore(STORES.SECURITY_LOGS, {
            keyPath: 'id',
            autoIncrement: true,
          });
          logStore.createIndex('event_type', 'event_type', { unique: false });
          logStore.createIndex('severity', 'severity', { unique: false });
          logStore.createIndex('timestamp', 'timestamp', { unique: false });
        }

        // system_config store
        if (!database.objectStoreNames.contains(STORES.SYSTEM_CONFIG)) {
          database.createObjectStore(STORES.SYSTEM_CONFIG, { keyPath: 'id' });
        }
      };

      request.onsuccess = (event) => {
        db = event.target.result;
        resolve(db);
      };

      request.onerror = () => reject(request.error);
    });
  }

  // ─── Generic IDB Helper ───────────────────────────────────
  function transaction(storeName, mode = 'readonly') {
    return db.transaction(storeName, mode).objectStore(storeName);
  }

  function promisify(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  // ─── Sensor Readings CRUD ─────────────────────────────────
  async function saveSensorReading(record) {
    await init();
    const store = transaction(STORES.SENSOR_READINGS, 'readwrite');
    const id = await promisify(store.add({
      sensor_id: record.sensorId,
      sensor_name: record.name,
      timestamp: record.timestamp,
      raw_value: record.rawValue,       // for demo purposes
      unit: record.unit,
      location: record.location || 'Zone-A',
      // Encrypted fields (stored as Uint8Array converted to Array for serialization)
      encrypted_payload: Array.from(record.encryptedPayload),
      encrypted_key: Array.from(record.encryptedKey),
      iv: Array.from(record.iv),
      sha256_hash: record.sha256Hash,
      packet_id: record.packetId,
      status: record.status,
      algorithm: record.algorithm || 'AES-256-GCM + RSA-OAEP-2048',
      packet_size: record.encryptedPayload.length,
    }));
    return id;
  }

  async function getAllSensorReadings(limit = 100) {
    await init();
    const store = transaction(STORES.SENSOR_READINGS);
    const records = await promisify(store.getAll());
    return records.reverse().slice(0, limit);
  }

  async function getSensorReadingById(id) {
    await init();
    const store = transaction(STORES.SENSOR_READINGS);
    return promisify(store.get(id));
  }

  async function getReadingsBySensorId(sensorId, limit = 50) {
    await init();
    const store = transaction(STORES.SENSOR_READINGS);
    const index = store.index('sensor_id');
    const records = await promisify(index.getAll(sensorId));
    return records.reverse().slice(0, limit);
  }

  async function countReadings() {
    await init();
    const store = transaction(STORES.SENSOR_READINGS);
    return promisify(store.count());
  }

  async function clearAllReadings() {
    await init();
    const store = transaction(STORES.SENSOR_READINGS, 'readwrite');
    return promisify(store.clear());
  }

  // ─── Security Logs CRUD ───────────────────────────────────
  async function addSecurityLog(log) {
    await init();
    const store = transaction(STORES.SECURITY_LOGS, 'readwrite');
    return promisify(store.add({
      timestamp: new Date().toISOString(),
      event_type: log.eventType,
      sensor_id: log.sensorId || null,
      details: log.details,
      severity: log.severity || 'INFO',
      source_ip: log.sourceIp || '192.168.1.' + (Math.floor(Math.random() * 200) + 10),
      node_id: log.nodeId || null,
    }));
  }

  async function getAllSecurityLogs(limit = 200) {
    await init();
    const store = transaction(STORES.SECURITY_LOGS);
    const records = await promisify(store.getAll());
    return records.reverse().slice(0, limit);
  }

  async function getLogsBySeverity(severity) {
    await init();
    const store = transaction(STORES.SECURITY_LOGS);
    const index = store.index('severity');
    const records = await promisify(index.getAll(severity));
    return records.reverse();
  }

  async function countLogs() {
    await init();
    const store = transaction(STORES.SECURITY_LOGS);
    return promisify(store.count());
  }

  // ─── System Config ────────────────────────────────────────
  async function saveConfig(config) {
    await init();
    const store = transaction(STORES.SYSTEM_CONFIG, 'readwrite');
    return promisify(store.put({ id: 'current', ...config }));
  }

  async function getConfig() {
    await init();
    const store = transaction(STORES.SYSTEM_CONFIG);
    return promisify(store.get('current'));
  }

  // ─── Statistics ───────────────────────────────────────────
  async function getStats() {
    const [readingCount, logCount] = await Promise.all([
      countReadings(),
      countLogs(),
    ]);

    const logs = await getAllSecurityLogs(1000);
    const criticalLogs = logs.filter(l => l.severity === 'CRITICAL').length;
    const warningLogs = logs.filter(l => l.severity === 'WARNING').length;

    const readings = await getAllSensorReadings(1000);
    const anomalies = readings.filter(r => r.status !== 'normal').length;

    return {
      totalReadings: readingCount,
      totalLogs: logCount,
      criticalEvents: criticalLogs,
      warningEvents: warningLogs,
      anomalies,
      encryptedBytes: readings.reduce((acc, r) => acc + (r.packet_size || 0), 0),
    };
  }

  // ─── Export to CSV ────────────────────────────────────────
  async function exportReadingsCSV() {
    const records = await getAllSensorReadings(5000);
    const headers = ['ID','Sensor','Timestamp','Status','PacketID','Algorithm','Size(bytes)','SHA256'];
    const rows = records.map(r => [
      r.id, r.sensor_id, r.timestamp, r.status,
      r.packet_id, r.algorithm, r.packet_size,
      r.sha256_hash ? r.sha256_hash.substring(0, 16) + '...' : '',
    ]);

    const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fortress-iot-export-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return {
    init,
    STORES,
    saveSensorReading,
    getAllSensorReadings,
    getSensorReadingById,
    getReadingsBySensorId,
    countReadings,
    clearAllReadings,
    addSecurityLog,
    getAllSecurityLogs,
    getLogsBySeverity,
    countLogs,
    saveConfig,
    getConfig,
    getStats,
    exportReadingsCSV,
  };
})();

window.FortressDB = FortressDB;

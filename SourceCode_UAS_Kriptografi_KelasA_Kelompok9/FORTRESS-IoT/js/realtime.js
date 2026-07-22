// @ts-nocheck
/**
 * FORTRESS IoT — Real-Time Loop
 * Coordinates sensor reads, encryption, DB writes, and UI updates
 */

const FortressRealtime = (() => {
  'use strict';

  let running = false;
  let encryptionQueue = [];
  let processedCount = 0;
  let droppedCount = 0;
  let encryptionRate = 0;
  let lastRateCheck = Date.now();
  let rateWindow = 0;

  const updateCallbacks = new Map();

  // ─── Register UI update callbacks ────────────────────────
  function on(event, callback) {
    if (!updateCallbacks.has(event)) updateCallbacks.set(event, []);
    updateCallbacks.get(event).push(callback);
  }

  function emit(event, data) {
    const cbs = updateCallbacks.get(event) || [];
    cbs.forEach(cb => { try { cb(data); } catch(e) { console.error(e); } });
  }

  // ─── Main Processing Pipeline ─────────────────────────────
  async function processSensorReadings(readings, tickCount) {
    const publicKey = FortressAuth.getPublicKey();
    if (!publicKey) return;

    const sensorIds = Object.keys(readings);

    // Process each sensor reading through encryption pipeline
    for (const sensorId of sensorIds) {
      const reading = readings[sensorId];

      try {
        // 1. Encrypt the sensor payload
        const encResult = await FortressCrypto.hybridEncrypt(
          {
            sensorId: reading.sensorId,
            value: reading.value,
            unit: reading.unit,
            status: reading.status,
            location: reading.location,
            nodeId: reading.nodeId,
            timestamp: reading.timestamp,
          },
          publicKey
        );

        // 2. Save to IndexedDB
        const recordId = await FortressDB.saveSensorReading({
          sensorId: reading.sensorId,
          name: reading.name,
          timestamp: reading.timestamp,
          rawValue: reading.value,
          unit: reading.unit,
          location: reading.location,
          encryptedPayload: encResult.encryptedPayload,
          encryptedKey: encResult.encryptedKey,
          iv: encResult.iv,
          sha256Hash: encResult.sha256Hash,
          packetId: reading.packetId,
          status: reading.status,
          algorithm: encResult.algorithm,
        });

        processedCount++;
        rateWindow++;

        // 3. Log anomalies
        if (reading.isAnomaly) {
          await FortressDB.addSecurityLog({
            eventType: 'ANOMALY',
            sensorId: reading.sensorId,
            nodeId: reading.nodeId,
            details: `Anomaly detected on ${reading.name}: ${reading.value.toFixed(3)} ${reading.unit} (${reading.status.toUpperCase()})`,
            severity: reading.status === 'critical' ? 'CRITICAL' : 'WARNING',
          });
        }

        // 4. Emit encrypted packet event to UI
        emit('packet', {
          sensorId: reading.sensorId,
          name: reading.name,
          value: reading.value,
          unit: reading.unit,
          status: reading.status,
          packetId: reading.packetId,
          encryptedHex: FortressCrypto.bufferToHex(encResult.encryptedPayload).substring(0, 32) + '...',
          sha256Hash: encResult.sha256Hash.substring(0, 16) + '...',
          timestamp: reading.timestamp,
          recordId,
          isAnomaly: reading.isAnomaly,
        });

      } catch (err) {
        droppedCount++;
        console.error(`Encryption error for ${sensorId}:`, err);
      }
    }

    // Update rate every second
    const now = Date.now();
    if (now - lastRateCheck >= 1000) {
      encryptionRate = rateWindow;
      rateWindow = 0;
      lastRateCheck = now;
    }

    // Emit stats
    emit('stats', {
      processedCount,
      droppedCount,
      encryptionRate,
      tickCount,
      sensorStats: FortressSensors.getStats(),
    });
  }

  // ─── Start / Stop ─────────────────────────────────────────
  async function start() {
    if (running) return;
    running = true;

    // Init DB
    await FortressDB.init();

    // Log start
    await FortressDB.addSecurityLog({
      eventType: 'SYSTEM_START',
      details: 'FORTRESS IoT real-time monitoring started. Encryption pipeline active.',
      severity: 'INFO',
    });

    // Start sensor simulation
    FortressSensors.onUpdate(processSensorReadings);
    FortressSensors.start();

    emit('status', { running: true });
  }

  function stop() {
    if (!running) return;
    running = false;
    FortressSensors.stop();
    emit('status', { running: false });
  }

  function isRunning() { return running; }

  function getMetrics() {
    return { processedCount, droppedCount, encryptionRate };
  }

  return { start, stop, isRunning, on, getMetrics };
})();

window.FortressRealtime = FortressRealtime;

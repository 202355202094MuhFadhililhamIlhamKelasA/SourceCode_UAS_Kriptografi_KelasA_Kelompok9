// @ts-nocheck
/**
 * FORTRESS IoT — Sensor Data Simulator
 * Generates realistic IoT sensor telemetry with anomaly injection
 */

const FortressSensors = (() => {
  'use strict';

  // ─── Sensor Definitions ───────────────────────────────────
  const SENSORS = [
    {
      id: 'TEMP-001',
      name: 'Temperature',
      unit: '°C',
      icon: 'thermometer',
      base: 24.5,
      range: [15, 45],
      normalRange: [18, 30],
      noise: 0.3,
      drift: 0.05,
      color: '#ff6b6b',
    },
    {
      id: 'HUM-002',
      name: 'Humidity',
      unit: '%RH',
      icon: 'droplets',
      base: 62,
      range: [20, 95],
      normalRange: [40, 80],
      noise: 0.8,
      drift: 0.1,
      color: '#4ecdc4',
    },
    {
      id: 'PRES-003',
      name: 'Pressure',
      unit: 'hPa',
      icon: 'gauge',
      base: 1013.25,
      range: [980, 1050],
      normalRange: [990, 1030],
      noise: 0.5,
      drift: 0.02,
      color: '#7b2fff',
    },
    {
      id: 'PH-004',
      name: 'pH Level',
      unit: 'pH',
      icon: 'flask-conical',
      base: 7.2,
      range: [4, 10],
      normalRange: [6.5, 8.5],
      noise: 0.05,
      drift: 0.01,
      color: '#00d4ff',
    },
    {
      id: 'CO2-005',
      name: 'CO₂ Level',
      unit: 'ppm',
      icon: 'wind',
      base: 420,
      range: [300, 2000],
      normalRange: [350, 1000],
      noise: 5,
      drift: 1,
      color: '#00ff88',
    },
    {
      id: 'VIB-006',
      name: 'Vibration',
      unit: 'mm/s',
      icon: 'activity',
      base: 1.2,
      range: [0, 15],
      normalRange: [0, 5],
      noise: 0.2,
      drift: 0.05,
      color: '#ffb800',
    },
  ];

  // ─── State ────────────────────────────────────────────────
  const state = {
    sensors: {},
    history: {},
    anomalyChance: 0.05,
    listeners: [],
    intervalId: null,
    updateInterval: 2000,
    tickCount: 0,
  };

  // Initialize sensor state
  SENSORS.forEach(sensor => {
    state.sensors[sensor.id] = {
      ...sensor,
      value: sensor.base,
      prevValue: sensor.base,
      status: 'normal',
      lastUpdated: new Date().toISOString(),
      packetCount: 0,
    };
    state.history[sensor.id] = [];
  });

  // ─── Value Generator ──────────────────────────────────────
  function gaussian(mean = 0, std = 1) {
    let u, v;
    do {
      u = Math.random() * 2 - 1;
      v = Math.random() * 2 - 1;
    } while (u * u + v * v >= 1);
    return mean + std * u * Math.sqrt(-2 * Math.log(u * u + v * v) / (u * u + v * v));
  }

  function clamp(val, min, max) {
    return Math.min(Math.max(val, min), max);
  }

  function generateValue(sensor, isAnomaly = false) {
    const current = state.sensors[sensor.id].value;
    
    if (isAnomaly) {
      // Spike to boundary region
      const spike = Math.random() > 0.5
        ? sensor.normalRange[1] + (sensor.range[1] - sensor.normalRange[1]) * Math.random()
        : sensor.normalRange[0] - (sensor.normalRange[0] - sensor.range[0]) * Math.random();
      return clamp(spike, sensor.range[0], sensor.range[1]);
    }

    // Gaussian noise + slow drift back to base
    const noise = gaussian(0, sensor.noise);
    const drift = (sensor.base - current) * sensor.drift;
    const newVal = current + noise + drift;
    return clamp(newVal, sensor.range[0], sensor.range[1]);
  }

  function getStatus(sensor, value) {
    if (value < sensor.normalRange[0] || value > sensor.normalRange[1]) {
      const exceedBy = Math.max(
        sensor.normalRange[0] - value,
        value - sensor.normalRange[1]
      );
      const rangeSize = sensor.range[1] - sensor.range[0];
      return exceedBy / rangeSize > 0.2 ? 'critical' : 'warning';
    }
    return 'normal';
  }

  // ─── Main Tick ────────────────────────────────────────────
  function tick() {
    state.tickCount++;
    const timestamp = new Date().toISOString();
    const readings = {};

    SENSORS.forEach(sensor => {
      const isAnomaly = Math.random() < state.anomalyChance;
      const value = generateValue(sensor, isAnomaly);
      const prevValue = state.sensors[sensor.id].value;
      const status = getStatus(sensor, value);

      // Update state
      state.sensors[sensor.id].prevValue = prevValue;
      state.sensors[sensor.id].value = value;
      state.sensors[sensor.id].status = status;
      state.sensors[sensor.id].lastUpdated = timestamp;
      state.sensors[sensor.id].packetCount++;

      // Store in history (keep last 60 points)
      const histPoint = { timestamp, value, status };
      state.history[sensor.id].push(histPoint);
      if (state.history[sensor.id].length > 60) {
        state.history[sensor.id].shift();
      }

      readings[sensor.id] = {
        sensorId: sensor.id,
        name: sensor.name,
        value: parseFloat(value.toFixed(3)),
        unit: sensor.unit,
        status,
        timestamp,
        isAnomaly,
        packetId: `PKT-${state.sensors[sensor.id].packetCount.toString().padStart(6, '0')}`,
        location: 'Industrial Zone A',
        nodeId: `NODE-${sensor.id.slice(-3)}`,
      };
    });

    // Notify listeners
    state.listeners.forEach(fn => {
      try { fn(readings, state.tickCount); } catch(e) { console.error(e); }
    });

    return readings;
  }

  // ─── Public API ───────────────────────────────────────────
  function start() {
    if (state.intervalId) return;
    tick(); // immediate first tick
    state.intervalId = setInterval(tick, state.updateInterval);
  }

  function stop() {
    if (state.intervalId) {
      clearInterval(state.intervalId);
      state.intervalId = null;
    }
  }

  function onUpdate(callback) {
    state.listeners.push(callback);
    return () => {
      state.listeners = state.listeners.filter(fn => fn !== callback);
    };
  }

  function getSensors() {
    return SENSORS;
  }

  function getSensorState(id) {
    return state.sensors[id];
  }

  function getAllSensorStates() {
    return state.sensors;
  }

  function getHistory(id, points = 30) {
    const hist = state.history[id] || [];
    return hist.slice(-points);
  }

  function getAllHistory() {
    return state.history;
  }

  function setAnomalyChance(chance) {
    state.anomalyChance = Math.min(1, Math.max(0, chance));
  }

  function setUpdateInterval(ms) {
    state.updateInterval = Math.max(500, ms);
    if (state.intervalId) {
      stop();
      start();
    }
  }

  function getStats() {
    let anomalies = 0, warnings = 0, normals = 0;
    Object.values(state.sensors).forEach(s => {
      if (s.status === 'critical') anomalies++;
      else if (s.status === 'warning') warnings++;
      else normals++;
    });
    return {
      total: SENSORS.length,
      normal: normals,
      warning: warnings,
      critical: anomalies,
      tickCount: state.tickCount,
    };
  }

  return {
    start,
    stop,
    onUpdate,
    getSensors,
    getSensorState,
    getAllSensorStates,
    getHistory,
    getAllHistory,
    setAnomalyChance,
    setUpdateInterval,
    getStats,
    SENSORS,
  };
})();

window.FortressSensors = FortressSensors;

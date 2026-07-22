// @ts-nocheck
/**
 * FORTRESS IoT — Auth & Key Management
 * RSA key pair generation, storage, session management
 */

const FortressAuth = (() => {
  'use strict';

  const SESSION_KEY = 'fortress_session';
  // Base credentials (can be overridden by localStorage)
  const BASE_USERS = {
    'admin':    { password: 'Fortress@2024',  role: 'Administrator', name: 'Admin Utama' },
    'operator': { password: 'Operator#123',   role: 'Operator',      name: 'Budi Santoso' },
    'viewer':   { password: 'View@Only99',    role: 'Viewer',        name: 'Sari Dewi' },
  };

  // Load custom passwords from localStorage
  function getUsers() {
    const stored = {};
    try {
      const raw = localStorage.getItem('fortress_custom_passwords');
      if (raw) Object.assign(stored, JSON.parse(raw));
    } catch(e) {}
    const merged = {};
    for (const u in BASE_USERS) {
      merged[u] = { ...BASE_USERS[u] };
      if (stored[u]) merged[u].password = stored[u];
    }
    return merged;
  }

  let currentSession = null;
  let keyPair = null;

  // ─── Session Management ───────────────────────────────────
  function getSession() {
    if (currentSession) return currentSession;
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (raw) {
        currentSession = JSON.parse(raw);
        return currentSession;
      }
    } catch(e) {}
    return null;
  }

  function setSession(session) {
    currentSession = session;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  function clearSession() {
    currentSession = null;
    keyPair = null;
    sessionStorage.removeItem(SESSION_KEY);
  }

  function isAuthenticated() {
    return !!getSession();
  }

  function requireAuth() {
    if (!isAuthenticated()) {
      window.location.href = 'index.html';
      return false;
    }
    return true;
  }

  // ─── Login ────────────────────────────────────────────────
  async function login(username, password, onProgress) {
    const user = getUsers()[username.toLowerCase()];
    if (!user || user.password !== password) {
      throw new Error('Invalid credentials');
    }

    // Generate RSA key pair (progress callback for UI animation)
    onProgress && onProgress(10, 'Initializing secure session...');
    await delay(200);

    onProgress && onProgress(25, 'Generating RSA-2048 key pair...');
    const kp = await FortressCrypto.generateRSAKeyPair();
    onProgress && onProgress(60, 'Exporting public key...');
    await delay(100);

    const publicKeyJWK = await FortressCrypto.exportPublicKeyJWK(kp.publicKey);
    onProgress && onProgress(80, 'Saving session keys...');

    // Store key pair in memory (not persisted — private key stays in memory)
    keyPair = kp;

    // Save session (no private key in storage!)
    const session = {
      username,
      name: user.name,
      role: user.role,
      loginTime: new Date().toISOString(),
      sessionId: FortressCrypto.randomHex(16),
      publicKeyJWK,
    };

    // Save config to DB
    await FortressDB.init();
    await FortressDB.saveConfig({
      rsa_key_size: 2048,
      aes_key_size: 256,
      session_id: session.sessionId,
      username: session.username,
      login_time: session.loginTime,
    });

    await FortressDB.addSecurityLog({
      eventType: 'LOGIN',
      details: `User ${username} logged in. RSA-2048 key pair generated. Session: ${session.sessionId.substring(0, 8)}...`,
      severity: 'INFO',
    });

    setSession(session);
    onProgress && onProgress(100, 'Session established!');
    await delay(300);

    return session;
  }

  function logout() {
    const session = getSession();
    if (session) {
      FortressDB.addSecurityLog({
        eventType: 'LOGOUT',
        details: `User ${session.username} logged out.`,
        severity: 'INFO',
      });
    }
    clearSession();
    window.location.href = 'index.html';
  }

  // ─── Key Management ───────────────────────────────────────
  function getKeyPair() {
    return keyPair;
  }

  function getPublicKey() {
    return keyPair ? keyPair.publicKey : null;
  }

  function getPrivateKey() {
    return keyPair ? keyPair.privateKey : null;
  }

  // Re-generate keys (key rotation)
  async function rotateKeys() {
    keyPair = await FortressCrypto.generateRSAKeyPair();
    const publicKeyJWK = await FortressCrypto.exportPublicKeyJWK(keyPair.publicKey);

    const session = getSession();
    if (session) {
      session.publicKeyJWK = publicKeyJWK;
      session.lastKeyRotation = new Date().toISOString();
      setSession(session);
    }

    await FortressDB.addSecurityLog({
      eventType: 'KEY_ROTATION',
      details: 'RSA-2048 key pair rotated successfully.',
      severity: 'INFO',
    });

    return keyPair;
  }

  // ─── Password Reset ───────────────────────────────────────
  function getUserPassword(username) {
    const users = getUsers();
    const user = users[username.toLowerCase()];
    return user ? user.password : null;
  }

  function resetPassword(username, newPassword) {
    username = username.toLowerCase();
    if (!BASE_USERS[username]) return false;
    try {
      const raw = localStorage.getItem('fortress_custom_passwords');
      const stored = raw ? JSON.parse(raw) : {};
      stored[username] = newPassword;
      localStorage.setItem('fortress_custom_passwords', JSON.stringify(stored));
      return true;
    } catch(e) { return false; }
  }

  // ─── Utility ──────────────────────────────────────────────
  function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function getUserInfo() {
    const session = getSession();
    if (!session) return null;
    return {
      username: session.username,
      name: session.name,
      role: session.role,
      loginTime: session.loginTime,
      sessionId: session.sessionId,
    };
  }

  function getInitials(name) {
    return name ? name.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase() : 'US';
  }

  return {
    login,
    logout,
    isAuthenticated,
    requireAuth,
    getSession,
    getUserInfo,
    getKeyPair,
    getPublicKey,
    getPrivateKey,
    rotateKeys,
    getInitials,
    getUserPassword,
    resetPassword,
  };
})();

window.FortressAuth = FortressAuth;

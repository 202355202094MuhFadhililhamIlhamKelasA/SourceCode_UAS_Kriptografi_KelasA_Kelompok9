// @ts-nocheck
/**
 * FORTRESS IoT — Hybrid Encryption Engine
 * AES-256-GCM + RSA-OAEP-2048 via Web Crypto API
 */

const FortressCrypto = (() => {
  'use strict';

  // ─── RSA Key Pair Generation ─────────────────────────────
  async function generateRSAKeyPair() {
    const keyPair = await window.crypto.subtle.generateKey(
      {
        name: 'RSA-OAEP',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true, // extractable
      ['encrypt', 'decrypt']
    );
    return keyPair; // { publicKey, privateKey }
  }

  // ─── AES-256 Session Key Generation ──────────────────────
  async function generateAESKey() {
    return await window.crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    );
  }

  // ─── Encrypt Payload with AES-GCM ────────────────────────
  async function encryptPayload(data, aesKey) {
    const encoder = new TextEncoder();
    const iv = window.crypto.getRandomValues(new Uint8Array(12)); // 96-bit IV
    const encoded = typeof data === 'string' ? encoder.encode(data) : data;
    
    const ciphertext = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      encoded
    );

    return { ciphertext: new Uint8Array(ciphertext), iv };
  }

  // ─── Decrypt Payload with AES-GCM ────────────────────────
  async function decryptPayload(ciphertext, iv, aesKey) {
    const plaintext = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      ciphertext
    );
    const decoder = new TextDecoder();
    return decoder.decode(plaintext);
  }

  // ─── Encrypt AES Key with RSA Public Key ─────────────────
  async function encryptAESKey(aesKey, rsaPublicKey) {
    const rawAesKey = await window.crypto.subtle.exportKey('raw', aesKey);
    const encryptedKey = await window.crypto.subtle.encrypt(
      { name: 'RSA-OAEP' },
      rsaPublicKey,
      rawAesKey
    );
    return new Uint8Array(encryptedKey);
  }

  // ─── Decrypt AES Key with RSA Private Key ────────────────
  async function decryptAESKey(encryptedKey, rsaPrivateKey) {
    const rawAesKey = await window.crypto.subtle.decrypt(
      { name: 'RSA-OAEP' },
      rsaPrivateKey,
      encryptedKey
    );
    return await window.crypto.subtle.importKey(
      'raw',
      rawAesKey,
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    );
  }

  // ─── Full Hybrid Encrypt (sensor payload) ────────────────
  async function hybridEncrypt(plaintext, rsaPublicKey) {
    const aesKey = await generateAESKey();
    const { ciphertext, iv } = await encryptPayload(JSON.stringify(plaintext), aesKey);
    const encryptedKey = await encryptAESKey(aesKey, rsaPublicKey);
    const hash = await sha256Hex(ciphertext);

    return {
      encryptedPayload: ciphertext,
      encryptedKey,
      iv,
      sha256Hash: hash,
      algorithm: 'AES-256-GCM + RSA-OAEP-2048',
      keySize: 256,
      timestamp: new Date().toISOString(),
    };
  }

  // ─── Full Hybrid Decrypt ──────────────────────────────────
  async function hybridDecrypt(encryptedPayload, encryptedKey, iv, rsaPrivateKey) {
    const aesKey = await decryptAESKey(encryptedKey, rsaPrivateKey);
    const plaintext = await decryptPayload(encryptedPayload, iv, aesKey);
    return JSON.parse(plaintext);
  }

  // ─── SHA-256 Hash ─────────────────────────────────────────
  async function sha256(data) {
    return await window.crypto.subtle.digest('SHA-256', data);
  }

  async function sha256Hex(data) {
    const hash = await sha256(data);
    return bufferToHex(hash);
  }

  // ─── Export Key to JWK ───────────────────────────────────
  async function exportPublicKeyJWK(key) {
    return await window.crypto.subtle.exportKey('jwk', key);
  }

  async function exportPrivateKeyJWK(key) {
    return await window.crypto.subtle.exportKey('jwk', key);
  }

  // ─── Utility: Buffer ↔ Hex ───────────────────────────────
  function bufferToHex(buffer) {
    return Array.from(new Uint8Array(buffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }

  function hexToBuffer(hex) {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < hex.length; i += 2) {
      bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
    }
    return bytes;
  }

  // ─── Utility: Buffer ↔ Base64 ────────────────────────────
  function bufferToBase64(buffer) {
    return btoa(String.fromCharCode(...new Uint8Array(buffer)));
  }

  function base64ToBuffer(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  // ─── Truncate hex for display ─────────────────────────────
  function truncateHex(hex, len = 16) {
    if (!hex || hex.length <= len * 2) return hex;
    return hex.substring(0, len) + '...' + hex.substring(hex.length - 8);
  }

  // ─── Generate random hex string ──────────────────────────
  function randomHex(bytes = 16) {
    return bufferToHex(window.crypto.getRandomValues(new Uint8Array(bytes)));
  }

  // ─── Verify integrity ────────────────────────────────────
  async function verifyIntegrity(data, expectedHash) {
    const actualHash = await sha256Hex(data);
    return actualHash === expectedHash;
  }

  return {
    generateRSAKeyPair,
    generateAESKey,
    encryptPayload,
    decryptPayload,
    encryptAESKey,
    decryptAESKey,
    hybridEncrypt,
    hybridDecrypt,
    sha256,
    sha256Hex,
    exportPublicKeyJWK,
    exportPrivateKeyJWK,
    bufferToHex,
    hexToBuffer,
    bufferToBase64,
    base64ToBuffer,
    truncateHex,
    randomHex,
    verifyIntegrity,
  };
})();

// Global export
window.FortressCrypto = FortressCrypto;

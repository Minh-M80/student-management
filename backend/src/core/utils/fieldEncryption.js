const crypto = require('node:crypto');
const config = require('../config');

const ENVELOPE_PREFIX = 'enc:v1';
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;

function getKey() {
  const encodedKey = config.dataEncryptionKey;
  const key = Buffer.from(encodedKey, 'base64');
  if (!encodedKey || key.length !== 32 || key.toString('base64') !== encodedKey) {
    throw new Error('DATA_ENCRYPTION_KEY must be a canonical base64 encoding of exactly 32 bytes.');
  }
  return key;
}

function isEncryptedValue(value) {
  return typeof value === 'string' && value.startsWith(`${ENVELOPE_PREFIX}:`);
}

function encryptValue(value, context = '') {
  if (value === null || value === undefined) return null;

  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  if (context) cipher.setAAD(Buffer.from(context, 'utf8'));
  const ciphertext = Buffer.concat([
    cipher.update(String(value), 'utf8'),
    cipher.final(),
  ]);

  return [
    ENVELOPE_PREFIX,
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    ciphertext.toString('base64url'),
  ].join(':');
}

function decryptValue(value, context = '') {
  if (value === null || value === undefined) return null;
  if (!isEncryptedValue(value)) return value; // Support rows written before the encryption migration.

  const [marker, version, encodedIv, encodedTag, encodedCiphertext, ...extra] = value.split(':');
  if (marker !== 'enc' || version !== 'v1' || extra.length || !encodedIv || !encodedTag) {
    throw new Error('Encrypted value has an invalid envelope.');
  }

  const iv = Buffer.from(encodedIv, 'base64url');
  const authTag = Buffer.from(encodedTag, 'base64url');
  const ciphertext = Buffer.from(encodedCiphertext || '', 'base64url');
  if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
    throw new Error('Encrypted value has invalid authentication parameters.');
  }

  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
    if (context) decipher.setAAD(Buffer.from(context, 'utf8'));
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch (_error) {
    throw new Error('Encrypted value could not be authenticated.');
  }
}

module.exports = { encryptValue, decryptValue, isEncryptedValue };

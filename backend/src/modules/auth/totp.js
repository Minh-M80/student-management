const crypto = require('node:crypto');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;
const CODE_DIGITS = 6;

function encodeBase32(buffer) {
  let accumulator = 0;
  let bits = 0;
  let output = '';

  for (const byte of buffer) {
    accumulator = (accumulator << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      output += BASE32_ALPHABET[(accumulator >> bits) & 31];
    }
    accumulator &= (1 << bits) - 1;
  }

  if (bits > 0) output += BASE32_ALPHABET[(accumulator << (5 - bits)) & 31];
  return output;
}

function decodeBase32(value) {
  const normalized = String(value).replace(/[=\s-]/g, '').toUpperCase();
  if (!normalized || /[^A-Z2-7]/.test(normalized)) throw new Error('Invalid TOTP secret.');

  let accumulator = 0;
  let bits = 0;
  const output = [];
  for (const character of normalized) {
    accumulator = (accumulator << 5) | BASE32_ALPHABET.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      output.push((accumulator >> bits) & 0xff);
    }
    accumulator &= (1 << bits) - 1;
  }
  return Buffer.from(output);
}

function generateSecret() {
  return encodeBase32(crypto.randomBytes(20));
}

function generateTotpCode(secret, now = Date.now()) {
  const counter = BigInt(Math.floor(now / (STEP_SECONDS * 1000)));
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(counter);
  const digest = crypto.createHmac('sha1', decodeBase32(secret)).update(counterBuffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % (10 ** CODE_DIGITS)).padStart(CODE_DIGITS, '0');
}

function verifyTotpCode(secret, candidate, now = Date.now(), allowedDrift = 1) {
  if (typeof candidate !== 'string' || !/^\d{6}$/.test(candidate)) return false;
  const candidateBuffer = Buffer.from(candidate, 'ascii');
  const currentStep = Math.floor(now / (STEP_SECONDS * 1000));

  for (let drift = -allowedDrift; drift <= allowedDrift; drift += 1) {
    const expectedBuffer = Buffer.from(
      generateTotpCode(secret, (currentStep + drift) * STEP_SECONDS * 1000),
      'ascii',
    );
    if (crypto.timingSafeEqual(candidateBuffer, expectedBuffer)) return true;
  }
  return false;
}

function provisioningUri(secret, username, issuer = 'Student Management') {
  const label = encodeURIComponent(`${issuer}:${username}`);
  const query = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(CODE_DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

module.exports = {
  generateSecret,
  generateTotpCode,
  verifyTotpCode,
  provisioningUri,
};

const { decryptValue, encryptValue } = require('../../src/core/utils/fieldEncryption');
const { generateTotpCode, verifyTotpCode } = require('../../src/modules/auth/totp');

describe('Crypto & 2FA security (CR01-CR04)', () => {
  test('CR01: AES-256-GCM encrypts and decrypts the original plaintext', () => {
    const encrypted = encryptValue('private phone number', 'tests.crypto');

    expect(encrypted).not.toContain('private phone number');
    expect(decryptValue(encrypted, 'tests.crypto')).toBe('private phone number');
  });

  test('CR02: encrypting the same value twice uses independent random IVs', () => {
    const first = encryptValue('same plaintext', 'tests.crypto');
    const second = encryptValue('same plaintext', 'tests.crypto');

    expect(first).not.toBe(second);
    expect(decryptValue(first, 'tests.crypto')).toBe('same plaintext');
    expect(decryptValue(second, 'tests.crypto')).toBe('same plaintext');
  });

  test('CR03: changing ciphertext bytes fails GCM authentication', () => {
    const encrypted = encryptValue('tamper check value', 'tests.crypto');
    const parts = encrypted.split(':');
    const ciphertext = Buffer.from(parts[4], 'base64url');
    ciphertext[0] ^= 0x01;
    parts[4] = ciphertext.toString('base64url');

    expect(() => decryptValue(parts.join(':'), 'tests.crypto'))
      .toThrow('Encrypted value could not be authenticated.');
  });

  test('CR04: TOTP accepts a current code and rejects incorrect or expired codes', () => {
    const secret = 'JBSWY3DPEHPK3PXP';
    const now = Date.UTC(2027, 0, 2, 8, 30, 0);
    const code = generateTotpCode(secret, now);
    const incorrectCode = code === '000000' ? '000001' : '000000';

    expect(verifyTotpCode(secret, code, now)).toBe(true);
    expect(verifyTotpCode(secret, incorrectCode, now)).toBe(false);
    expect(verifyTotpCode(secret, code, now + 5 * 60 * 1000)).toBe(false);
  });

  test.todo('CR05: RSA signatures are optional and were not selected for this step.');
});

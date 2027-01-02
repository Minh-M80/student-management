const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { QueryTypes } = require('sequelize');
const config = require('../../src/core/config');
const { generateTotpCode } = require('../../src/modules/auth/totp');
const { setupTestApp, teardownTestApp } = require('../helpers/app');

const PASSWORD = 'TwoFactorPass123';

function tokenFor(user) {
  return jwt.sign(
    { roleId: user.roleId, sid: `two-factor-${user.id}` },
    config.jwt.accessSecret,
    { subject: String(user.id), expiresIn: '5m' },
  );
}

describe('Two-factor authentication and encrypted phone storage', () => {
  let app;
  let sequelize;
  let models;
  let user;
  let token;

  beforeAll(async () => {
    const context = await setupTestApp();
    app = context.app;
    sequelize = context.sequelize;
    models = context.models;
    const role = await models.Role.findOne({ where: { code: 'user' } });
    const suffix = `${process.pid}_${Date.now()}`;
    user = await models.User.create({
      username: `two_factor_${suffix}`,
      email: `two_factor_${suffix}@example.test`,
      passwordHash: await bcrypt.hash(PASSWORD, 10),
      fullName: 'Two Factor Test',
      phone: '0900111222',
      roleId: role.id,
      status: 'active',
    });
    token = tokenFor(user);
  });

  afterAll(async () => {
    if (user) {
      await models.AuditLog.destroy({ where: { userId: user.id } });
      await models.RefreshToken.destroy({ where: { userId: user.id } });
      await models.User.destroy({ where: { id: user.id } });
    }
    await teardownTestApp();
  });

  test('keeps 2FA opt-in, encrypts phone, and requires a valid TOTP to log in', async () => {
    expect(user.twoFactorEnabled).toBe(false);

    const profile = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(profile.status).toBe(200);
    expect(profile.body.data.phone).toBe('0900111222');
    expect(profile.body.data.twoFactorEnabled).toBe(false);
    expect(profile.body.data.twoFactorSecretEncrypted).toBeUndefined();

    const [storedPhone] = await sequelize.query(
      'SELECT phone FROM users WHERE id = :id',
      { replacements: { id: user.id }, type: QueryTypes.SELECT },
    );
    expect(storedPhone.phone).toMatch(/^enc:v1:/);
    expect(storedPhone.phone).not.toContain('0900111222');

    const setup = await request(app)
      .post('/api/auth/2fa/setup')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: PASSWORD });
    expect(setup.status).toBe(200);
    expect(setup.body.data.secret).toEqual(expect.any(String));
    expect(setup.body.data.provisioningUri).toContain('otpauth://totp/');

    const [storedSecret] = await sequelize.query(
      'SELECT two_factor_secret_encrypted FROM users WHERE id = :id',
      { replacements: { id: user.id }, type: QueryTypes.SELECT },
    );
    expect(storedSecret.two_factor_secret_encrypted).toMatch(/^enc:v1:/);
    expect(storedSecret.two_factor_secret_encrypted).not.toContain(setup.body.data.secret);

    const currentCode = generateTotpCode(setup.body.data.secret);
    const wrongCode = currentCode === '000000' ? '000001' : '000000';
    const rejectedEnable = await request(app)
      .post('/api/auth/2fa/enable')
      .set('Authorization', `Bearer ${token}`)
      .send({ totpCode: wrongCode });
    expect(rejectedEnable.status).toBe(400);

    const enable = await request(app)
      .post('/api/auth/2fa/enable')
      .set('Authorization', `Bearer ${token}`)
      .send({ totpCode: currentCode });
    expect(enable.status).toBe(200);
    expect(enable.body.data.twoFactorEnabled).toBe(true);

    const missingCode = await request(app).post('/api/auth/login').send({
      username: user.username,
      password: PASSWORD,
    });
    expect(missingCode.status).toBe(401);

    const validLogin = await request(app).post('/api/auth/login').send({
      username: user.username,
      password: PASSWORD,
      totpCode: currentCode,
    });
    expect(validLogin.status).toBe(200);
    expect(validLogin.body.data.user.twoFactorEnabled).toBe(true);

    const updatedPhone = '0900999888';
    const updateProfile = await request(app)
      .put('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ phone: updatedPhone });
    expect(updateProfile.status).toBe(200);
    expect(updateProfile.body.data.phone).toBe(updatedPhone);

    const [updatedStoredPhone] = await sequelize.query(
      'SELECT phone FROM users WHERE id = :id',
      { replacements: { id: user.id }, type: QueryTypes.SELECT },
    );
    expect(updatedStoredPhone.phone).toMatch(/^enc:v1:/);
    expect(updatedStoredPhone.phone).not.toContain(updatedPhone);

    const profileAudit = await models.AuditLog.findOne({
      where: { userId: user.id, action: 'update_profile' },
      order: [['id', 'DESC']],
    });
    expect(profileAudit.detail.after.phone).toBe('[REDACTED]');

    const disable = await request(app)
      .post('/api/auth/2fa/disable')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: PASSWORD, totpCode: currentCode });
    expect(disable.status).toBe(200);
    expect(disable.body.data.twoFactorEnabled).toBe(false);

    const loginAfterDisable = await request(app).post('/api/auth/login').send({
      username: user.username,
      password: PASSWORD,
    });
    expect(loginAfterDisable.status).toBe(200);
  });
});

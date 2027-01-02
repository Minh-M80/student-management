const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const config = require('../../src/core/config');
const { setupTestApp, teardownTestApp } = require('../helpers/app');

function toBase64Url(obj) {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

describe('Auth security (AU01-AU05, AU07-AU08)', () => {
  let app;
  let models;
  let admin;
  let tempUser;
  const tempPassword = 'TempPassword123';
  let tempPasswordHash;

  beforeAll(async () => {
    const ctx = await setupTestApp();
    app = ctx.app;
    models = ctx.models;

    admin = await models.User.findOne({ where: { username: 'admin' } });
    const userRole = await models.Role.findOne({ where: { code: 'user' } });
    if (!admin || !userRole) {
      throw new Error('Sample admin user and user role are required.');
    }

    const suffix = `${process.pid}_${Date.now()}`;
    tempPasswordHash = await bcrypt.hash(tempPassword, 10);
    tempUser = await models.User.create({
      username: `sec_auth_${suffix}`,
      email: `sec_auth_${suffix}@example.test`,
      passwordHash: tempPasswordHash,
      fullName: 'Security Auth Test',
      roleId: userRole.id,
      status: 'active',
    });
  });

  afterAll(async () => {
    if (tempUser) {
      await models.AuditLog.destroy({ where: { userId: tempUser.id } });
      await models.RefreshToken.destroy({ where: { userId: tempUser.id } });
      await models.User.destroy({ where: { id: tempUser.id } });
    }
    await teardownTestApp();
  });

  test('AU01: admin / 123456 returns 200 with tokens and without passwordHash', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: '123456' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toEqual(expect.any(String));
    expect(res.body.data.refreshToken).toEqual(expect.any(String));
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.user.password_hash).toBeUndefined();
  });

  test('AU02 & AU03: wrong password and non-existent user return identical 401 message', async () => {
    const wrongPassRes = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'wrong-password-123' });

    const unknownUserRes = await request(app)
      .post('/api/auth/login')
      .send({ username: 'nonexistent_user_xyz_999', password: 'wrong-password-123' });

    expect(wrongPassRes.status).toBe(401);
    expect(unknownUserRes.status).toBe(401);
    expect(wrongPassRes.body.code).toBe('UNAUTHORIZED');
    expect(unknownUserRes.body.code).toBe('UNAUTHORIZED');
    expect(unknownUserRes.body.message).toBe(wrongPassRes.body.message);
  });

  test.each([
    ['AU04 SQLi username', { username: "' OR '1'='1", password: "' OR '1'='1" }, [400, 401]],
    ['AU05 body rỗng', {}, [400]],
  ])('%s', async (_label, payload, expectedStatuses) => {
    const res = await request(app).post('/api/auth/login').send(payload);

    expect(expectedStatuses).toContain(res.status);
    expect(res.body.success).toBe(false);
    expect(res.body.data?.accessToken).toBeUndefined();
    expect(res.body.data?.refreshToken).toBeUndefined();
  });

  test('AU07: missing, malformed, expired, alg=none, and non-HS256 tokens return 401', async () => {
    const expiredToken = jwt.sign(
      { roleId: admin.roleId, sid: 'expired-sid' },
      config.jwt.accessSecret,
      { subject: String(admin.id), expiresIn: -10 },
    );

    const algNoneToken = `${toBase64Url({ alg: 'none', typ: 'JWT' })}.${toBase64Url({
      sub: String(admin.id),
      roleId: admin.roleId,
      sid: 'none-sid',
      exp: Math.floor(Date.now() / 1000) + 300,
    })}.`;
    const wrongAlgorithmToken = jwt.sign(
      { roleId: admin.roleId, sid: 'wrong-alg-sid' },
      config.jwt.accessSecret,
      { subject: String(admin.id), expiresIn: '5m', algorithm: 'HS384' },
    );

    const cases = [
      ['missing header', null],
      ['malformed token', 'Bearer not.a.valid.jwt'],
      ['expired token', `Bearer ${expiredToken}`],
      ['alg=none token', `Bearer ${algNoneToken}`],
      ['HS384 token', `Bearer ${wrongAlgorithmToken}`],
    ];

    for (const [, headerValue] of cases) {
      const req = request(app).get('/api/auth/me');
      if (headerValue) req.set('Authorization', headerValue);
      const res = await req;
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
    }
  });

  describe('AU08: password complexity on change-password', () => {
    beforeEach(async () => {
      await models.User.update({ passwordHash: tempPasswordHash }, { where: { id: tempUser.id } });
      await tempUser.reload();
    });

    test.each([
      ['AU08 ngắn hơn 8 ký tự', 'abc123'],
      ['AU08 chỉ có số (>= 8 ký tự)', '12345678'],
      ['AU08 chỉ có chữ (>= 8 ký tự)', 'abcdefgh'],
    ])('%s -> 400', async (_label, weakNewPassword) => {
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ username: tempUser.username, password: tempPassword });
      expect(loginRes.status).toBe(200);

      const res = await request(app)
        .put('/api/auth/change-password')
        .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`)
        .send({
          currentPassword: tempPassword,
          newPassword: weakNewPassword,
        });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });
  });
});

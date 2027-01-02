const bcrypt = require('bcryptjs');
const request = require('supertest');
const app = require('../../../app');
const { connect, sequelize } = require('../../../core/db');
const { hashToken } = require('../service');
const { loginRateLimit, resetLoginRateLimit } = require('../loginRateLimit');

const testPassword = 'TestPassword123';
let testUser;
let models;

beforeAll(async () => {
  await connect();
  await app.initialize();
  models = sequelize.models;

  const role = await models.Role.findOne({ where: { code: 'user' } });
  if (!role) throw new Error('The sample user role is missing from the database.');

  const unique = process.pid + '_' + Date.now();
  testUser = await models.User.create({
    username: 'auth_test_' + unique,
    email: 'auth_test_' + unique + '@example.test',
    passwordHash: await bcrypt.hash(testPassword, 10),
    fullName: 'Auth API Test',
    roleId: role.id,
    status: 'active',
  });
}, 30000);

afterAll(async () => {
  if (testUser) {
    await models.AuditLog.destroy({ where: { userId: testUser.id } });
    await models.User.destroy({ where: { id: testUser.id } });
  }
  await sequelize.close();
});

async function login(password = testPassword) {
  return request(app).post('/api/auth/login').send({
    username: testUser.username,
    password,
  });
}

describe('Auth API', () => {
  test('login returns access and refresh tokens without exposing the password hash', async () => {
    const response = await login();

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.accessToken).toEqual(expect.any(String));
    expect(response.body.data.refreshToken).toEqual(expect.any(String));
    expect(response.body.data.user.username).toBe(testUser.username);
    expect(response.body.data.user.passwordHash).toBeUndefined();

    const storedToken = await models.RefreshToken.findOne({
      where: { userId: testUser.id },
    });
    expect(storedToken.tokenHash).toBe(hashToken(response.body.data.refreshToken));
    expect(storedToken.tokenHash).not.toBe(response.body.data.refreshToken);
  });

  test('wrong password returns UNAUTHORIZED', async () => {
    const response = await login('WrongPassword123');

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({
      success: false,
      code: 'UNAUTHORIZED',
    });
  });

  test('a locked account returns FORBIDDEN', async () => {
    await testUser.update({ status: 'locked' });
    try {
      const response = await login();
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('FORBIDDEN');
    } finally {
      await testUser.update({ status: 'active' });
    }
  });

  test('GET /me returns the current user role and scoped permissions', async () => {
    const loginResponse = await login();
    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer ' + loginResponse.body.data.accessToken);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: testUser.id,
      username: testUser.username,
      role: { code: 'user' },
    });
    expect(response.body.data.permissions).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'product.read', scope: 'all' })]),
    );
  });

  test('PUT /me updates the current user profile and writes an audit log', async () => {
    const loginResponse = await login();
    const response = await request(app)
      .put('/api/auth/me')
      .set('Authorization', 'Bearer ' + loginResponse.body.data.accessToken)
      .send({ fullName: 'Updated Auth Test', phone: '0900123456' });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: testUser.id,
      fullName: 'Updated Auth Test',
      phone: '0900123456',
      email: testUser.email,
    });
    expect(await models.AuditLog.count({
      where: { userId: testUser.id, action: 'update_profile', resource: 'user' },
    })).toBe(1);
    await testUser.reload();
  });

  test('refresh rotates the token and replaying the old token revokes the token family', async () => {
    const loginResponse = await login();
    const oldRefreshToken = loginResponse.body.data.refreshToken;
    const response = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: oldRefreshToken });

    expect(response.status).toBe(200);
    expect(response.body.data.refreshToken).not.toBe(oldRefreshToken);
    expect(
      await models.RefreshToken.findOne({ where: { tokenHash: hashToken(oldRefreshToken) } }),
    ).toMatchObject({ revoked: true });

    const replay = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: oldRefreshToken });
    expect(replay.status).toBe(401);

    const activeTokens = await models.RefreshToken.count({
      where: { userId: testUser.id, revoked: false },
    });
    expect(activeTokens).toBe(0);
  });

  test('logout revokes the supplied refresh token', async () => {
    const loginResponse = await login();
    const refreshToken = loginResponse.body.data.refreshToken;
    const response = await request(app)
      .post('/api/auth/logout')
      .send({ refreshToken });

    expect(response.status).toBe(200);
    expect(
      await models.RefreshToken.findOne({ where: { tokenHash: hashToken(refreshToken) } }),
    ).toMatchObject({ revoked: true });
  });

  test('change-password requires the current password and keeps only the current session', async () => {
    const loginResponse = await login();
    const { accessToken, refreshToken } = loginResponse.body.data;
    const response = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', 'Bearer ' + accessToken)
      .send({ currentPassword: testPassword, newPassword: 'NewTestPassword123' });

    expect(response.status).toBe(200);
    expect(
      await models.RefreshToken.findOne({ where: { tokenHash: hashToken(refreshToken) } }),
    ).toMatchObject({ revoked: false });

    expect((await login('NewTestPassword123')).status).toBe(200);
    expect((await login(testPassword)).status).toBe(401);
  });

  test('login rate limit blocks the sixth failed request and can be reset in tests', () => {
    const req = { ip: 'rate-limit-test-' + process.pid + '-' + Date.now() };
    const next = jest.fn();
    const makeResponse = (statusCode) => {
      const callbacks = new Map();
      return {
        statusCode,
        set: jest.fn(),
        once: jest.fn((event, callback) => callbacks.set(event, callback)),
        finish: () => callbacks.get('finish')?.(),
      };
    };

    resetLoginRateLimit(req.ip);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const res = makeResponse(401);
      loginRateLimit(req, res, next);
      res.finish();
    }
    expect(next).toHaveBeenCalledTimes(5);

    const res = makeResponse(401);
    loginRateLimit(req, res, next);
    expect(next).toHaveBeenCalledTimes(6);
    expect(next.mock.calls[5][0]).toMatchObject({
      code: 'RATE_LIMITED',
      status: 429,
    });
    expect(res.set).toHaveBeenCalledWith('Retry-After', expect.any(String));
    resetLoginRateLimit(req.ip);
  });
});

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { Op } = require('sequelize');
const app = require('../../../app');
const { connect, sequelize } = require('../../../core/db');
const config = require('../../../core/config');

let models;
let admin;
let adminToken;
let userRole;
const createdUserIds = [];
const testPassword = 'UserTestPassword123';

beforeAll(async () => {
  await connect();
  await app.initialize();
  models = sequelize.models;
  admin = await models.User.findOne({ where: { username: 'admin' } });
  userRole = await models.Role.findOne({ where: { code: 'user' } });
  if (!admin || !userRole) throw new Error('Seed admin and user role are required for Users API tests.');
  adminToken = jwt.sign(
    { roleId: admin.roleId, sid: 'users-test-session' },
    config.jwt.accessSecret,
    { subject: String(admin.id), expiresIn: '5m' },
  );
}, 30000);

afterAll(async () => {
  if (createdUserIds.length) {
    await models.AuditLog.destroy({
      where: {
        [Op.or]: [
          { userId: createdUserIds },
          { resource: 'user', resourceId: createdUserIds.map(String) },
        ],
      },
    });
    await models.User.destroy({ where: { id: createdUserIds } });
  }
  await sequelize.close();
});

function adminRequest(method, path) {
  return request(app)[method](path).set('Authorization', 'Bearer ' + adminToken);
}

describe('Users API', () => {
  test('admin creates a user that can sign in; response never exposes password hash', async () => {
    const suffix = process.pid + '_' + Date.now();
    const response = await adminRequest('post', '/api/users').send({
      username: 'users_test_' + suffix,
      email: 'users_test_' + suffix + '@example.test',
      password: testPassword,
      fullName: 'Users API Test',
      roleId: userRole.id,
    });

    expect(response.status).toBe(201);
    expect(response.body.data.passwordHash).toBeUndefined();
    expect(response.body.data.password_hash).toBeUndefined();
    expect(response.body.data.role).toMatchObject({ id: userRole.id, code: 'user' });
    const user = await models.User.findByPk(response.body.data.id);
    createdUserIds.push(user.id);
    expect(await bcrypt.compare(testPassword, user.passwordHash)).toBe(true);

    const login = await request(app).post('/api/auth/login').send({
      username: user.username,
      password: testPassword,
    });
    expect(login.status).toBe(200);
  });

  test('list supports search, role and status filters with pagination metadata', async () => {
    const response = await adminRequest('get', '/api/users?page=1&pageSize=10&roleId=' + userRole.id + '&status=active&q=guest');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      meta: { page: 1, pageSize: 10 },
    });
    expect(response.body.data.every((user) => user.role.id === userRole.id && user.status === 'active')).toBe(true);
    expect(response.body.data.every((user) => user.passwordHash === undefined)).toBe(true);
  });

  test('duplicate username or email returns CONFLICT', async () => {
    const suffix = process.pid + '_' + Date.now();
    const payload = {
      username: 'users_dup_' + suffix,
      email: 'users_dup_' + suffix + '@example.test',
      password: testPassword,
      fullName: 'Duplicate Test',
      roleId: userRole.id,
    };
    const first = await adminRequest('post', '/api/users').send(payload);
    expect(first.status).toBe(201);
    createdUserIds.push(first.body.data.id);

    const duplicate = await adminRequest('post', '/api/users').send(payload);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('CONFLICT');
  });

  test('cannot assign an equal or higher-level role or lock own account', async () => {
    const forbiddenRole = await adminRequest('post', '/api/users').send({
      username: 'users_level_' + process.pid + '_' + Date.now(),
      email: 'users_level_' + process.pid + '_' + Date.now() + '@example.test',
      password: testPassword,
      fullName: 'Level Check',
      roleId: admin.roleId,
    });
    expect(forbiddenRole.status).toBe(403);
    expect(forbiddenRole.body.code).toBe('FORBIDDEN');

    const selfLock = await adminRequest('patch', '/api/users/' + admin.id + '/status').send({ status: 'locked' });
    expect(selfLock.status).toBe(403);
  });

  test('rejects invalid usernames and passwords', async () => {
    const response = await adminRequest('post', '/api/users').send({
      username: 'Bad Name',
      email: 'bad-name@example.test',
      password: 'short',
      fullName: 'Invalid User',
      roleId: userRole.id,
    });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });
});

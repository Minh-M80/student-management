const crypto = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { authenticate, requirePermission } = require('./auth');
const { sequelize, connect } = require('../db');
const permissionCache = require('../services/permissionCache');
const config = require('../config');
const { ok } = require('../utils/response');
const app = require('../../app');

let testRole;
let testUser;
let models;

beforeAll(async () => {
  await connect();
  const permissionRouter = express.Router();
  permissionRouter.get(
    '/',
    authenticate,
    requirePermission('product.read'),
    (req, res) => ok(res, { userId: req.user.id, roleId: req.user.roleId }),
  );
  app.use('/api/_perm-test', permissionRouter);
  await app.initialize();
  models = sequelize.models;
}, 30000);

afterAll(async () => {
  if (testUser) await models.User.destroy({ where: { id: testUser.id } });
  if (testRole) {
    await models.RolePermission.destroy({ where: { roleId: testRole.id } });
    permissionCache.invalidate(testRole.id);
    await models.Role.destroy({ where: { id: testRole.id } });
  }
  permissionCache.clear();
  await sequelize.close();
});

function accessToken(user) {
  return jwt.sign(
    { roleId: user.roleId, sid: crypto.randomBytes(32).toString('hex') },
    config.jwt.accessSecret,
    { subject: String(user.id), expiresIn: '5m' },
  );
}

describe('core authentication and permission middleware', () => {
  test('admin, teacher, student, and user accounts can use product.read', async () => {
    for (const username of ['admin', 'gv_an', 'sv_minh', 'guest01']) {
      const user = await models.User.findOne({ where: { username } });
      const response = await request(app)
        .get('/api/_perm-test')
        .set('Authorization', 'Bearer ' + accessToken(user));

      expect(response.status).toBe(200);
      expect(response.body.data.userId).toBe(user.id);
    }
  });

  test('missing or invalid bearer token returns UNAUTHORIZED', async () => {
    const missing = await request(app).get('/api/_perm-test');
    expect(missing.status).toBe(401);
    expect(missing.body.code).toBe('UNAUTHORIZED');

    const invalid = await request(app)
      .get('/api/_perm-test')
      .set('Authorization', 'Bearer invalid-token');
    expect(invalid.status).toBe(401);
  });

  test('permissionCache invalidation takes effect immediately', async () => {
    const permission = await models.Permission.findOne({ where: { code: 'product.read' } });
    const unique = process.pid + '_' + Date.now();
    testRole = await models.Role.create({
      code: 'perm_test_' + unique,
      name: 'Permission Cache Test',
      level: 1,
      isSystem: false,
    });
    testUser = await models.User.create({
      username: 'perm_test_' + unique,
      email: 'perm_test_' + unique + '@example.test',
      passwordHash: 'not-used-in-this-read-only-token-test',
      fullName: 'Permission Cache Test',
      roleId: testRole.id,
      status: 'active',
    });
    await models.RolePermission.create({
      roleId: testRole.id,
      permissionId: permission.id,
      scope: 'all',
    });

    const token = accessToken(testUser);
    const allowed = await request(app)
      .get('/api/_perm-test')
      .set('Authorization', 'Bearer ' + token);
    expect(allowed.status).toBe(200);

    await models.RolePermission.destroy({ where: { roleId: testRole.id } });
    permissionCache.invalidate(testRole.id);

    const denied = await request(app)
      .get('/api/_perm-test')
      .set('Authorization', 'Bearer ' + token);
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe('FORBIDDEN');
  });
});

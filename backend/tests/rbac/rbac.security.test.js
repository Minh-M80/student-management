const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const config = require('../../src/core/config');
const permissionCache = require('../../src/core/services/permissionCache');
const { setupTestApp, teardownTestApp } = require('../helpers/app');

function tokenFor(user) {
  return jwt.sign(
    { roleId: user.roleId, sid: `rbac-sec-${user.id}` },
    config.jwt.accessSecret,
    { subject: String(user.id), expiresIn: '5m' },
  );
}

describe('RBAC security (RB01-RB05)', () => {
  let app;
  let models;
  let svMinhUser;
  let svMinhStudent;
  let svDungUser;
  let svDungStudent;
  let guestUser;
  let gvAnUser;
  let adminRole;
  let tempActorRole;
  let tempTargetRole;
  let tempActorUser;

  beforeAll(async () => {
    const ctx = await setupTestApp();
    app = ctx.app;
    models = ctx.models;

    svMinhUser = await models.User.findOne({ where: { username: 'sv_minh' } });
    svDungUser = await models.User.findOne({ where: { username: 'sv_dung' } });
    guestUser = await models.User.findOne({ where: { username: 'guest01' } });
    gvAnUser = await models.User.findOne({ where: { username: 'gv_an' } });
    adminRole = await models.Role.findOne({ where: { code: 'admin' } });

    svMinhStudent = await models.Student.findOne({ where: { userId: svMinhUser.id } });
    svDungStudent = await models.Student.findOne({ where: { userId: svDungUser.id } });

    const suffix = `${process.pid}_${Date.now()}`;
    tempActorRole = await models.Role.create({
      code: `rbac_sec_actor_${suffix}`,
      name: 'RBAC Sec Actor',
      level: 20,
      isSystem: false,
    });
    tempTargetRole = await models.Role.create({
      code: `rbac_sec_target_${suffix}`,
      name: 'RBAC Sec Target',
      level: 10,
      isSystem: false,
    });
    const managePerm = await models.Permission.findOne({ where: { code: 'role.manage_permissions' } });
    await models.RolePermission.create({
      roleId: tempActorRole.id,
      permissionId: managePerm.id,
      scope: 'all',
    });

    tempActorUser = await models.User.create({
      username: `rbac_sec_user_${suffix}`,
      email: `rbac_sec_user_${suffix}@example.test`,
      passwordHash: await bcrypt.hash('TempPass123', 10),
      fullName: 'RBAC Security Actor',
      roleId: tempActorRole.id,
      status: 'active',
    });
  });

  afterAll(async () => {
    if (tempActorUser) {
      await models.AuditLog.destroy({ where: { userId: tempActorUser.id } });
      await models.User.destroy({ where: { id: tempActorUser.id } });
    }
    if (tempTargetRole) {
      await models.RolePermission.destroy({ where: { roleId: tempTargetRole.id } });
      permissionCache.invalidate(tempTargetRole.id);
      await models.Role.destroy({ where: { id: tempTargetRole.id } });
    }
    if (tempActorRole) {
      await models.RolePermission.destroy({ where: { roleId: tempActorRole.id } });
      permissionCache.invalidate(tempActorRole.id);
      await models.Role.destroy({ where: { id: tempActorRole.id } });
    }
    await teardownTestApp();
  });

  test('RB01: sv_minh can update their own student profile (200)', async () => {
    const originalAddress = svMinhStudent.address;
    try {
      const res = await request(app)
        .put(`/api/students/${svMinhStudent.id}`)
        .set('Authorization', `Bearer ${tokenFor(svMinhUser)}`)
        .send({ address: 'Địa chỉ mới RB01' });

      expect(res.status).toBe(200);
      expect(res.body.data.address).toBe('Địa chỉ mới RB01');
    } finally {
      await svMinhStudent.update({ address: originalAddress });
    }
  });

  test('RB02: sv_minh cannot update sv_dung profile (403, data unchanged)', async () => {
    const originalAddress = svDungStudent.address;
    const res = await request(app)
      .put(`/api/students/${svDungStudent.id}`)
      .set('Authorization', `Bearer ${tokenFor(svMinhUser)}`)
      .send({ address: 'Tampered Address RB02' });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');

    await svDungStudent.reload();
    expect(svDungStudent.address).toBe(originalAddress);
  });

  test('RB03: guest01 cannot create a product/news item (403)', async () => {
    const res = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${tokenFor(guestUser)}`)
      .send({ ProductName: 'Unauthorized News', ProductType: 'Thông báo' });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  test('RB04: gv_an cannot modify permissions of admin role (403)', async () => {
    const res = await request(app)
      .put(`/api/roles/${adminRole.id}/permissions`)
      .set('Authorization', `Bearer ${tokenFor(gvAnUser)}`)
      .send({ permissions: [{ code: 'product.read', scope: 'all' }] });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  test('RB05: actor cannot grant a permission they do not possess (403)', async () => {
    const res = await request(app)
      .put(`/api/roles/${tempTargetRole.id}/permissions`)
      .set('Authorization', `Bearer ${tokenFor(tempActorUser)}`)
      .send({ permissions: [{ code: 'user.delete', scope: 'all' }] });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');

    const grantedCount = await models.RolePermission.count({ where: { roleId: tempTargetRole.id } });
    expect(grantedCount).toBe(0);
  });
});

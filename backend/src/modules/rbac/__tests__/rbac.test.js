const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { Op } = require('sequelize');
const app = require('../../../app');
const { connect, sequelize } = require('../../../core/db');
const permissionCache = require('../../../core/services/permissionCache');
const config = require('../../../core/config');

let models;
let admin;
let adminToken;
let adminRole;
let roleForPermissions;
let roleWithUsers;
let systemRole;
let managerRole;
let ownScopeRole;
let managerUser;
let ownScopeUser;
let operatorUser;
let testUser;
const temporaryRoleIds = [];

function tokenFor(user) {
  return jwt.sign(
    { roleId: user.roleId, sid: crypto.randomBytes(32).toString('hex') },
    config.jwt.accessSecret,
    { subject: String(user.id), expiresIn: '5m' },
  );
}

async function createRole({ name, code, level, isSystem = false }) {
  const role = await models.Role.create({ name, code, level, isSystem });
  temporaryRoleIds.push(role.id);
  return role;
}

async function grant(role, code, scope) {
  const permission = await models.Permission.findOne({ where: { code } });
  await models.RolePermission.create({
    roleId: role.id,
    permissionId: permission.id,
    scope,
  });
}

beforeAll(async () => {
  await connect();
  await app.initialize();
  models = sequelize.models;
  admin = await models.User.findOne({ where: { username: 'admin' } });
  adminRole = await models.Role.findByPk(admin.roleId);
  adminToken = tokenFor(admin);

  const unique = process.pid + '_' + Date.now();
  roleForPermissions = await createRole({
    name: 'RBAC Permissions Test',
    code: 'rbac_perm_' + unique,
    level: 20,
  });
  roleWithUsers = await createRole({
    name: 'RBAC In Use Test',
    code: 'rbac_used_' + unique,
    level: 19,
  });
  systemRole = await createRole({
    name: 'RBAC System Test',
    code: 'rbac_system_' + unique,
    level: 18,
    isSystem: true,
  });
  managerRole = await createRole({
    name: 'RBAC Manager Test',
    code: 'rbac_manager_' + unique,
    level: 50,
  });
  ownScopeRole = await createRole({
    name: 'RBAC Own Scope Test',
    code: 'rbac_own_' + unique,
    level: 40,
  });
  await grant(managerRole, 'role.manage_permissions', 'all');
  await grant(ownScopeRole, 'role.manage_permissions', 'own');

  managerUser = await models.User.create({
    username: 'rbac_manager_' + unique,
    email: 'rbac_manager_' + unique + '@example.test',
    passwordHash: 'not-used-in-this-token-test',
    fullName: 'RBAC Manager Test',
    roleId: managerRole.id,
    status: 'active',
  });
  ownScopeUser = await models.User.create({
    username: 'rbac_own_' + unique,
    email: 'rbac_own_' + unique + '@example.test',
    passwordHash: 'not-used-in-this-token-test',
    fullName: 'RBAC Own Scope Test',
    roleId: ownScopeRole.id,
    status: 'active',
  });
  testUser = await models.User.create({
    username: 'rbac_used_' + unique,
    email: 'rbac_used_' + unique + '@example.test',
    passwordHash: 'not-used-in-this-token-test',
    fullName: 'RBAC In Use Test',
    roleId: roleWithUsers.id,
    status: 'active',
  });
}, 30000);

afterAll(async () => {
  const userIds = [managerUser?.id, ownScopeUser?.id, operatorUser?.id, testUser?.id].filter(Boolean);
  if (userIds.length) {
    await models.AuditLog.destroy({ where: { userId: { [Op.in]: userIds } } });
    await models.User.destroy({ where: { id: { [Op.in]: userIds } } });
  }

  if (temporaryRoleIds.length) {
    const roleIds = [...temporaryRoleIds];
    await models.AuditLog.destroy({
      where: { resource: 'role', resourceId: { [Op.in]: roleIds.map(String) } },
    });
    await models.RolePermission.destroy({ where: { roleId: { [Op.in]: roleIds } } });
    roleIds.forEach((id) => permissionCache.invalidate(id));
    await models.Role.destroy({ where: { id: { [Op.in]: roleIds } } });
  }
  permissionCache.clear();
  await sequelize.close();
});

describe('RBAC API and hierarchy rules', () => {
  test('role.read lists roles and permissions grouped by resource', async () => {
    const rolesResponse = await request(app)
      .get('/api/roles?page=1&pageSize=10')
      .set('Authorization', 'Bearer ' + adminToken);
    expect(rolesResponse.status).toBe(200);
    expect(rolesResponse.body.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'admin', userCount: 1 })]),
    );
    expect(rolesResponse.body.meta).toMatchObject({ page: 1, pageSize: 10 });

    const permissionsResponse = await request(app)
      .get('/api/permissions')
      .set('Authorization', 'Bearer ' + adminToken);
    expect(permissionsResponse.status).toBe(200);
    expect(permissionsResponse.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          resource: 'product',
          permissions: expect.arrayContaining([
            expect.objectContaining({ code: 'product.read' }),
          ]),
        }),
      ]),
    );
  });

  test('a user without role.read receives FORBIDDEN', async () => {
    const guest = await models.User.findOne({ where: { username: 'guest01' } });
    const response = await request(app)
      .get('/api/roles')
      .set('Authorization', 'Bearer ' + tokenFor(guest));

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
  });

  test('admin can create and update a lower-level role', async () => {
    const created = await request(app)
      .post('/api/roles')
      .set('Authorization', 'Bearer ' + adminToken)
      .send({
        code: 'rbac_created_' + process.pid,
        name: 'Vai trò kiểm thử',
        description: 'Role được tạo trong kiểm thử',
        level: 30,
      });

    expect(created.status).toBe(201);
    expect(created.body.data.level).toBe(30);
    temporaryRoleIds.push(created.body.data.id);

    const updated = await request(app)
      .put('/api/roles/' + created.body.data.id)
      .set('Authorization', 'Bearer ' + adminToken)
      .send({ name: 'Vai trò đã cập nhật' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.name).toBe('Vai trò đã cập nhật');
  });

  test('a role cannot be created at or above the actor level', async () => {
    const response = await request(app)
      .post('/api/roles')
      .set('Authorization', 'Bearer ' + adminToken)
      .send({
        code: 'rbac_too_high_' + process.pid,
        name: 'Role level quá cao',
        level: adminRole.level,
      });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
  });

  test('permission changes are atomic, scope-limited, and invalidate the role cache', async () => {
    expect(await permissionCache.getScope(roleForPermissions.id, 'product.read')).toBeNull();

    const updated = await request(app)
      .put('/api/roles/' + roleForPermissions.id + '/permissions')
      .set('Authorization', 'Bearer ' + adminToken)
      .send({ permissions: [{ code: 'product.read', scope: 'own' }] });

    expect(updated.status).toBe(200);
    expect(updated.body.data.permissions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'product.read', scope: 'own' }),
      ]),
    );
    expect(await permissionCache.getScope(roleForPermissions.id, 'product.read')).toBe('own');

    const unique = process.pid + '_' + Date.now();
    const operatorRole = await createRole({
      name: 'Own Scope Operator',
      code: 'rbac_scope_op_' + unique,
      level: 15,
    });
    await grant(operatorRole, 'role.manage_permissions', 'own');
    operatorUser = await models.User.create({
      username: 'rbac_scope_op_' + unique,
      email: 'rbac_scope_op_' + unique + '@example.test',
      passwordHash: 'not-used-in-this-token-test',
      fullName: 'Own Scope Operator',
      roleId: operatorRole.id,
      status: 'active',
    });
    const denied = await request(app)
      .put('/api/roles/' + roleForPermissions.id + '/permissions')
      .set('Authorization', 'Bearer ' + tokenFor(operatorUser))
      .send({ permissions: [] });
    expect(denied.status).toBe(403);

    const cleared = await request(app)
      .put('/api/roles/' + roleForPermissions.id + '/permissions')
      .set('Authorization', 'Bearer ' + adminToken)
      .send({ permissions: [] });
    expect(cleared.status).toBe(200);
    expect(await permissionCache.getScope(roleForPermissions.id, 'product.read')).toBeNull();
  });

  test('an actor cannot manage a role at or above their hierarchy level', async () => {
    const response = await request(app)
      .put('/api/roles/' + adminRole.id + '/permissions')
      .set('Authorization', 'Bearer ' + tokenFor(managerUser))
      .send({ permissions: [] });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
  });

  test('system roles and roles assigned to users cannot be deleted', async () => {
    const systemResponse = await request(app)
      .delete('/api/roles/' + systemRole.id)
      .set('Authorization', 'Bearer ' + adminToken);
    expect(systemResponse.status).toBe(403);

    const assignedResponse = await request(app)
      .delete('/api/roles/' + roleWithUsers.id)
      .set('Authorization', 'Bearer ' + adminToken);
    expect(assignedResponse.status).toBe(409);
    expect(assignedResponse.body.code).toBe('CONFLICT');
  });
});

const jwt = require('jsonwebtoken');
const request = require('supertest');
const { QueryTypes } = require('sequelize');
const app = require('../../../app');
const { connect, sequelize } = require('../../../core/db');
const { eventBus } = require('../../../core/events');
const config = require('../../../core/config');

let models;
let admin;
let adminToken;
const createdProfileIds = [];
const createdUserIds = [];
const password = 'StudentTestPassword123';

function tokenFor(user) {
  return jwt.sign({ roleId: user.roleId, sid: 'student-test-' + user.id }, config.jwt.accessSecret, {
    subject: String(user.id), expiresIn: '5m',
  });
}

function as(token, method, path) {
  return request(app)[method](path).set('Authorization', 'Bearer ' + token);
}

async function createStudent() {
  const suffix = process.pid + '_' + Date.now();
  const [classRows] = await sequelize.query('SELECT id FROM classes ORDER BY id ASC LIMIT 1', { type: QueryTypes.SELECT });
  const eventPromise = new Promise((resolve) => eventBus.once('entity.changed', resolve));
  const response = await as(adminToken, 'post', '/api/students').send({
    username: 'stud_' + suffix,
    email: 'stud_' + suffix + '@example.test',
    password,
    fullName: 'Student Test',
    phone: '0901234567',
    studentCode: 'S' + suffix.slice(-18),
    classId: classRows?.id || null,
    address: 'Test address',
  });
  expect(response.status).toBe(201);
  const emitted = await eventPromise;
  expect(emitted).toMatchObject({ entity: 'student', action: 'created', actorId: admin.id });
  createdProfileIds.push(response.body.data.id);
  createdUserIds.push(response.body.data.user.id);
  return response.body.data;
}

beforeAll(async () => {
  await connect();
  await app.initialize();
  models = sequelize.models;
  admin = await models.User.findOne({ where: { username: 'admin' } });
  if (!admin) throw new Error('Seed admin is required for Students API tests.');
  adminToken = tokenFor(admin);
}, 30000);

afterAll(async () => {
  if (createdProfileIds.length) {
    await models.AuditLog.destroy({ where: { resource: 'student', resourceId: createdProfileIds.map(String) } });
  }
  if (createdUserIds.length) {
    await models.AuditLog.destroy({ where: { userId: createdUserIds } });
    await models.User.destroy({ where: { id: createdUserIds } });
  }
  await sequelize.close();
});

describe('Students API', () => {
  test('student own scope lists one linked profile and cannot read another student', async () => {
    const student = await createStudent();
    const login = await request(app).post('/api/auth/login').send({ username: student.user.username, password });
    expect(login.status).toBe(200);
    const token = login.body.data.accessToken;

    const list = await as(token, 'get', '/api/students');
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].id).toBe(student.id);
    const denied = await as(token, 'get', '/api/students/1');
    if (student.id !== 1) {
      expect(denied.status).toBe(403);
      expect(denied.body.code).toBe('FORBIDDEN');
    }
  });

  test('student own scope blocks class, code and status edits but allows profile fields', async () => {
    const student = await createStudent();
    const login = await request(app).post('/api/auth/login').send({ username: student.user.username, password });
    const token = login.body.data.accessToken;
    const denied = await as(token, 'put', '/api/students/' + student.id).send({ classId: 1, status: 'graduated' });
    expect(denied.status).toBe(403);
    const updated = await as(token, 'put', '/api/students/' + student.id).send({ fullName: 'Updated Student Name', address: 'New address' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.user.fullName).toBe('Updated Student Name');
    expect(updated.body.data.address).toBe('New address');
  });

  test('teacher with student.update all can change class assignment', async () => {
    const student = await createStudent();
    const teacher = await models.User.findOne({ where: { username: 'gv_an' } });
    const token = tokenFor(teacher);
    const classRows = await sequelize.query('SELECT id FROM classes ORDER BY id ASC LIMIT 2', { type: QueryTypes.SELECT });
    expect(classRows.length).toBeGreaterThan(0);
    const newClassId = classRows.find((row) => row.id !== student.classId)?.id || classRows[0].id;
    const updated = await as(token, 'put', '/api/students/' + student.id).send({ classId: newClassId });
    expect(updated.status).toBe(200);
    expect(updated.body.data.classId).toBe(newClassId);
  });

  test('changing teacher student.update scope to own takes effect without reissuing its token', async () => {
    const student = await createStudent();
    const teacher = await models.User.findOne({ where: { username: 'gv_an' } });
    const role = await models.Role.findByPk(teacher.roleId, {
      include: [{ model: models.Permission, as: 'permissions', through: { attributes: ['scope'] } }],
    });
    const originalPermissions = role.permissions.map((permission) => ({
      code: permission.code,
      scope: permission.RolePermission.scope,
    }));
    const ownPermissions = originalPermissions.map((permission) =>
      permission.code === 'student.update' ? { ...permission, scope: 'own' } : permission,
    );
    const teacherToken = tokenFor(teacher);
    try {
      const changed = await as(adminToken, 'put', '/api/roles/' + role.id + '/permissions').send({ permissions: ownPermissions });
      expect(changed.status).toBe(200);
      const denied = await as(teacherToken, 'put', '/api/students/' + student.id).send({ classId: 1 });
      expect(denied.status).toBe(403);
      expect(denied.body.code).toBe('FORBIDDEN');
    } finally {
      const restored = await as(adminToken, 'put', '/api/roles/' + role.id + '/permissions').send({ permissions: originalPermissions });
      expect(restored.status).toBe(200);
    }
  });
});

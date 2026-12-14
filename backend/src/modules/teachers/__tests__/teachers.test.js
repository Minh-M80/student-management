const jwt = require('jsonwebtoken');
const request = require('supertest');
const { QueryTypes } = require('sequelize');
const app = require('../../../app');
const { connect, sequelize } = require('../../../core/db');
const config = require('../../../core/config');
const { hashToken } = require('../../auth/service');

let models;
let admin;
let adminToken;
const createdIds = [];
const createdUserIds = [];
const password = 'TeacherTestPassword123';

function tokenFor(user) {
  return jwt.sign({ roleId: user.roleId, sid: 'teacher-test-' + user.id }, config.jwt.accessSecret, {
    subject: String(user.id), expiresIn: '5m',
  });
}

function as(token, method, path) {
  return request(app)[method](path).set('Authorization', 'Bearer ' + token);
}

async function createTeacher(prefix) {
  const suffix = process.pid + '_' + Date.now() + '_' + prefix;
  const response = await as(adminToken, 'post', '/api/teachers').send({
    username: 'teach_' + suffix,
    email: 'teach_' + suffix + '@example.test',
    password,
    fullName: 'Teacher Test ' + prefix,
    teacherCode: 'T' + suffix.slice(-18),
    department: 'Testing',
  });
  expect(response.status).toBe(201);
  createdIds.push(response.body.data.id);
  createdUserIds.push(response.body.data.user.id);
  return response.body.data;
}

beforeAll(async () => {
  await connect();
  await app.initialize();
  models = sequelize.models;
  admin = await models.User.findOne({ where: { username: 'admin' } });
  if (!admin) throw new Error('Seed admin is required for Teachers API tests.');
  adminToken = tokenFor(admin);
}, 30000);

afterAll(async () => {
  if (createdIds.length) {
    await models.AuditLog.destroy({ where: { resource: 'teacher', resourceId: createdIds.map(String) } });
  }
  if (createdUserIds.length) {
    await models.AuditLog.destroy({ where: { userId: createdUserIds } });
    await models.User.destroy({ where: { id: createdUserIds } });
  }
  await sequelize.close();
});

describe('Teachers API', () => {
  test('creates user and teacher profile transactionally, then supports listing and updates', async () => {
    const teacher = await createTeacher('crud');
    const login = await request(app).post('/api/auth/login').send({ username: teacher.user.username, password });
    expect(login.status).toBe(200);

    const list = await as(adminToken, 'get', '/api/teachers?q=' + teacher.teacherCode);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].user.passwordHash).toBeUndefined();

    const updated = await as(adminToken, 'put', '/api/teachers/' + teacher.id).send({ department: 'Updated Dept' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.department).toBe('Updated Dept');
  });

  test('teacher with own update scope may edit own profile but not another teacher', async () => {
    const ownTeacher = await createTeacher('own');
    const otherTeacher = await createTeacher('other');
    const login = await request(app).post('/api/auth/login').send({ username: ownTeacher.user.username, password });
    expect(login.status).toBe(200);
    const token = login.body.data.accessToken;

    const ownUpdate = await as(token, 'put', '/api/teachers/' + ownTeacher.id).send({ department: 'Own Department' });
    expect(ownUpdate.status).toBe(200);
    expect(ownUpdate.body.data.department).toBe('Own Department');

    const otherUpdate = await as(token, 'put', '/api/teachers/' + otherTeacher.id).send({ department: 'Forbidden Department' });
    expect(otherUpdate.status).toBe(403);
    expect(otherUpdate.body.code).toBe('FORBIDDEN');
  });

  test('deleting a teacher also removes its account and refresh sessions', async () => {
    const teacher = await createTeacher('delete');
    const classRows = await sequelize.query('SELECT id FROM classes ORDER BY id ASC LIMIT 1', { type: QueryTypes.SELECT });
    if (classRows.length) {
      await sequelize.query('UPDATE classes SET homeroom_teacher_id = :teacherId WHERE id = :classId', {
        replacements: { teacherId: teacher.id, classId: classRows[0].id },
      });
    }
    const login = await request(app).post('/api/auth/login').send({ username: teacher.user.username, password });
    const refreshHash = hashToken(login.body.data.refreshToken);
    const removed = await as(adminToken, 'delete', '/api/teachers/' + teacher.id);
    expect(removed.status).toBe(200);
    expect(await models.User.findByPk(teacher.user.id)).toBeNull();
    expect(await models.RefreshToken.findOne({ where: { tokenHash: refreshHash } })).toBeNull();
    if (classRows.length) {
      const [classAfterDelete] = await sequelize.query('SELECT homeroom_teacher_id FROM classes WHERE id = :classId', {
        replacements: { classId: classRows[0].id }, type: QueryTypes.SELECT,
      });
      expect(classAfterDelete.homeroom_teacher_id).toBeNull();
    }
    createdUserIds.splice(createdUserIds.indexOf(teacher.user.id), 1);
  });
});

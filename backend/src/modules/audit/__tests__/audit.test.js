const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../../../app');
const { connect, sequelize } = require('../../../core/db');
const config = require('../../../core/config');

let adminToken;
let guestToken;

function issue(user) {
  return jwt.sign({ roleId: user.roleId, sid: 'audit-test-' + user.id }, config.jwt.accessSecret, {
    subject: String(user.id), expiresIn: '5m',
  });
}

beforeAll(async () => {
  await connect();
  await app.initialize();
  const admin = await sequelize.models.User.findOne({ where: { username: 'admin' } });
  const guest = await sequelize.models.User.findOne({ where: { username: 'guest01' } });
  adminToken = issue(admin);
  guestToken = issue(guest);
}, 30000);

afterAll(async () => { await sequelize.close(); });

describe('Audit log API', () => {
  test('admin can list paginated audit logs with actor details', async () => {
    const response = await request(app).get('/api/audit-logs?page=1&pageSize=5').set('Authorization', 'Bearer ' + adminToken);
    expect(response.status).toBe(200);
    expect(response.body.meta).toMatchObject({ page: 1, pageSize: 5 });
    expect(Array.isArray(response.body.data)).toBe(true);
    if (response.body.data.length) expect(response.body.data[0]).toHaveProperty('action');
  });

  test('user without audit.read gets forbidden', async () => {
    const response = await request(app).get('/api/audit-logs').set('Authorization', 'Bearer ' + guestToken);
    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
  });
});

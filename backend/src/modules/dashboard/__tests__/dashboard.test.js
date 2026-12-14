const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../../../app');
const { connect, sequelize } = require('../../../core/db');
const config = require('../../../core/config');

let adminToken;
let guestToken;

function issue(user) {
  return jwt.sign({ roleId: user.roleId, sid: 'dashboard-test-' + user.id }, config.jwt.accessSecret, {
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

describe('Dashboard summary API', () => {
  test('admin sees counts for all readable resources', async () => {
    const response = await request(app).get('/api/dashboard/summary').set('Authorization', 'Bearer ' + adminToken);
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(expect.objectContaining({
      students: expect.any(Number), teachers: expect.any(Number), classes: expect.any(Number), products: expect.any(Number),
    }));
  });

  test('ordinary user sees only counts for resources it can read', async () => {
    const response = await request(app).get('/api/dashboard/summary').set('Authorization', 'Bearer ' + guestToken);
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveProperty('products');
    expect(response.body.data).not.toHaveProperty('students');
    expect(response.body.data).not.toHaveProperty('teachers');
    expect(response.body.data).not.toHaveProperty('classes');
  });
});

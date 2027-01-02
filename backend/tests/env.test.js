const request = require('supertest');
const config = require('../src/core/config');
const { isHealthy, getMeiliClient } = require('../src/modules/search/meili/client');
const { getProvider } = require('../src/modules/chatbot/providers');
const { setupTestApp, teardownTestApp } = require('./helpers/app');

describe('Test environment setup (Buoc 1)', () => {
  let app;
  let models;

  beforeAll(async () => {
    const context = await setupTestApp();
    app = context.app;
    models = context.models;
  });

  afterAll(async () => {
    await teardownTestApp();
  });

  test('runs with NODE_ENV=test and a _test database name', () => {
    expect(process.env.NODE_ENV).toBe('test');
    expect(config.nodeEnv).toBe('test');
    expect(config.db.name).toBe('student_management_test');
    expect(config.db.name.endsWith('_test')).toBe(true);
  });

  test('app exports Express handler without calling listen and serves /api/health', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true });
  });

  test('AI provider and Meilisearch client are mocked in tests', async () => {
    const provider = getProvider();
    expect(provider.name).toBe('mock');

    const healthy = await isHealthy();
    expect(healthy).toBe(false);
    const client = await getMeiliClient();
    expect(jest.isMockFunction(client.index)).toBe(true);
  });

  test('test database has the 8 sample accounts seeded', async () => {
    const count = await models.User.count({
      where: {
        username: ['admin', 'gv_an', 'gv_binh', 'sv_minh', 'sv_dung', 'sv_thanh', 'sv_lan', 'guest01'],
      },
    });
    expect(count).toBe(8);
  });
});

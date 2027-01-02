const request = require('supertest');
const { setupTestApp, teardownTestApp } = require('../helpers/app');

describe('Auth rate limit security (AU06)', () => {
  let app;

  beforeAll(async () => {
    const ctx = await setupTestApp();
    app = ctx.app;
  });

  afterAll(async () => {
    await teardownTestApp();
  });

  test('AU06: 5 failed login attempts return 401 and the 6th returns 429', async () => {
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'admin', password: `wrong-pass-${attempt}` });
      expect(res.status).toBe(401);
    }

    const sixthRes = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'wrong-pass-6' });

    expect(sixthRes.status).toBe(429);
    expect(sixthRes.body.code).toBe('RATE_LIMITED');
  });
});

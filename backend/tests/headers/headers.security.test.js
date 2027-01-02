const request = require('supertest');
const { setupTestApp, teardownTestApp } = require('../helpers/app');

describe('HTTP Security Headers & CORS (HD01-HD02)', () => {
  let app;

  beforeAll(async () => {
    const ctx = await setupTestApp();
    app = ctx.app;
  });

  afterAll(async () => {
    await teardownTestApp();
  });

  test('HD01: API response sets CSP and nosniff, and omits X-Powered-By', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('HD02: unknown origin is not allowed by CORS while configured frontend origin is allowed', async () => {
    const unknownOrigin = 'https://evil-attacker.example.com';

    const getRes = await request(app)
      .get('/api/health')
      .set('Origin', unknownOrigin);
    expect(getRes.headers['access-control-allow-origin']).not.toBe(unknownOrigin);
    expect(getRes.headers['access-control-allow-origin']).not.toBe('*');

    const preflightRes = await request(app)
      .options('/api/health')
      .set('Origin', unknownOrigin)
      .set('Access-Control-Request-Method', 'GET');
    expect(preflightRes.headers['access-control-allow-origin']).not.toBe(unknownOrigin);
    expect(preflightRes.headers['access-control-allow-origin']).not.toBe('*');

    const allowedOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
    const allowedRes = await request(app)
      .get('/api/health')
      .set('Origin', allowedOrigin);
    expect(allowedRes.headers['access-control-allow-origin']).toBe(allowedOrigin);
  });
});

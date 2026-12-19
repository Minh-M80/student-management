const express = require('express');
const request = require('supertest');

jest.mock('../../../core/middlewares/auth', () => ({
  authenticate: (req, _res, next) => { req.user = { id: 5, roleId: 2 }; next(); },
  requirePermission: (permission) => (req, res, next) => {
    if (permission === 'cart.read') return next();
    return res.status(403).json({ success: false, code: 'FORBIDDEN' });
  },
}));
jest.mock('../service', () => ({
  getCart: jest.fn(async () => []),
  addItem: jest.fn(async (_id, values) => values),
  updateItem: jest.fn(async () => []),
  removeItem: jest.fn(async () => []),
  clear: jest.fn(async () => []),
}));

const router = require('../routes');
const app = express();
app.use(express.json());
app.use('/api/cart', router);

describe('cart routes', () => {
  test('returns current user cart', async () => {
    const response = await request(app).get('/api/cart');
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });

  test('rejects protected mutation for a read-only user', async () => {
    const response = await request(app).post('/api/cart/items').send({ productId: 1, quantity: 1 });
    expect(response.status).toBe(403);
  });
});
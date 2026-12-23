process.env.JWT_ACCESS_SECRET = 'test-access-secret';

const express = require('express');
const request = require('supertest');

jest.mock('../../../core/middlewares/auth', () => {
  const permissions = {
    guest: ['product.read'],
    student: ['product.read'],
    admin: ['product.read', 'product.create', 'product.update', 'product.delete', 'product.duplicate'],
    teacher: ['product.read'],
  };
  return {
    authenticate: (req, _res, next) => {
      req.user = { id: 1, roleId: 1, roleLevel: 100 };
      req.testUser = req.get('x-test-user') || 'admin';
      next();
    },
    requirePermission: (permission) => (req, res, next) => {
      const allowed = permissions[req.testUser] || [];
      if (!allowed.includes(permission)) return res.status(403).json({ success: false, code: 'FORBIDDEN' });
      req.permission = { code: permission, scope: 'all' };
      return next();
    },
  };
});

jest.mock('../../../core/middlewares/upload', () => ({
  createUploader: () => ({ single: () => (_req, _res, next) => next() }),
}));

jest.mock('../service', () => ({
  list: jest.fn(async () => ({ rows: [{ ProductID: 1, ProductName: 'BÃºt test' }], meta: { page: 1, pageSize: 10, total: 1 } })),
  types: jest.fn(),
  listTypes: jest.fn(async () => ['SÃ¡ch']),
  getById: jest.fn(async (id) => ({ ProductID: id, ProductName: 'BÃºt test' })),
  create: jest.fn(async (data) => ({ ProductID: 2, ...data })),
  update: jest.fn(async (id, data) => ({ ProductID: id, ...data })),
  remove: jest.fn(async () => ({ deleted: 1 })),
  bulkDelete: jest.fn(async (ids) => ({ deleted: ids.length, notFound: [] })),
  duplicate: jest.fn(async (_id) => ({ ProductID: 3, ProductName: 'BÃºt test (Báº£n sao)' })),
  bulkDuplicate: jest.fn(async (ids) => ({ products: ids.map((id) => ({ ProductID: id + 10 })), notFound: [] })),
}));

const productRouter = require('../routes');
const app = express();
app.use(express.json());
app.use('/api/products', productRouter);

describe('Product routes', () => {
  test('guest Ä‘á»c Ä‘Æ°á»£c danh sÃ¡ch', async () => {
    const response = await request(app).get('/api/products').set('x-test-user', 'guest');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 } });
  });

  test('guest táº¡o sáº£n pháº©m bá»‹ tá»« chá»‘i 403', async () => {
    const response = await request(app)
      .post('/api/products')
      .set('x-test-user', 'guest')
      .send({ ProductName: 'BÃºt', ProductType: 'VPP', Quantity: 1, Unit: 'CÃ¡i', Price: 1000 });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
  });

  test('student xÃ³a sáº£n pháº©m bá»‹ tá»« chá»‘i 403', async () => {
    const response = await request(app).delete('/api/products/1').set('x-test-user', 'student');

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
  });

  test('admin táº¡o sáº£n pháº©m thÃ nh cÃ´ng', async () => {
    const response = await request(app)
      .post('/api/products')
      .set('x-test-user', 'admin')
      .send({ ProductName: 'BÃºt', ProductType: 'VPP', Quantity: 1, Unit: 'CÃ¡i', Price: 1000 });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.ProductID).toBe(2);
  });

  test('teacher cannot mutate products', async () => {
    const create = await request(app).post('/api/products').set('x-test-user', 'teacher').send({});
    const update = await request(app).put('/api/products/1').set('x-test-user', 'teacher').send({ ProductName: 'Blocked' });
    const remove = await request(app).delete('/api/products/1').set('x-test-user', 'teacher');
    expect(create.status).toBe(403);
    expect(update.status).toBe(403);
    expect(remove.status).toBe(403);
  });
  test('student cannot mutate products', async () => {
    const create = await request(app).post('/api/products').set('x-test-user', 'student').send({});
    const update = await request(app).put('/api/products/1').set('x-test-user', 'student').send({ ProductName: 'Blocked' });
    const remove = await request(app).delete('/api/products/1').set('x-test-user', 'student');
    expect(create.status).toBe(403);
    expect(update.status).toBe(403);
    expect(remove.status).toBe(403);
  });});


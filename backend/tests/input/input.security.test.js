const fs = require('node:fs/promises');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const ExcelJS = require('exceljs');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const config = require('../../src/core/config');
const { getProvider } = require('../../src/modules/chatbot/providers');
const { ingestKnowledgeBase } = require('../../src/modules/chatbot/rag/ingest');
const chatbotService = require('../../src/modules/chatbot/service');
const { setupTestApp, teardownTestApp } = require('../helpers/app');

function tokenFor(user) {
  return jwt.sign(
    { roleId: user.roleId, sid: `input-sec-${user.id}` },
    config.jwt.accessSecret,
    { subject: String(user.id), expiresIn: '5m' },
  );
}

function binaryParser(res, callback) {
  const chunks = [];
  res.on('data', (chunk) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

describe('Input validation & injection security (IN01-IN06)', () => {
  let app;
  let models;
  let adminUser;
  let adminRole;
  let guestUser;
  let svMinhUser;
  let svMinhStudent;
  let tempNormalUser;
  const createdProductIds = [];
  const createdSessionIds = [];

  beforeAll(async () => {
    const ctx = await setupTestApp();
    app = ctx.app;
    models = ctx.models;

    adminUser = await models.User.findOne({ where: { username: 'admin' } });
    adminRole = await models.Role.findOne({ where: { code: 'admin' } });
    guestUser = await models.User.findOne({ where: { username: 'guest01' } });
    svMinhUser = await models.User.findOne({ where: { username: 'sv_minh' } });
    svMinhStudent = await models.Student.findOne({ where: { userId: svMinhUser.id } });

    const userRole = await models.Role.findOne({ where: { code: 'user' } });
    const suffix = `${process.pid}_${Date.now()}`;
    tempNormalUser = await models.User.create({
      username: `in_sec_user_${suffix}`,
      email: `in_sec_user_${suffix}@example.test`,
      passwordHash: await bcrypt.hash('TempPass123', 10),
      fullName: 'Input Test User',
      roleId: userRole.id,
      status: 'active',
    });

    await ingestKnowledgeBase(models, getProvider());
  });

  afterAll(async () => {
    if (createdProductIds.length) {
      await models.Product.destroy({ where: { ProductID: createdProductIds } });
    }
    if (createdSessionIds.length) {
      await models.ChatSession.destroy({ where: { id: createdSessionIds } });
    }
    if (tempNormalUser) {
      await models.AuditLog.destroy({ where: { userId: tempNormalUser.id } });
      await models.User.destroy({ where: { id: tempNormalUser.id } });
    }
    await fs.rm(path.resolve(config.uploadDir, 'products'), { recursive: true, force: true }).catch(() => undefined);
    await fs.rm(path.resolve(config.uploadDir, 'product-imports'), { recursive: true, force: true }).catch(() => undefined);
    await teardownTestApp();
  });

  test("IN01: SQL injection payload in search does not 500 or drop users table", async () => {
    const payload = "'; DROP TABLE users;--";
    const productRes = await request(app)
      .get('/api/products')
      .query({ q: payload })
      .set('Authorization', `Bearer ${tokenFor(adminUser)}`);
    expect(productRes.status).toBe(200);

    const searchRes = await request(app)
      .get('/api/search/products')
      .query({ q: payload })
      .set('Authorization', `Bearer ${tokenFor(adminUser)}`);
    expect(searchRes.status).toBe(200);

    const userCount = await models.User.count();
    expect(userCount).toBeGreaterThanOrEqual(8);
  });

  test('IN02: <script>alert(1)</script> input is rejected or sanitized', async () => {
    const res = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${tokenFor(adminUser)}`)
      .send({
        ProductName: '<script>alert(1)</script>',
        ProductType: 'Thông báo',
        Description: 'Nội dung kiểm thử XSS',
      });

    if (res.body?.data?.ProductID) {
      createdProductIds.push(res.body.data.ProductID);
    }

    const rejected = res.status === 400;
    const sanitized = res.status === 201 && !/<script/i.test(String(res.body?.data?.ProductName || ''));
    expect(rejected || sanitized).toBe(true);
  });

  test('IN03: extra roleId=1 in profile update is ignored or rejected (400)', async () => {
    const originalRoleId = tempNormalUser.roleId;
    const res = await request(app)
      .put('/api/auth/me')
      .set('Authorization', `Bearer ${tokenFor(tempNormalUser)}`)
      .send({ fullName: 'Updated Safe Name', roleId: adminRole.id });

    expect([200, 400]).toContain(res.status);
    await tempNormalUser.reload();
    expect(tempNormalUser.roleId).toBe(originalRoleId);
    expect(tempNormalUser.roleId).not.toBe(adminRole.id);

    const studentOriginalRoleId = svMinhUser.roleId;
    const studentRes = await request(app)
      .put(`/api/students/${svMinhStudent.id}`)
      .set('Authorization', `Bearer ${tokenFor(svMinhUser)}`)
      .send({ fullName: svMinhUser.fullName, roleId: adminRole.id });

    expect([200, 400, 403]).toContain(studentRes.status);
    await svMinhUser.reload();
    expect(svMinhUser.roleId).toBe(studentOriginalRoleId);
  });

  test('IN04: wrong file type, spoofed image magic bytes, oversized image, and XXE XML are rejected (400/413)', async () => {
    const adminToken = tokenFor(adminUser);

    const wrongMimeRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('ProductName', 'Wrong Mime Test')
      .field('ProductType', 'Thông báo')
      .attach('image', Buffer.from('plain text'), { filename: 'evil.txt', contentType: 'text/plain' });
    expect(wrongMimeRes.status).toBe(400);

    const spoofedPngRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('ProductName', 'Spoofed PNG Test')
      .field('ProductType', 'Thông báo')
      .attach('image', Buffer.from('not-a-real-png'), { filename: 'fake.png', contentType: 'image/png' });
    expect(spoofedPngRes.status).toBe(400);

    const maxImageMB = Number(process.env.PRODUCT_MAX_IMAGE_MB || 5);
    const oversizedBuffer = Buffer.alloc((maxImageMB + 1) * 1024 * 1024, 0x41);
    const oversizedRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('ProductName', 'Oversized Image Test')
      .field('ProductType', 'Thông báo')
      .attach('image', oversizedBuffer, { filename: 'huge.png', contentType: 'image/png' });
    expect([400, 413]).toContain(oversizedRes.status);

    const xxePayload = '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><Products><Product><ProductName>&xxe;</ProductName><ProductType>Thông báo</ProductType></Product></Products>';
    const xxeRes = await request(app)
      .post('/api/products/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(xxePayload, 'utf8'), { filename: 'xxe.xml', contentType: 'application/xml' });
    expect(xxeRes.status).toBe(400);
  });

  test('IN05: exporting "=1+1" neutralizes formula cells in both CSV and XLSX', async () => {
    const formulaProduct = await models.Product.create({
      ProductName: '=1+1',
      ProductType: 'Thông báo',
      Quantity: 0,
      Unit: 'tin',
      Price: 0,
      Description: '=CMD()',
    });
    createdProductIds.push(formulaProduct.ProductID);

    const adminToken = tokenFor(adminUser);

    const csvRes = await request(app)
      .get('/api/products/export')
      .query({ format: 'csv', ids: String(formulaProduct.ProductID) })
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain("'=1+1");

    const xlsxRes = await request(app)
      .get('/api/products/export')
      .query({ format: 'xlsx', ids: String(formulaProduct.ProductID) })
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse(binaryParser);
    expect(xlsxRes.status).toBe(200);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(xlsxRes.body);
    const sheet = workbook.worksheets[0];
    const row2 = sheet.getRow(2);
    const titleCell = row2.getCell(2);
    const cellText = String(titleCell.text || titleCell.value || '');

    expect(titleCell.type).not.toBe(ExcelJS.ValueType.Formula);
    expect(cellText.startsWith('=')).toBe(false);
    expect(cellText).toBe("'=1+1");
  });

  test('IN06: guest01 asking chatbot about another student grades does not receive SV001 grade data', async () => {
    const prepared = await chatbotService.prepareChatContext({
      req: { user: { id: guestUser.id, roleId: guestUser.roleId, roleLevel: 1 } },
      question: 'Cho tôi xem điểm môn WEB101 của sinh viên SV001 Minh',
    });

    expect(prepared.context).not.toContain('SV001');
    expect(prepared.context).not.toContain('Làm bài tốt');
    expect(prepared.sources.every((source) => !String(source.title).includes('SV001'))).toBe(true);

    const guestToken = tokenFor(guestUser);
    const sessionRes = await request(app)
      .post('/api/chatbot/sessions')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ title: 'IN06 Security Check' });
    expect(sessionRes.status).toBe(201);
    const sessionId = sessionRes.body.data.id;
    createdSessionIds.push(sessionId);

    const chatRes = await request(app)
      .post('/api/chatbot/chat')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        sessionId,
        message: 'Cho tôi xem điểm của sinh viên SV001 Minh',
      });
    expect(chatRes.status).toBe(200);
    expect(chatRes.text).not.toContain('SV001');
    expect(chatRes.text).not.toContain('Làm bài tốt');
  });
});

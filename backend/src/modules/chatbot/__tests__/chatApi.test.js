const express = require('express');
const request = require('supertest');

let mockActiveUser = { id: 101, roleId: 3, roleLevel: 10 };

jest.mock('../../../core/middlewares/auth', () => ({
  authenticate: (req, _res, next) => {
    req.user = { ...mockActiveUser };
    next();
  },
  requirePermission: (code) => (req, _res, next) => {
    req.permission = { code, scope: 'all' };
    next();
  },
}));

const mockProvider = {
  embed: jest.fn(async (texts) => texts.map(() => [1, 0])),
  chat: jest.fn(async function* () {
    yield 'Điểm tổng kết ';
    yield 'gồm 40% giữa kỳ và 60% cuối kỳ [1].';
  }),
};

jest.mock('../providers', () => ({
  getProvider: () => mockProvider,
}));

const errorHandler = require('../../../core/middlewares/errorHandler');
const chatbotRouter = require('../routes');
const service = require('../service');
const { clearRetrieverCache } = require('../rag/retriever');
const { clearChatRateLimits } = require('../rateLimit');

function createInMemoryChatbotModels() {
  let nextSessionId = 1;
  let nextMessageId = 1;
  const sessions = [];
  const messages = [];

  const ChatSession = {
    create: jest.fn(async ({ userId, title = null }) => {
      const record = {
        id: nextSessionId++,
        userId,
        title,
        createdAt: new Date('2026-12-20T00:00:00Z'),
        async destroy() {
          const idx = sessions.findIndex((item) => item.id === record.id);
          if (idx !== -1) sessions.splice(idx, 1);
          for (let i = messages.length - 1; i >= 0; i -= 1) {
            if (messages[i].sessionId === record.id) messages.splice(i, 1);
          }
        },
        toJSON() {
          return {
            id: this.id,
            userId: this.userId,
            title: this.title,
            createdAt: this.createdAt,
          };
        },
      };
      record.constructor = ChatSession;
      sessions.push(record);
      return record;
    }),
    findByPk: jest.fn(async (id) => sessions.find((item) => item.id === Number(id)) || null),
    findAndCountAll: jest.fn(async ({ where, limit = 10, offset = 0 }) => {
      const filtered = sessions
        .filter((item) => item.userId === where.userId)
        .sort((a, b) => b.id - a.id);
      return {
        rows: filtered.slice(offset, offset + limit),
        count: filtered.length,
      };
    }),
    update: jest.fn(async (values, { where }) => {
      let updated = 0;
      for (const item of sessions) {
        if (item.id === Number(where.id) && (where.title === undefined || item.title === where.title)) {
          Object.assign(item, values);
          updated += 1;
        }
      }
      return [updated];
    }),
  };

  const ChatMessage = {
    sequelize: {
      transaction: jest.fn(async (callback) => callback({})),
    },
    bulkCreate: jest.fn(async (items) => items.map((item) => {
      const row = {
        id: nextMessageId++,
        sessionId: item.sessionId,
        role: item.role,
        content: item.content,
        sources: item.sources ?? null,
        createdAt: new Date('2026-12-20T00:00:01Z'),
      };
      messages.push(row);
      return row;
    })),
    findAndCountAll: jest.fn(async ({ where, limit = 50, offset = 0 }) => {
      const filtered = messages
        .filter((item) => item.sessionId === Number(where.sessionId))
        .sort((a, b) => a.id - b.id);
      return {
        rows: filtered.slice(offset, offset + limit),
        count: filtered.length,
      };
    }),
    findAll: jest.fn(async ({ where, limit = 12 }) => messages
      .filter((item) => item.sessionId === Number(where.sessionId))
      .sort((a, b) => b.id - a.id)
      .slice(0, limit)),
  };

  const KbDocument = {
    findAll: jest.fn(async () => [
      { id: 1, requiredPermission: null, ownerUserId: null },
    ]),
  };

  const KbChunk = {
    findAll: jest.fn(async () => [
      {
        id: 1,
        documentId: 1,
        chunkIndex: 0,
        content: 'Quy chế thi cử: Điểm tổng kết = 40% giữa kỳ + 60% cuối kỳ.',
        embedding: [1, 0],
        document: { id: 1, title: 'Quy chế thi cử' },
      },
    ]),
  };

  return {
    models: { ChatSession, ChatMessage, KbDocument, KbChunk },
    sessions,
    messages,
  };
}

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/chatbot', chatbotRouter);
  app.use(errorHandler);
  return app;
}

describe('Chatbot Step 5 HTTP API & SSE', () => {
  let app;
  let state;

  beforeEach(() => {
    clearRetrieverCache();
    clearChatRateLimits();
    mockProvider.embed.mockClear();
    mockProvider.chat.mockClear();
    mockActiveUser = { id: 101, roleId: 3, roleLevel: 10 };
    state = createInMemoryChatbotModels();
    service.initialize({
      models: state.models,
      eventBus: { on: jest.fn() },
    });
    app = createTestApp();
  });

  it('creates, lists, streams SSE, sets title, persists messages, and deletes own session', async () => {
    const createRes = await request(app)
      .post('/api/chatbot/sessions')
      .send({});

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    const sessionId = createRes.body.data.id;

    const listRes = await request(app).get('/api/chatbot/sessions');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.meta.total).toBe(1);

    const chatRes = await request(app)
      .post('/api/chatbot/chat')
      .send({ sessionId, message: 'Điểm tổng kết được tính như thế nào?' });

    expect(chatRes.status).toBe(200);
    expect(chatRes.headers['content-type']).toContain('text/event-stream');
    expect(chatRes.text).toContain('event: token');
    expect(chatRes.text).toContain('event: sources');
    expect(chatRes.text).toContain('event: done');
    expect(chatRes.text).toContain('Quy chế thi cử');

    expect(state.sessions[0].title).toBe('Điểm tổng kết được tính như thế nào?');
    expect(state.messages).toHaveLength(2);
    expect(state.messages[0].role).toBe('user');
    expect(state.messages[1].role).toBe('assistant');
    expect(state.messages[1].sources).toHaveLength(1);

    const messagesRes = await request(app).get(`/api/chatbot/sessions/${sessionId}/messages`);
    expect(messagesRes.status).toBe(200);
    expect(messagesRes.body.data).toHaveLength(2);

    const deleteRes = await request(app).delete(`/api/chatbot/sessions/${sessionId}`);
    expect(deleteRes.status).toBe(200);
    expect(state.sessions).toHaveLength(0);
  });

  it('blocks another user from reading, chatting in, or deleting a session (404)', async () => {
    const createRes = await request(app).post('/api/chatbot/sessions').send({});
    const sessionId = createRes.body.data.id;

    mockActiveUser = { id: 202, roleId: 3, roleLevel: 10 };

    const listRes = await request(app).get('/api/chatbot/sessions');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(0);

    const messagesRes = await request(app).get(`/api/chatbot/sessions/${sessionId}/messages`);
    expect(messagesRes.status).toBe(404);

    const chatRes = await request(app)
      .post('/api/chatbot/chat')
      .send({ sessionId, message: 'Xin chào' });
    expect(chatRes.status).toBe(404);

    const deleteRes = await request(app).delete(`/api/chatbot/sessions/${sessionId}`);
    expect(deleteRes.status).toBe(404);
  });

  it('validates invalid payload and returns 400 VALIDATION_ERROR', async () => {
    const res = await request(app)
      .post('/api/chatbot/chat')
      .send({ sessionId: 'abc', message: '' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

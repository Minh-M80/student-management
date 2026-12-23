const express = require('express');
const { authenticate, requirePermission } = require('../../core/middlewares/auth');
const { validate } = require('../../core/middlewares/validate');
const controller = require('./controller');
const validators = require('./validators');

const router = express.Router();

router.post(
  '/sessions',
  authenticate,
  requirePermission('chatbot.use'),
  validate({ body: validators.createSessionBody }),
  controller.createSession,
);

router.get(
  '/sessions',
  authenticate,
  requirePermission('chatbot.use'),
  validate({ query: validators.listSessionsQuery }),
  controller.listSessions,
);

router.get(
  '/sessions/:id/messages',
  authenticate,
  requirePermission('chatbot.use'),
  validate({ params: validators.sessionIdParam, query: validators.listMessagesQuery }),
  controller.getSessionMessages,
);

router.delete(
  '/sessions/:id',
  authenticate,
  requirePermission('chatbot.use'),
  validate({ params: validators.sessionIdParam }),
  controller.deleteSession,
);

router.post(
  '/chat',
  authenticate,
  requirePermission('chatbot.use'),
  validate({ body: validators.chatBody }),
  controller.chat,
);

router.post('/kb/reindex', authenticate, requirePermission('kb.manage', { allowOwn: false }), controller.reindex);

module.exports = router;

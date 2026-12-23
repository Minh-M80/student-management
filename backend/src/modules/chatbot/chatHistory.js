const AppError = require('../../core/utils/AppError');
const { cleanControlCharacters } = require('./rag/input');

const MAX_TITLE_CHARACTERS = 80;
const MAX_TEXT_BYTES = 65535;
const DEFAULT_HISTORY_TURNS = 6;
const MAX_EXCERPT_CHARACTERS = 600;

function createSessionTitle(question) {
  const title = typeof question === 'string' ? cleanControlCharacters(question) : '';
  if (!title) return 'Cuộc trò chuyện mới';
  const characters = Array.from(title);
  if (characters.length <= MAX_TITLE_CHARACTERS) return title;
  return characters.slice(0, MAX_TITLE_CHARACTERS - 1).join('') + '…';
}

function summarizeSources(sources) {
  if (!Array.isArray(sources)) return [];
  return sources.map((source, index) => {
    const text = typeof source.content === 'string' ? source.content.trim() : source.excerpt || '';
    const characters = Array.from(text);
    const excerpt = characters.length > MAX_EXCERPT_CHARACTERS
      ? characters.slice(0, MAX_EXCERPT_CHARACTERS - 1).join('') + '…'
      : text;
    return {
      index: index + 1,
      documentId: source.documentId,
      title: source.title,
      chunkIndex: source.chunkIndex,
      score: source.score,
      excerpt: excerpt || null,
    };
  });
}

async function persistCompletedTurn({ session, ChatMessage, question, answer, sources = [] }) {
  if (!session?.id || !session.constructor?.update || !ChatMessage?.sequelize) {
    throw new TypeError('A session instance and ChatMessage model are required.');
  }
  if (typeof question !== 'string' || !question.trim() || typeof answer !== 'string' || !answer.trim()) {
    throw new TypeError('A question and a completed answer are required.');
  }
  if ([question, answer].some((content) => Buffer.byteLength(content, 'utf8') > MAX_TEXT_BYTES)) {
    throw new RangeError('Chat message exceeds the database text limit.');
  }

  const sourceSummary = summarizeSources(sources);
  await ChatMessage.sequelize.transaction(async (transaction) => {
    await ChatMessage.bulkCreate([
      { sessionId: session.id, role: 'user', content: question, sources: null },
      { sessionId: session.id, role: 'assistant', content: answer, sources: sourceSummary },
    ], { transaction });

    if (!session.title) {
      await session.constructor.update(
        { title: createSessionTitle(question) },
        { where: { id: session.id, title: null }, transaction },
      );
    }
  });
  return sourceSummary;
}

async function createSession({ ChatSession, userId, title = null }) {
  const normalizedTitle = typeof title === 'string' && cleanControlCharacters(title)
    ? createSessionTitle(title)
    : null;

  return ChatSession.create({
    userId,
    title: normalizedTitle,
  });
}

async function findOwnedSession({ ChatSession, sessionId, userId }) {
  const session = await ChatSession.findByPk(sessionId);
  if (!session || Number(session.userId) !== Number(userId)) {
    throw new AppError('NOT_FOUND', 'Không tìm thấy phiên hội thoại', 404);
  }
  return session;
}

async function listUserSessions({ ChatSession, userId, limit = 10, offset = 0 }) {
  return ChatSession.findAndCountAll({
    where: { userId },
    order: [['id', 'DESC']],
    limit,
    offset,
  });
}

async function listSessionMessages({ ChatMessage, sessionId, limit = 100, offset = 0 }) {
  return ChatMessage.findAndCountAll({
    where: { sessionId },
    order: [['id', 'ASC']],
    limit,
    offset,
  });
}

async function loadRecentPromptHistory({ ChatMessage, sessionId, maxTurns = DEFAULT_HISTORY_TURNS }) {
  const rows = await ChatMessage.findAll({
    where: { sessionId },
    order: [['id', 'DESC']],
    limit: maxTurns * 2,
    attributes: ['role', 'content'],
  });

  return rows.reverse().map((row) => ({
    role: row.role,
    content: row.content,
  }));
}

async function deleteOwnedSession({ ChatSession, sessionId, userId }) {
  const session = await findOwnedSession({ ChatSession, sessionId, userId });
  await session.destroy();
  return { id: Number(session.id) };
}

module.exports = {
  createSessionTitle,
  summarizeSources,
  persistCompletedTurn,
  createSession,
  findOwnedSession,
  listUserSessions,
  listSessionMessages,
  loadRecentPromptHistory,
  deleteOwnedSession,
};

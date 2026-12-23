const AppError = require('../../core/utils/AppError');
const { parsePagination } = require('../../core/utils/pagination');
const { getProvider } = require('./providers');
const { ingestKnowledgeBase } = require('./rag/ingest');
const { clearRetrieverCache, retrieve } = require('./rag/retriever');
const { sanitizeQuestion } = require('./rag/input');
const { rewriteQuestion } = require('./rag/questionRewriter');
const { buildPrompt } = require('./rag/prompt');
const { consumeChatRateLimit } = require('./rateLimit');
const {
  createSession: createChatSession,
  findOwnedSession,
  listUserSessions,
  listSessionMessages,
  loadRecentPromptHistory,
  deleteOwnedSession,
} = require('./chatHistory');
const { streamPreparedChat } = require('./chatStream');

const WATCHED_ENTITIES = new Set(['product', 'course', 'class', 'grade']);

let runtimeModels = null;
let activeReindex = null;
let rerunRequested = false;

function reportReindexError(error) {
  // Deliberately omit document text, provider responses, and API credentials.
  console.error('[chatbot] Knowledge base reindex failed.', error?.code || error?.name || '');
}

function startReindex({ syncDimensions = false } = {}) {
  if (!runtimeModels) throw new Error('Chatbot module is not initialized.');
  if (activeReindex) {
    rerunRequested = true;
    return { status: 'queued' };
  }

  activeReindex = (async () => {
    let summary;
    do {
      rerunRequested = false;
      const provider = getProvider();
      let targetDimensions = null;
      if (syncDimensions) {
        const probeVectors = await provider.embed(['dimension_probe']);
        targetDimensions = probeVectors?.[0]?.length || null;
      }
      summary = await ingestKnowledgeBase(runtimeModels, provider, { targetDimensions });
      clearRetrieverCache();
    } while (rerunRequested);
    return summary;
  })().finally(() => {
    activeReindex = null;
  });
  activeReindex.catch(reportReindexError);
  return { status: 'queued' };
}

function handleEntityChanged(event) {
  if (!WATCHED_ENTITIES.has(event?.entity)) return;
  if (!['created', 'updated', 'deleted'].includes(event.action)) return;
  startReindex();
}

function initialize({ models, eventBus }) {
  runtimeModels = models;
  eventBus.on('entity.changed', handleEntityChanged);
}

async function prepareChatContext({ req, question, history = [] } = {}) {
  if (!runtimeModels) throw new Error('Chatbot module is not initialized.');
  const rateLimit = consumeChatRateLimit(req?.user?.id);
  const input = sanitizeQuestion(question);
  const provider = getProvider();
  const rewrite = await rewriteQuestion({ question: input.text, history, provider });
  let retrieval;
  try {
    retrieval = await retrieve({
      question: rewrite.question,
      req,
      models: runtimeModels,
      provider,
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (String(error?.message || '').includes('dimensions do not match')) {
      throw new AppError(
        'AI_PROVIDER_ERROR',
        'Dữ liệu vector tri thức không khớp model embedding hiện tại. Vui lòng chạy lại reindex.',
        503,
      );
    }
    throw new AppError('AI_PROVIDER_ERROR', 'Không thể truy xuất dữ liệu từ dịch vụ AI.', 502);
  }
  const prompt = buildPrompt({
    question: input.text,
    history,
    retrieved: retrieval.results,
  });

  return {
    ...prompt,
    question: input.text,
    retrievalQuestion: rewrite.question,
    questionRewritten: rewrite.rewritten,
    promptInjectionDetected: input.promptInjectionDetected,
    detectedInjectionPatterns: input.detectedPatterns,
    rateLimit,
  };
}

function getChatbotModels() {
  if (!runtimeModels?.ChatSession || !runtimeModels?.ChatMessage) {
    throw new Error('Chatbot module is not initialized.');
  }
  return {
    ChatSession: runtimeModels.ChatSession,
    ChatMessage: runtimeModels.ChatMessage,
  };
}

async function createSession({ req, title } = {}) {
  const { ChatSession } = getChatbotModels();
  return createChatSession({
    ChatSession,
    userId: req.user.id,
    title,
  });
}

async function listSessions({ req, query = {} } = {}) {
  const { ChatSession } = getChatbotModels();
  const { page, pageSize, offset, limit } = parsePagination(query);
  const { rows, count } = await listUserSessions({
    ChatSession,
    userId: req.user.id,
    limit,
    offset,
  });
  return {
    rows,
    meta: { page, pageSize, total: count },
  };
}

async function getSessionMessages({ req, sessionId, query = {} } = {}) {
  const { ChatSession, ChatMessage } = getChatbotModels();
  const session = await findOwnedSession({
    ChatSession,
    sessionId,
    userId: req.user.id,
  });
  const { page, pageSize, offset, limit } = parsePagination({
    page: query.page,
    pageSize: query.pageSize ?? 50,
  });
  const { rows, count } = await listSessionMessages({
    ChatMessage,
    sessionId: session.id,
    limit,
    offset,
  });
  return {
    rows,
    meta: { page, pageSize, total: count },
  };
}

async function deleteSession({ req, sessionId } = {}) {
  const { ChatSession } = getChatbotModels();
  return deleteOwnedSession({
    ChatSession,
    sessionId,
    userId: req.user.id,
  });
}

async function streamChat({ req, res, sessionId, message } = {}) {
  const { ChatSession, ChatMessage } = getChatbotModels();
  const session = await findOwnedSession({
    ChatSession,
    sessionId,
    userId: req.user.id,
  });
  const history = await loadRecentPromptHistory({
    ChatMessage,
    sessionId: session.id,
  });
  const prepared = await prepareChatContext({
    req,
    question: message,
    history,
  });
  const provider = getProvider();

  await streamPreparedChat({
    res,
    provider,
    prompt: prepared,
    session,
    ChatMessage,
    question: prepared.question,
  });
}

module.exports = {
  initialize,
  startReindex,
  prepareChatContext,
  createSession,
  listSessions,
  getSessionMessages,
  deleteSession,
  streamChat,
};

const { Op } = require('sequelize');
const AppError = require('../../../core/utils/AppError');
const permissionCache = require('../../../core/services/permissionCache');
const { getProvider } = require('../providers');

const VECTOR_CANDIDATE_LIMIT = 20;
const KEYWORD_CANDIDATE_LIMIT = 20;
const KEYWORD_SCAN_LIMIT = 1000;
const RRF_CONSTANT = 60;
const DEFAULT_MIN_SIMILARITY = 0.1;
const VECTOR_CACHE_TTL_MS = 60_000;
const vectorCache = new Map();

function plain(row) {
  return row?.get ? row.get({ plain: true }) : row;
}

function idKey(value) {
  return value === undefined || value === null ? null : String(value);
}

function parseEmbedding(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return null;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function cosineSimilarity(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length === 0 || left.length !== right.length) {
    return null;
  }
  if (left.some((value) => !Number.isFinite(value)) || right.some((value) => !Number.isFinite(value))) {
    return null;
  }

  let dot = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;
  for (let index = 0; index < left.length; index += 1) {
    dot += left[index] * right[index];
    leftMagnitude += left[index] * left[index];
    rightMagnitude += right[index] * right[index];
  }
  if (leftMagnitude === 0 || rightMagnitude === 0) return null;
  return dot / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude));
}

function positiveInteger(value, fallback, name) {
  const parsed = Number(value ?? fallback);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new TypeError(`${name} must be a positive integer.`);
  }
  return parsed;
}

function queryTerms(question) {
  const terms = String(question)
    .toLocaleLowerCase('vi')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length > 1);
  return [...new Set(terms.length ? terms : [String(question).trim().toLocaleLowerCase('vi')])];
}

function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, '\\$&');
}

function matchedTermCount(content, terms) {
  const normalized = String(content || '').toLocaleLowerCase('vi');
  return terms.reduce((count, term) => count + (normalized.includes(term) ? 1 : 0), 0);
}

async function getAccessibleDocuments({ req, KbDocument, resolvePermissionScope }) {
  if (!req?.user?.id || !req.user.roleId) {
    throw new AppError('UNAUTHORIZED', 'Vui lòng đăng nhập', 401);
  }

  const rows = await KbDocument.findAll({
    attributes: ['id', 'requiredPermission', 'ownerUserId'],
    raw: true,
    logging: false,
  });
  const scopeCache = new Map();
  const getScope = async (code) => {
    if (!code) return null;
    if (req.permission?.code === code) return req.permission.scope;
    if (!scopeCache.has(code)) {
      scopeCache.set(code, await resolvePermissionScope(req.user.roleId, code));
    }
    return scopeCache.get(code);
  };

  const accessible = [];
  for (const row of rows.map(plain)) {
    const requiredPermission = row.requiredPermission ?? row.required_permission ?? null;
    const ownerUserId = row.ownerUserId ?? row.owner_user_id ?? null;
    const scope = requiredPermission ? await getScope(requiredPermission) : null;
    if (requiredPermission && !scope) continue;

    if (ownerUserId !== null && idKey(ownerUserId) !== idKey(req.user.id) && scope !== 'all') {
      continue;
    }
    accessible.push({ id: row.id, requiredPermission, ownerUserId });
  }

  return accessible;
}

function documentFromChunk(chunk) {
  const row = plain(chunk);
  const document = row.document || row.KbDocument || row.kbDocument || {};
  return {
    id: row.id,
    documentId: row.documentId ?? row.document_id ?? document.id,
    chunkIndex: Number(row.chunkIndex ?? row.chunk_index),
    content: row.content,
    embedding: parseEmbedding(row.embedding),
    title: document.title || '',
    requiredPermission: document.requiredPermission ?? document.required_permission ?? null,
    ownerUserId: document.ownerUserId ?? document.owner_user_id ?? null,
  };
}

async function loadAuthorizedChunks({ KbChunk, KbDocument, documentIds }) {
  if (documentIds.length === 0) return [];
  const rows = await KbChunk.findAll({
    where: {
      documentId: { [Op.in]: documentIds },
      embedding: { [Op.ne]: null },
    },
    include: [{
      model: KbDocument,
      as: 'document',
      attributes: ['id', 'title', 'requiredPermission', 'ownerUserId'],
      required: true,
    }],
    logging: false,
  });
  const allowedIds = new Set(documentIds.map(idKey));
  return rows
    .map(documentFromChunk)
    .filter((chunk) => allowedIds.has(idKey(chunk.documentId)) && chunk.embedding);
}

function cacheKeyForUser(req) {
  if (!req?.user?.id || !req.user.roleId) return null;
  return `${idKey(req.user.roleId)}:${idKey(req.user.id)}`;
}

async function getAuthorizedCorpus({ req, models, resolvePermissionScope }) {
  const key = cacheKeyForUser(req);
  const now = Date.now();
  if (key) {
    const cached = vectorCache.get(key);
    if (cached && cached.expiresAt > now) return cached;
    if (cached) vectorCache.delete(key);
  }

  const accessibleDocuments = await getAccessibleDocuments({
    req,
    KbDocument: models.KbDocument,
    resolvePermissionScope,
  });
  const documentIds = accessibleDocuments.map((document) => document.id);
  const chunks = await loadAuthorizedChunks({
    KbChunk: models.KbChunk,
    KbDocument: models.KbDocument,
    documentIds,
  });
  const corpus = { documentIds, chunks, expiresAt: now + VECTOR_CACHE_TTL_MS };
  if (key) vectorCache.set(key, corpus);
  return corpus;
}

function clearRetrieverCache() {
  vectorCache.clear();
}

function rankVector(chunks, queryVector, minimumSimilarity) {
  return chunks
    .map((chunk) => ({ chunk, similarity: cosineSimilarity(queryVector, chunk.embedding) }))
    .filter((item) => item.similarity !== null && item.similarity >= minimumSimilarity)
    .sort((left, right) => right.similarity - left.similarity || idKey(left.chunk.id).localeCompare(idKey(right.chunk.id)))
    .slice(0, VECTOR_CANDIDATE_LIMIT);
}

async function rankKeyword({ terms, KbChunk, KbDocument, documentIds }) {
  if (documentIds.length === 0 || terms.length === 0) return [];
  const conditions = terms.map((term) => ({
    content: { [Op.like]: `%${escapeLike(term)}%` },
  }));
  const rows = await KbChunk.findAll({
    where: {
      documentId: { [Op.in]: documentIds },
      embedding: { [Op.ne]: null },
      [Op.or]: conditions,
    },
    include: [{
      model: KbDocument,
      as: 'document',
      attributes: ['id', 'title', 'requiredPermission', 'ownerUserId'],
      required: true,
    }],
    limit: KEYWORD_SCAN_LIMIT,
    logging: false,
  });
  const allowedIds = new Set(documentIds.map(idKey));

  return rankKeywordChunks(rows
    .map(documentFromChunk)
    .filter((chunk) => allowedIds.has(idKey(chunk.documentId)) && chunk.embedding), terms);
}

function rankKeywordChunks(chunks, terms) {
  return chunks
    .map((chunk) => ({ chunk, matches: matchedTermCount(chunk.content, terms) }))
    .filter((item) => item.matches > 0)
    .sort((left, right) => right.matches - left.matches || idKey(left.chunk.id).localeCompare(idKey(right.chunk.id)))
    .slice(0, KEYWORD_CANDIDATE_LIMIT);
}

function reciprocalRankFusion(vectorResults, keywordResults, topK) {
  const fused = new Map();
  const addRanked = (ranked, getChunk) => {
    ranked.forEach((item, index) => {
      const chunk = getChunk(item);
      const key = idKey(chunk.id);
      const current = fused.get(key) || { chunk, score: 0, similarity: null };
      current.score += 1 / (RRF_CONSTANT + index + 1);
      if (item.similarity !== undefined && item.similarity !== null) current.similarity = item.similarity;
      fused.set(key, current);
    });
  };

  addRanked(vectorResults, (item) => item.chunk);
  addRanked(keywordResults, (item) => item.chunk);

  return [...fused.values()]
    .sort((left, right) => right.score - left.score
      || (right.similarity ?? -1) - (left.similarity ?? -1)
      || idKey(left.chunk.id).localeCompare(idKey(right.chunk.id)))
    .slice(0, topK)
    .map(({ chunk, score, similarity }) => ({
      documentId: chunk.documentId,
      title: chunk.title,
      chunkIndex: chunk.chunkIndex,
      content: chunk.content,
      score,
      similarity,
    }));
}

async function retrieve({
  question,
  req,
  models,
  provider = getProvider(),
  resolvePermissionScope = permissionCache.getScope,
  topK = process.env.RAG_TOP_K,
  minimumSimilarity = DEFAULT_MIN_SIMILARITY,
} = {}) {
  const normalizedQuestion = typeof question === 'string' ? question.trim() : '';
  if (!normalizedQuestion) throw new AppError('VALIDATION_ERROR', 'Câu hỏi không được để trống', 400);
  if (!models?.KbDocument || !models?.KbChunk) {
    throw new Error('KbDocument and KbChunk models must be loaded before retrieval.');
  }

  const limit = positiveInteger(topK, 5, 'RAG_TOP_K');
  const threshold = Number(minimumSimilarity ?? DEFAULT_MIN_SIMILARITY);
  if (!Number.isFinite(threshold) || threshold < -1 || threshold > 1) {
    throw new TypeError('RAG_MIN_SIMILARITY must be between -1 and 1.');
  }

  const { documentIds, chunks } = await getAuthorizedCorpus({ req, models, resolvePermissionScope });
  if (documentIds.length === 0 || chunks.length === 0) return { results: [], sources: [] };

  const vectors = await provider.embed([normalizedQuestion]);
  const queryVector = vectors?.[0];
  if (!Array.isArray(queryVector) || queryVector.length === 0 || queryVector.some((value) => !Number.isFinite(value))) {
    throw new Error('AI provider returned an invalid query embedding.');
  }
  if (!chunks.some((chunk) => chunk.embedding.length === queryVector.length)) {
    throw new Error('Query embedding dimensions do not match stored KB embeddings. Reindex with the configured embedding model.');
  }

  const vectorResults = rankVector(chunks, queryVector, threshold);
  const terms = queryTerms(normalizedQuestion);
  const keywordResults = await rankKeyword({
    terms,
    KbChunk: models.KbChunk,
    KbDocument: models.KbDocument,
    documentIds,
  });
  const results = reciprocalRankFusion(vectorResults, keywordResults, limit)
    .filter((result) => result.similarity !== null && result.similarity >= threshold);
  const sources = results.map(({ documentId, title, chunkIndex, score }) => ({
    documentId,
    title,
    chunkIndex,
    score,
  }));

  return { results, sources };
}

module.exports = {
  retrieve,
  cosineSimilarity,
  queryTerms,
  rankVector,
  rankKeywordChunks,
  escapeLike,
  reciprocalRankFusion,
  clearRetrieverCache,
  DEFAULT_MIN_SIMILARITY,
  VECTOR_CACHE_TTL_MS,
  VECTOR_CANDIDATE_LIMIT,
  KEYWORD_CANDIDATE_LIMIT,
};

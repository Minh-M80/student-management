const crypto = require('node:crypto');
const { Op } = require('sequelize');
const { getProvider } = require('../providers');
const { chunkDocument } = require('./chunker');
const { buildSourceDocuments } = require('./sources');

const EMBEDDING_BATCH_SIZE = 50;
const GENERATED_TYPES = new Set(['product', 'course', 'class', 'grade']);

function plain(row) {
  return row?.get ? row.get({ plain: true }) : row;
}

function hashContent(content) {
  return crypto.createHash('sha256').update(String(content), 'utf8').digest('hex');
}

function documentKey(sourceType, sourceId) {
  return `${sourceType}\u0000${sourceId}`;
}

function modelValues(document) {
  return {
    sourceType: document.sourceType,
    sourceId: document.sourceId,
    title: document.title,
    content: document.content,
    requiredPermission: document.requiredPermission ?? null,
    ownerUserId: document.ownerUserId ?? null,
  };
}

function sameValue(left, right) {
  if (left === null || left === undefined) return right === null || right === undefined;
  if (right === null || right === undefined) return false;
  return String(left) === String(right);
}

function validEmbedding(vector, targetDimensions = null) {
  if (!Array.isArray(vector) || vector.length === 0 || !vector.every(Number.isFinite)) {
    return false;
  }
  if (Number.isInteger(targetDimensions) && targetDimensions > 0 && vector.length !== targetDimensions) {
    return false;
  }
  return true;
}

async function buildChunkPlan(documents, chunksByDocument, { targetDimensions = null, forceReembed = false } = {}) {
  const plans = [];
  const embeddingWork = [];

  for (const document of documents) {
    const values = modelValues(document);
    const sourceContentHash = hashContent(values.content);
    const expectedChunks = chunkDocument(values);
    const existingChunks = document.model
      ? (chunksByDocument.get(String(document.model.id)) || [])
      : [];
    const existingByIndex = new Map(existingChunks.map((chunk) => [Number(chunk.chunkIndex), chunk]));
    const contentChanged = !document.model
      || hashContent(document.model.content) !== sourceContentHash;
    const chunkLayoutChanged = expectedChunks.length !== existingChunks.length
      || expectedChunks.some((content, index) => existingByIndex.get(index)?.content !== content);
    const rebuildAll = contentChanged || chunkLayoutChanged;
    const chunks = expectedChunks.map((content, index) => {
      const existing = existingByIndex.get(index);
      const preserveEmbedding = !forceReembed && !rebuildAll && validEmbedding(existing?.embedding, targetDimensions);
      const chunk = {
        chunkIndex: index,
        content,
        embedding: preserveEmbedding ? existing.embedding : null,
        existing,
      };
      if (!preserveEmbedding) embeddingWork.push({ document, chunk });
      return chunk;
    });

    plans.push({ document, values, chunks, rebuildAll });
  }

  return { plans, embeddingWork };
}

async function embedInBatches(work, provider) {
  for (let offset = 0; offset < work.length; offset += EMBEDDING_BATCH_SIZE) {
    const batch = work.slice(offset, offset + EMBEDDING_BATCH_SIZE);
    const vectors = await provider.embed(batch.map((item) => item.chunk.content));
    if (!Array.isArray(vectors) || vectors.length !== batch.length || vectors.some((vector) => !validEmbedding(vector))) {
      throw new Error('AI provider returned an invalid embedding batch.');
    }
    const dimensions = vectors[0]?.length;
    if (vectors.some((vector) => vector.length !== dimensions)) {
      throw new Error('AI provider returned embeddings with inconsistent dimensions.');
    }
    batch.forEach((item, index) => { item.chunk.embedding = vectors[index]; });
  }
}

async function persistPlan(plan, KbDocument, KbChunk, { targetDimensions = null, forceReembed = false } = {}) {
  const hasDocumentChanges = !plan.document.model || Object.entries(plan.values)
    .some(([key, value]) => !sameValue(plan.document.model[key], value));
  const hasChunkChanges = plan.rebuildAll
    || forceReembed
    || plan.chunks.some((chunk) => !chunk.existing || !validEmbedding(chunk.existing.embedding, targetDimensions));
  if (!hasDocumentChanges && !hasChunkChanges) return false;

  const sequelize = KbDocument.sequelize;
  const transaction = await sequelize.transaction({ logging: false });
  try {
    let documentModel = plan.document.model;
    if (documentModel && hasDocumentChanges) {
      await documentModel.update(plan.values, { transaction, logging: false });
    } else if (!documentModel) {
      documentModel = await KbDocument.create(plan.values, { transaction, logging: false });
    }

    if (plan.rebuildAll) {
      await KbChunk.destroy({
        where: { documentId: documentModel.id },
        transaction,
        logging: false,
      });
      if (plan.chunks.length) {
        await KbChunk.bulkCreate(plan.chunks.map((chunk) => ({
          documentId: documentModel.id,
          chunkIndex: chunk.chunkIndex,
          content: chunk.content,
          embedding: chunk.embedding,
        })), { transaction, logging: false });
      }
    } else {
      for (const chunk of plan.chunks) {
        if (!chunk.existing) {
          await KbChunk.create({
            documentId: documentModel.id,
            chunkIndex: chunk.chunkIndex,
            content: chunk.content,
            embedding: chunk.embedding,
          }, { transaction, logging: false });
        } else if (forceReembed || !validEmbedding(chunk.existing.embedding, targetDimensions)) {
          await chunk.existing.update({ embedding: chunk.embedding }, { transaction, logging: false });
        }
      }
    }

    await transaction.commit();
    return true;
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function ingestKnowledgeBase(models, provider = getProvider(), options = {}) {
  const { KbDocument, KbChunk } = models;
  if (!KbDocument || !KbChunk) throw new Error('KbDocument and KbChunk models must be loaded before ingest.');
  const { targetDimensions = null, forceReembed = false } = options || {};

  const { documents: sourceDocuments, managedTypes } = await buildSourceDocuments(models);
  const existingModels = await KbDocument.findAll({ logging: false });
  const existingByKey = new Map();
  const activeDocuments = existingModels.map((model) => {
    const document = plain(model);
    const state = {
      model,
      sourceType: document.sourceType,
      sourceId: document.sourceId,
      title: document.title,
      content: document.content,
      requiredPermission: document.requiredPermission,
      ownerUserId: document.ownerUserId,
    };
    if (state.sourceId !== null && state.sourceId !== undefined) {
      existingByKey.set(documentKey(state.sourceType, String(state.sourceId)), state);
    }
    return state;
  });

  const sourceKeys = new Set();
  for (const source of sourceDocuments) {
    if (source.sourceId === null || source.sourceId === undefined) continue;
    const key = documentKey(source.sourceType, String(source.sourceId));
    sourceKeys.add(key);
    const existing = existingByKey.get(key);
    if (existing) Object.assign(existing, source, { sourceId: String(source.sourceId), source: true });
    else activeDocuments.push({ ...source, sourceId: String(source.sourceId), model: null, source: true });
  }

  const staleDocuments = existingModels.filter((model) => {
    const type = model.sourceType;
    if (!managedTypes.includes(type) || !GENERATED_TYPES.has(type) || model.sourceId === null) return false;
    return !sourceKeys.has(documentKey(type, String(model.sourceId)));
  });
  const documentIds = activeDocuments
    .filter((document) => document.model)
    .map((document) => document.model.id);
  const existingChunks = documentIds.length
    ? await KbChunk.findAll({
        where: { documentId: { [Op.in]: documentIds } },
        order: [['documentId', 'ASC'], ['chunkIndex', 'ASC']],
        logging: false,
      })
    : [];
  const chunksByDocument = new Map();
  for (const chunk of existingChunks) {
    const key = String(chunk.documentId);
    const list = chunksByDocument.get(key) || [];
    list.push(chunk);
    chunksByDocument.set(key, list);
  }

  const { plans, embeddingWork } = await buildChunkPlan(activeDocuments, chunksByDocument, {
    targetDimensions,
    forceReembed,
  });
  await embedInBatches(embeddingWork, provider);

  let updatedDocuments = 0;
  for (const plan of plans) {
    if (await persistPlan(plan, KbDocument, KbChunk, { targetDimensions, forceReembed })) updatedDocuments += 1;
  }

  let deletedDocuments = 0;
  for (const model of staleDocuments) {
    await model.destroy({ logging: false });
    deletedDocuments += 1;
  }

  return {
    documents: activeDocuments.length,
    chunks: plans.reduce((total, plan) => total + plan.chunks.length, 0),
    embeddedChunks: embeddingWork.length,
    updatedDocuments,
    deletedDocuments,
  };
}

async function runCli() {
  const { sequelize } = require('../../../core/db');
  const { loadModules } = require('../../../core/loader');

  try {
    await sequelize.authenticate();
    await loadModules({ use() {} });
    const summary = await ingestKnowledgeBase(sequelize.models);
    console.log(JSON.stringify(summary));
  } finally {
    await sequelize.close();
  }
}

if (require.main === module) {
  runCli().catch((error) => {
    console.error(`Knowledge base ingest failed (${error.name || 'Error'}).`);
    process.exitCode = 1;
  });
}

module.exports = { ingestKnowledgeBase, runCli, hashContent, EMBEDDING_BATCH_SIZE };

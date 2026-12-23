const { getMeiliClient } = require('../meili/client');
const redisCache = require('../../../core/services/redisCache');
const { fetchDocuments, normalizeIds } = require('./documents');

const MAX_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 250;
const entityIndexes = {
  product: 'products',
  student: 'students',
  course: 'courses',
  teacher: 'teachers',
  class: 'classes',
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assertTaskSucceeded(task, operation) {
  if (task?.status === 'succeeded') return;

  const reason = task?.error?.message || task?.error?.code || task?.status || 'unknown task status';
  throw new Error(`Meilisearch failed to ${operation}: ${reason}`);
}

async function waitForTask(taskPromise, operation) {
  const task = await taskPromise.waitTask();
  assertTaskSucceeded(task, operation);
}

async function syncEvent({ models, event, client }) {
  const indexUid = entityIndexes[event?.entity];
  if (!indexUid) return;

  const ids = normalizeIds(event.ids);
  if (ids.length === 0) return;

  const meili = client || (await getMeiliClient());
  const index = meili.index(indexUid);
  if (event.action === 'deleted') {
    await waitForTask(index.deleteDocuments(ids), `delete ${event.entity} documents`);
    return;
  }

  if (event.action !== 'created' && event.action !== 'updated') return;

  const documents = await fetchDocuments(event.entity, models, { ids });
  if (documents.length === 0) return;

  await waitForTask(index.addDocuments(documents), `upsert ${event.entity} documents`);
}

async function syncEventWithRetry(context, logger) {
  const { event } = context;
  const indexUid = entityIndexes[event?.entity];
  if (!indexUid) return;

  const ids = normalizeIds(event.ids);
  if (ids.length === 0) {
    logger.warn(`[search] Ignored ${event.entity}.${event.action} event without valid record IDs.`);
    return;
  }

  const chunks = [];
  for (let offset = 0; offset < ids.length; offset += 1000) {
    chunks.push(ids.slice(offset, offset + 1000));
  }

  for (const idChunk of chunks) {
    const chunkContext = { ...context, event: { ...event, ids: idChunk } };
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      try {
        await syncEvent(chunkContext);
        break;
      } catch (error) {
        logger.error(
          `[search] Sync ${event.entity}.${event.action} failed (attempt ${attempt}/${MAX_ATTEMPTS}): ${error.message}`,
        );
        if (attempt === MAX_ATTEMPTS) break;
        await sleep(RETRY_BASE_DELAY_MS * 2 ** (attempt - 1));
      }
    }
  }
}

function registerSyncListener({ models, eventBus, logger = console }) {
  if (!models || !eventBus || typeof eventBus.on !== 'function') {
    throw new TypeError('registerSyncListener requires models and an event bus.');
  }

  const context = { models };
  let queue = Promise.resolve();
  const listener = (event) => {
    queue = queue
      .then(async () => {
        await syncEventWithRetry({ ...context, event }, logger);
        const affectedCaches = {
          product: ['products', 'search-global'],
          student: ['search-global'],
          course: ['search-global', 'search-suggest'],
          teacher: ['search-global'],
          class: ['search-global'],
        }[event?.entity] || [];
        await Promise.all(affectedCaches.map((namespace) => redisCache.invalidateNamespace(namespace)));
      })
      .catch((error) => {
        logger.error(`[search] Could not process entity.changed event: ${error.message}`);
      });
  };

  eventBus.on('entity.changed', listener);
  return () => {
    if (typeof eventBus.off === 'function') eventBus.off('entity.changed', listener);
    else eventBus.removeListener('entity.changed', listener);
  };
}

module.exports = {
  registerSyncListener,
};

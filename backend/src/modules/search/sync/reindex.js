const path = require('node:path');

require('dotenv').config({ path: path.resolve(__dirname, '../../../../.env') });

const express = require('express');
const { getMeiliClient } = require('../meili/client');
const { indexDefinitions } = require('../meili/indexes');
const { fetchDocuments } = require('./documents');

const BATCH_SIZE = 1000;
const indexEntities = {
  products: 'product',
  students: 'student',
  courses: 'course',
  teachers: 'teacher',
  users: 'user',
  classes: 'class',
};

function assertTaskSucceeded(task, operation) {
  if (task?.status === 'succeeded') return;

  const reason = task?.error?.message || task?.error?.code || task?.status || 'unknown task status';
  throw new Error(`Meilisearch failed to ${operation}: ${reason}`);
}

async function reindexAll({ models, client, batchSize = BATCH_SIZE }) {
  if (!models) throw new TypeError('reindexAll requires the loaded Sequelize models.');
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > BATCH_SIZE) {
    throw new RangeError(`batchSize must be an integer between 1 and ${BATCH_SIZE}.`);
  }

  const meili = client || (await getMeiliClient());
  const stats = [];

  for (const [indexUid, definition] of Object.entries(indexDefinitions)) {
    const entity = indexEntities[indexUid];
    const index = meili.index(indexUid);
    let afterId = 0;
    let documentCount = 0;

    while (true) {
      const documents = await fetchDocuments(entity, models, { afterId, limit: batchSize });
      if (documents.length === 0) break;

      const task = await index.addDocuments(documents).waitTask();
      assertTaskSucceeded(task, `index ${entity} batch`);

      documentCount += documents.length;
      afterId = Number(documents[documents.length - 1][definition.primaryKey]);
      if (documents.length < batchSize) break;
    }

    stats.push({ index: indexUid, documents: documentCount });
  }

  return stats;
}

async function runReindexCommand() {
  const { connect, sequelize } = require('../../../core/db');
  const { loadModules } = require('../../../core/loader');

  try {
    await connect();
    const { models } = await loadModules(express());
    const stats = await reindexAll({ models });

    for (const { index, documents } of stats) {
      console.log(`${index}: ${documents} documents indexed`);
    }
  } catch (error) {
    console.error(`Search reindex failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

if (require.main === module) {
  runReindexCommand().catch((error) => {
    console.error(`Search reindex failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  BATCH_SIZE,
  reindexAll,
};

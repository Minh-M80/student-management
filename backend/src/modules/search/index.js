const { isHealthy } = require('./meili/client');
const router = require('./routes');
const service = require('./service');
const { registerSyncListener } = require('./sync/listener');

async function init({ models, eventBus }) {
  service.setModels(models);
  registerSyncListener({ models, eventBus });

  if (!(await isHealthy())) {
    console.warn('[search] Meilisearch is unavailable; continuing backend startup.');
  }
}

module.exports = {
  basePath: '/search',
  router,
  init,
};

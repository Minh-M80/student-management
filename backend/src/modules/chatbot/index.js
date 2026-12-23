const service = require('./service');

module.exports = {
  basePath: '/chatbot',
  router: require('./routes'),
  init: async ({ models, eventBus }) => service.initialize({ models, eventBus }),
};

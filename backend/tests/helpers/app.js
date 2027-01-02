const app = require('../../src/app');
const { connect, sequelize } = require('../../src/core/db');

let initialized = false;

async function setupTestApp() {
  await connect();
  if (!initialized) {
    await app.initialize();
    initialized = true;
  }
  return { app, sequelize, models: sequelize.models };
}

async function teardownTestApp() {
  await sequelize.close();
}

module.exports = {
  setupTestApp,
  teardownTestApp,
};

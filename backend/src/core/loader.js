const fs = require('node:fs');
const path = require('node:path');
const { DataTypes } = require('sequelize');
const { sequelize } = require('./db');
const { eventBus } = require('./events');

const modulesDirectory = path.resolve(__dirname, '../modules');

async function loadModules(app) {
  const models = {};
  const moduleDirectories = fs.existsSync(modulesDirectory)
    ? fs.readdirSync(modulesDirectory, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort()
    : [];

  for (const moduleName of moduleDirectories) {
    const modelDirectory = path.join(modulesDirectory, moduleName, 'models');
    if (!fs.existsSync(modelDirectory)) continue;

    const modelFiles = fs.readdirSync(modelDirectory)
      .filter((file) => file.endsWith('.js'))
      .sort();
    for (const file of modelFiles) {
      const createModel = require(path.join(modelDirectory, file));
      if (typeof createModel !== 'function') {
        throw new TypeError(moduleName + '/models/' + file + ' must export a model factory function.');
      }

      const model = createModel(sequelize, DataTypes);
      if (!model || !model.name) {
        throw new TypeError(moduleName + '/models/' + file + ' did not return a Sequelize model.');
      }
      if (models[model.name]) {
        throw new Error('Duplicate model name "' + model.name + '" in module ' + moduleName + '.');
      }
      models[model.name] = model;
    }
  }

  for (const model of Object.values(models)) {
    if (typeof model.associate === 'function') model.associate(models);
  }

  const loadedModules = [];
  for (const moduleName of moduleDirectories) {
    const entryFile = path.join(modulesDirectory, moduleName, 'index.js');
    if (!fs.existsSync(entryFile)) continue;

    const definition = require(entryFile);
    const basePath = definition.basePath;
    if (typeof basePath !== 'string' || !basePath.startsWith('/')) {
      throw new TypeError(moduleName + '/index.js must export a basePath beginning with "/".');
    }
    if (definition.router) app.use('/api' + basePath, definition.router);
    if (typeof definition.init === 'function') {
      await definition.init({ models, eventBus });
    }
    loadedModules.push(moduleName);
  }

  console.log('Modules loaded: ' + (loadedModules.length ? loadedModules.join(', ') : '(none)'));
  return { models, loadedModules };
}

module.exports = { loadModules };

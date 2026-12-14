const { Sequelize } = require('sequelize');
const config = require('../config');

const sequelize = new Sequelize(config.db.name, config.db.user, config.db.password, {
  host: config.db.host,
  port: config.db.port,
  dialect: 'mysql',
  timezone: '+07:00',
  define: {
    timestamps: false,
    underscored: false,
  },
  logging: config.nodeEnv === 'development' ? console.log : false,
  retry: { max: 2 },
});

async function connect() {
  try {
    await sequelize.authenticate();
    console.log('DB connected');
  } catch (error) {
    throw new Error(
      `Unable to connect to MySQL at ${config.db.host}:${config.db.port}/${config.db.name}. ` +
        'Check that MySQL is running and DB_HOST, DB_PORT, DB_NAME, DB_USER, and DB_PASSWORD in backend/.env are correct.',
      { cause: error },
    );
  }
}

module.exports = { sequelize, connect };

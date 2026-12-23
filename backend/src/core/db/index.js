const { Sequelize } = require('sequelize');
const config = require('../config');

const sequelize = new Sequelize(config.db.name, config.db.user, config.db.password, {
  host: config.db.host,
  port: config.db.port,
  dialect: 'mysql',
  // MySQL 8 caching_sha2_password can request its RSA key on local development connections.
  // Remote database connections must use TLS or a separately trusted server public key.
  dialectOptions: {
    allowPublicKeyRetrieval: ['localhost', '127.0.0.1', '::1'].includes(config.db.host),
  },
  timezone: '+07:00',
  define: {
    timestamps: false,
    underscored: false,
  },
  logging: config.nodeEnv === 'development' ? console.log : false,
  retry: { max: 2 },
  pool: {
    max: config.db.poolMax,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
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

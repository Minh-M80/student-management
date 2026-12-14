const config = require('./core/config');
const { connect } = require('./core/db');
const app = require('./app');

async function start() {
  await connect();
  await app.initialize();
  app.listen(config.port, () => {
    console.log(`Backend listening at http://localhost:${config.port}`);
  });
}

start().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

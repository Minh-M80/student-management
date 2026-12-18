const path = require('node:path');

require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const { applySettings } = require('./meili/indexes');

async function main() {
  const indexes = await applySettings();
  console.log(`Meilisearch indexes configured: ${indexes.join(', ')}`);
}

main().catch((error) => {
  console.error(`Meilisearch setup failed: ${error.message}`);
  process.exitCode = 1;
});

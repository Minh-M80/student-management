const path = require('node:path');
const dotenv = require('dotenv');

if (process.env.NODE_ENV !== 'test') {
  throw new Error(`Tests must run with NODE_ENV=test (current: "${process.env.NODE_ENV || ''}").`);
}

dotenv.config({ path: path.resolve(__dirname, '../.env.test') });

const dbName = process.env.DB_NAME?.trim() || '';
if (!dbName.endsWith('_test')) {
  throw new Error(
    `Unsafe test database configuration: DB_NAME="${dbName}". Test runs must use a database name ending with "_test".`,
  );
}

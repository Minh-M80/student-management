const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const config = require('../../src/core/config');

function assertSafeTestDatabase(dbName) {
  if (config.nodeEnv !== 'test') {
    throw new Error(`Refusing to initialize test database when NODE_ENV="${config.nodeEnv}".`);
  }
  if (!dbName || !dbName.endsWith('_test')) {
    throw new Error(
      `Unsafe test database "${dbName}". DB_NAME must end with "_test" before running SQL initialization.`,
    );
  }
}

function sanitizeSchemaSql(rawSql, targetDbName) {
  const hasUseNonTestDb = /^\s*USE\s+`?([a-zA-Z0-9_]+)`?\s*;/im.exec(rawSql);
  if (hasUseNonTestDb && hasUseNonTestDb[1] !== targetDbName) {
    console.warn(
      `[init-test-db] Stripped "USE ${hasUseNonTestDb[1]};" from base SQL so only "${targetDbName}" is modified.`,
    );
  }

  return rawSql
    .replace(/^\s*CREATE\s+DATABASE\b[\s\S]*?;\s*$/gim, '')
    .replace(/^\s*USE\s+`?[a-zA-Z0-9_]+`?\s*;\s*$/gim, '');
}

function assertMigrationSafe(sql, filename, targetDbName) {
  const useMatch = /^\s*USE\s+`?([a-zA-Z0-9_]+)`?\s*;/im.exec(sql);
  if (useMatch && useMatch[1] !== targetDbName) {
    throw new Error(
      `Migration ${filename} contains "USE ${useMatch[1]}" which targets a non-test database.`,
    );
  }
}

async function initTestDatabase() {
  const targetDbName = config.db.name;
  assertSafeTestDatabase(targetDbName);

  const rootDir = path.resolve(__dirname, '../../..');
  const schemaPath = path.join(rootDir, 'database', 'student_management.sql');
  const migrationsDir = path.join(rootDir, 'database', 'migrations');

  const rawSchemaSql = fs.readFileSync(schemaPath, 'utf8');
  const safeSchemaSql = sanitizeSchemaSql(rawSchemaSql, targetDbName);

  const baseConnection = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    charset: 'utf8mb4',
    multipleStatements: true,
  });

  try {
    await baseConnection.query(
      `CREATE DATABASE IF NOT EXISTS \`${targetDbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
    );
  } finally {
    await baseConnection.end();
  }

  const dbConnection = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: targetDbName,
    charset: 'utf8mb4',
    multipleStatements: true,
  });

  try {
    await dbConnection.query(safeSchemaSql);
    console.log(`[init-test-db] Loaded base schema into "${targetDbName}".`);

    if (fs.existsSync(migrationsDir)) {
      const migrationFiles = fs
        .readdirSync(migrationsDir)
        .filter((file) => file.endsWith('.sql'))
        .sort();

      for (const file of migrationFiles) {
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        assertMigrationSafe(sql, file, targetDbName);
        await dbConnection.query(sql);
        console.log(`[init-test-db] Applied migration: ${file}`);
      }
    }
  } finally {
    await dbConnection.end();
  }
}

if (require.main === module) {
  initTestDatabase()
    .then(() => {
      console.log('[init-test-db] Done.');
    })
    .catch((error) => {
      console.error('[init-test-db] Failed:', error?.message || error?.code || error);
      process.exitCode = 1;
    });
}

module.exports = {
  assertSafeTestDatabase,
  sanitizeSchemaSql,
  initTestDatabase,
};

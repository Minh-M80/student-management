const path = require('node:path');
const dotenv = require('dotenv');

const nodeEnv = process.env.NODE_ENV || 'development';
const envFile = nodeEnv === 'test' ? '.env.test' : '.env';
dotenv.config({ path: path.resolve(__dirname, '../../../', envFile) });

const resolvedDbName = process.env.DB_NAME?.trim() || 'student_management';
if (nodeEnv === 'test' && !resolvedDbName.endsWith('_test')) {
  throw new Error(
    `Unsafe test database configuration: DB_NAME="${resolvedDbName}". When NODE_ENV=test, DB_NAME must end with "_test".`,
  );
}

const dataEncryptionKey = required('DATA_ENCRYPTION_KEY');
const decodedEncryptionKey = Buffer.from(dataEncryptionKey, 'base64');
if (decodedEncryptionKey.length !== 32 || decodedEncryptionKey.toString('base64') !== dataEncryptionKey) {
  throw new Error('DATA_ENCRYPTION_KEY must be a canonical base64 encoding of exactly 32 bytes.');
}

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}. Copy backend/.env.example to backend/.env and set it.`);
  }
  return value;
}

function number(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return value;
}

const config = {
  port: number('PORT', 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: number('DB_PORT', 3306),
    name: process.env.DB_NAME || 'student_management',
    user: process.env.DB_USER || 'root',
    // An empty password is valid for local MySQL installations.
    password: process.env.DB_PASSWORD || '',
    poolMax: number('DB_POOL_MAX', 10),
  },
  redis: {
    url: process.env.REDIS_URL || '',
  },
  jwt: {
    accessSecret: required('JWT_ACCESS_SECRET'),
    refreshSecret: process.env.JWT_REFRESH_SECRET || '',
    accessExpires: process.env.JWT_ACCESS_EXPIRES || '15m',
    refreshExpires: process.env.JWT_REFRESH_EXPIRES || '7d',
  },
  dataEncryptionKey,
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  uploadDir: path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads'),
};

module.exports = config;

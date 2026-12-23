const crypto = require('node:crypto');
const { withRedis } = require('./redisClient');

const KEY_PREFIX = 'student-management:cache:';
const FALLBACK_TTL_MS = 30 * 1000;
const localCache = new Map();
const localVersions = new Map();
const pending = new Map();

function serializedKey(value) {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

async function getOrSet(namespace, keyParts, ttlSeconds, loader) {
  const keyHash = serializedKey(keyParts);
  const localKey = `${namespace}:${keyHash}`;
  const localEntry = localCache.get(localKey);
  if (localEntry && localEntry.expiresAt > Date.now()) return localEntry.value;
  if (localEntry) localCache.delete(localKey);

  const versionResult = await withRedis(async (client) => ({
    value: await client.get(`${KEY_PREFIX}${namespace}:version`),
  }));
  let redisAvailable = versionResult !== null;
  const version = versionResult?.value;
  const redisKey = `${KEY_PREFIX}${namespace}:${version ?? localVersions.get(namespace) ?? 0}:${keyHash}`;
  if (redisAvailable) {
    const cachedResult = await withRedis(async (client) => ({ value: await client.get(redisKey) }));
    if (cachedResult === null) redisAvailable = false;
    const serialized = cachedResult?.value;
    if (serialized !== null && serialized !== undefined) {
      try {
        return JSON.parse(serialized);
      } catch (_error) {
        // Ignore malformed cache data and rebuild it from the source.
      }
    }
  }

  if (pending.has(localKey)) return pending.get(localKey);
  const request = (async () => {
    const value = await loader();
    if (redisAvailable) {
      const stored = await withRedis((client) => client.set(redisKey, JSON.stringify(value), { EX: ttlSeconds }));
      if (stored === null) localCache.set(localKey, { value, expiresAt: Date.now() + FALLBACK_TTL_MS });
    }
    if (!redisAvailable) {
      localCache.set(localKey, { value, expiresAt: Date.now() + FALLBACK_TTL_MS });
    }
    return value;
  })();
  pending.set(localKey, request);
  try {
    return await request;
  } finally {
    pending.delete(localKey);
  }
}

async function invalidateNamespace(namespace) {
  const version = await withRedis((client) => client.incr(`${KEY_PREFIX}${namespace}:version`));
  if (version === null) localVersions.set(namespace, (localVersions.get(namespace) || 0) + 1);
  for (const key of localCache.keys()) {
    if (key.startsWith(`${namespace}:`)) localCache.delete(key);
  }
}

module.exports = { getOrSet, invalidateNamespace };

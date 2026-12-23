const { sequelize } = require('../db');
const { withRedis } = require('./redisClient');

const CACHE_TTL_SECONDS = 5 * 60;
const CACHE_TTL_MS = CACHE_TTL_SECONDS * 1000;
const CACHE_PREFIX = 'student-management:permissions:role:';
const cache = new Map();

function fromSerialized(value) {
  if (!value) return null;
  try {
    const rows = JSON.parse(value);
    return Array.isArray(rows) ? new Map(rows) : null;
  } catch (_error) {
    return null;
  }
}

async function getPermissions(roleId) {
  const key = Number(roleId);
  const now = Date.now();
  const entry = cache.get(key);
  if (entry && entry.expiresAt > now) return entry.permissions;
  if (entry) cache.delete(key);

  const redisPermissions = fromSerialized(await withRedis((client) => client.get(`${CACHE_PREFIX}${key}`)));
  if (redisPermissions) {
    cache.set(key, { permissions: redisPermissions, expiresAt: now + CACHE_TTL_MS });
    return redisPermissions;
  }

  const { Role, Permission } = sequelize.models;
  if (!Role || !Permission) {
    throw new Error('Role and Permission models must be loaded before checking permissions.');
  }

  const role = await Role.findByPk(key, {
    attributes: ['id'],
    include: [
      {
        model: Permission,
        as: 'permissions',
        attributes: ['code'],
        through: { attributes: ['scope'] },
      },
    ],
  });
  const permissions = new Map(
    (role?.permissions || []).map((permission) => [
      permission.code,
      permission.RolePermission.scope,
    ]),
  );
  cache.set(key, { permissions, expiresAt: now + CACHE_TTL_MS });
  await withRedis((client) => client.set(`${CACHE_PREFIX}${key}`, JSON.stringify([...permissions]), { EX: CACHE_TTL_SECONDS }));
  return permissions;
}

async function getScope(roleId, code) {
  const permissions = await getPermissions(roleId);
  return permissions.get(code) || null;
}

function invalidate(roleId) {
  if (roleId === undefined || roleId === null) return false;
  const key = Number(roleId);
  const deleted = cache.delete(key);
  void withRedis((client) => client.del(`${CACHE_PREFIX}${key}`));
  return deleted;
}

function clear() {
  cache.clear();
}

module.exports = { getPermissions, getScope, invalidate, clear, CACHE_TTL_MS };

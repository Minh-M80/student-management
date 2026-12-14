const { sequelize } = require('../db');

const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map();

async function getPermissions(roleId) {
  const key = Number(roleId);
  const now = Date.now();
  const entry = cache.get(key);
  if (entry && entry.expiresAt > now) return entry.permissions;
  if (entry) cache.delete(key);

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
  return permissions;
}

async function getScope(roleId, code) {
  const permissions = await getPermissions(roleId);
  return permissions.get(code) || null;
}

function invalidate(roleId) {
  if (roleId === undefined || roleId === null) return false;
  return cache.delete(Number(roleId));
}

function clear() {
  cache.clear();
}

module.exports = { getPermissions, getScope, invalidate, clear, CACHE_TTL_MS };

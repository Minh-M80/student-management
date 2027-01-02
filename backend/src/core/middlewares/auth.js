const jwt = require('jsonwebtoken');
const config = require('../config');
const AppError = require('../utils/AppError');
const permissionCache = require('../services/permissionCache');

function authenticate(req, res, next) {
  const authorization = req.get('authorization') || '';
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return next(new AppError('UNAUTHORIZED', 'Vui lòng đăng nhập', 401));
  }

  let claims;
  try {
    claims = jwt.verify(match[1], config.jwt.accessSecret, { algorithms: ['HS256'] });
  } catch (_error) {
    return next(new AppError('UNAUTHORIZED', 'Access token không hợp lệ hoặc đã hết hạn', 401));
  }

  const id = Number(claims.sub);
  const tokenRoleId = Number(claims.roleId);
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(tokenRoleId) || tokenRoleId <= 0) {
    return next(new AppError('UNAUTHORIZED', 'Access token không hợp lệ', 401));
  }

  const { User, Role } = require('../db').sequelize.models;
  if (!User || !Role) {
    return next(new Error('User and Role models have not been loaded.'));
  }

  return User.findByPk(id, {
    attributes: ['id', 'roleId', 'status'],
    include: [{ model: Role, as: 'role', attributes: ['level'] }],
  })
    .then((user) => {
      if (!user || user.roleId !== tokenRoleId || !user.role) {
        throw new AppError('UNAUTHORIZED', 'Phiên đăng nhập không còn hợp lệ', 401);
      }
      if (user.status !== 'active') {
        throw new AppError('FORBIDDEN', 'Tài khoản đã bị khóa', 403);
      }

      req.user = {
        id: user.id,
        roleId: user.roleId,
        roleLevel: user.role.level,
      };
      req.auth = {
        id: user.id,
        roleId: user.roleId,
        sessionHash: typeof claims.sid === 'string' ? claims.sid : null,
      };
      return next();
    })
    .catch(next);
}

async function can(req, code) {
  if (!req?.user?.roleId || !code) return false;
  const scope = await permissionCache.getScope(req.user.roleId, code);
  return Boolean(scope);
}

function requirePermission(code, { allowOwn = true } = {}) {
  return async function permissionMiddleware(req, res, next) {
    try {
      if (!req.user?.roleId) {
        throw new AppError('UNAUTHORIZED', 'Vui lòng đăng nhập', 401);
      }

      const scope = await permissionCache.getScope(req.user.roleId, code);
      if (!scope || (scope === 'own' && !allowOwn)) {
        throw new AppError('FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này', 403);
      }

      req.permission = { code, scope };
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

function requireAnyPermission(codes, { allowOwn = true } = {}) {
  if (!Array.isArray(codes) || codes.length === 0) {
    throw new TypeError('requireAnyPermission requires at least one permission code.');
  }

  return async function anyPermissionMiddleware(req, res, next) {
    try {
      if (!req.user?.roleId) {
        throw new AppError('UNAUTHORIZED', 'Vui lòng đăng nhập', 401);
      }

      const permissions = await permissionCache.getPermissions(req.user.roleId);
      const matchedCode = codes.find((code) => {
        const scope = permissions.get(code);
        return scope && (scope === 'all' || allowOwn);
      });
      if (!matchedCode) {
        throw new AppError('FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này', 403);
      }

      req.permission = { code: matchedCode, scope: permissions.get(matchedCode) };
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = { authenticate, requirePermission, requireAnyPermission, can };

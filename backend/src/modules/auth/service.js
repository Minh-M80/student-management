const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');
const config = require('../../core/config');
const { sequelize } = require('../../core/db');
const AppError = require('../../core/utils/AppError');
const { decryptValue, encryptValue } = require('../../core/utils/fieldEncryption');
const { generateSecret, provisioningUri, verifyTotpCode } = require('./totp');

function getModels() {
  const { User, Role, Permission, RefreshToken, AuditLog } = sequelize.models;
  if (!User || !Role || !Permission || !RefreshToken || !AuditLog) {
    throw new Error('Auth models are not loaded. Ensure app.initialize() ran before serving requests.');
  }
  return { User, Role, Permission, RefreshToken, AuditLog };
}

function ensureSecrets() {
  if (!config.jwt.accessSecret || !config.jwt.refreshSecret) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set in backend/.env.');
  }
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function durationInMilliseconds(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value * 1000;
  const match = String(value).match(/^(\d+)(s|m|h|d)$/i);
  if (!match) throw new Error('JWT_REFRESH_EXPIRES must use a duration such as 15m or 7d.');
  const units = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return Number(match[1]) * units[match[2].toLowerCase()];
}

function createRefreshToken() {
  const token = crypto.randomBytes(48).toString('base64url');
  return { token, tokenHash: hashToken(token) };
}

function toPublicUser(user) {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    avatar: user.avatar,
    twoFactorEnabled: Boolean(user.twoFactorEnabled),
    role: user.role
      ? {
          code: user.role.code,
          name: user.role.name,
          level: user.role.level,
        }
      : null,
    permissions: (user.role?.permissions || []).map((permission) => ({
      code: permission.code,
      scope: permission.RolePermission.scope,
    })),
  };
}

function issueAccessToken(user, sessionHash) {
  ensureSecrets();
  return jwt.sign(
    { roleId: user.roleId, sid: sessionHash },
    config.jwt.accessSecret,
    {
      subject: String(user.id),
      expiresIn: config.jwt.accessExpires,
    },
  );
}

async function writeAuditLog(
  { userId, action, resource = 'auth', resourceId = null, detail = null },
  transaction,
) {
  const { AuditLog } = getModels();
  return AuditLog.create(
    { userId, action, resource, resourceId: resourceId === null ? null : String(resourceId), detail },
    { transaction },
  );
}

function userWithRoleOptions() {
  const { Role, Permission } = getModels();
  return {
    include: [
      {
        model: Role,
        as: 'role',
        attributes: ['id', 'code', 'name', 'level'],
        include: [
          {
            model: Permission,
            as: 'permissions',
            attributes: ['id', 'code', 'resource', 'action'],
            through: { attributes: ['scope'] },
          },
        ],
      },
    ],
  };
}

async function login({ username, password, totpCode }) {
  const { User, RefreshToken } = getModels();
  ensureSecrets();
  const user = await User.findOne({
    where: { username },
    ...userWithRoleOptions(),
  });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError('UNAUTHORIZED', 'Tên đăng nhập hoặc mật khẩu không đúng', 401);
  }
  if (user.status !== 'active') {
    throw new AppError('FORBIDDEN', 'Tài khoản đã bị khóa', 403);
  }
  if (user.twoFactorEnabled) {
    const secret = decryptValue(user.twoFactorSecretEncrypted, 'users.two_factor_secret');
    if (!secret || !verifyTotpCode(secret, totpCode)) {
      throw new AppError('UNAUTHORIZED', 'Mã xác thực hai bước không đúng', 401);
    }
  }

  const { token: refreshToken, tokenHash } = createRefreshToken();
  const accessToken = issueAccessToken(user, tokenHash);
  const expiresAt = new Date(Date.now() + durationInMilliseconds(config.jwt.refreshExpires));

  await sequelize.transaction(async (transaction) => {
    user.lastLoginAt = new Date();
    await user.save({ transaction, fields: ['lastLoginAt'] });
    await RefreshToken.create(
      { userId: user.id, tokenHash, expiresAt, revoked: false },
      { transaction },
    );
    await writeAuditLog(
      {
        userId: user.id,
        action: 'login',
        resourceId: user.id,
        detail: { username: user.username },
      },
      transaction,
    );
  });

  return { user: toPublicUser(user), accessToken, refreshToken };
}

async function refresh({ refreshToken }) {
  const { User, RefreshToken } = getModels();
  ensureSecrets();
  const currentHash = hashToken(refreshToken);
  const outcome = await sequelize.transaction(async (transaction) => {
    const current = await RefreshToken.findOne({
      where: { tokenHash: currentHash },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!current) return { error: 'invalid' };

    if (current.revoked) {
      await RefreshToken.update(
        { revoked: true },
        { where: { userId: current.userId }, transaction },
      );
      return { error: 'reuse', userId: current.userId };
    }

    if (new Date(current.expiresAt).getTime() <= Date.now()) {
      current.revoked = true;
      await current.save({ transaction, fields: ['revoked'] });
      return { error: 'expired' };
    }

    const user = await User.findByPk(current.userId, { transaction });
    if (!user || user.status !== 'active') {
      current.revoked = true;
      await current.save({ transaction, fields: ['revoked'] });
      return { error: user ? 'locked' : 'invalid' };
    }

    const nextToken = createRefreshToken();
    const expiresAt = new Date(Date.now() + durationInMilliseconds(config.jwt.refreshExpires));
    current.revoked = true;
    await current.save({ transaction, fields: ['revoked'] });
    await RefreshToken.create(
      {
        userId: user.id,
        tokenHash: nextToken.tokenHash,
        expiresAt,
        revoked: false,
      },
      { transaction },
    );
    await writeAuditLog(
      {
        userId: user.id,
        action: 'refresh',
        resourceId: user.id,
      },
      transaction,
    );

    return {
      user,
      accessToken: issueAccessToken(user, nextToken.tokenHash),
      refreshToken: nextToken.token,
    };
  });

  if (outcome.error === 'locked') {
    throw new AppError('FORBIDDEN', 'Tài khoản đã bị khóa', 403);
  }
  if (outcome.error) {
    throw new AppError('UNAUTHORIZED', 'Refresh token không hợp lệ hoặc đã bị thu hồi', 401);
  }
  return {
    user: { id: outcome.user.id, username: outcome.user.username, fullName: outcome.user.fullName },
    accessToken: outcome.accessToken,
    refreshToken: outcome.refreshToken,
  };
}

async function logout({ refreshToken }) {
  const { RefreshToken } = getModels();
  const tokenHash = hashToken(refreshToken);
  await RefreshToken.update({ revoked: true }, { where: { tokenHash, revoked: false } });
  return { loggedOut: true };
}

async function getCurrentUser(auth) {
  const { User } = getModels();
  const user = await User.findByPk(auth.id, {
    attributes: [
      'id', 'username', 'fullName', 'email', 'phone', 'avatar', 'status', 'roleId', 'twoFactorEnabled',
    ],
    ...userWithRoleOptions(),
  });
  if (!user) throw new AppError('UNAUTHORIZED', 'Tài khoản không còn tồn tại', 401);
  if (user.status !== 'active') throw new AppError('FORBIDDEN', 'Tài khoản đã bị khóa', 403);
  return toPublicUser(user);
}

async function updateCurrentUser(auth, changes) {
  const { User } = getModels();
  const user = await User.findByPk(auth.id);
  if (!user) throw new AppError('UNAUTHORIZED', 'Tài khoản không còn tồn tại', 401);
  if (user.status !== 'active') throw new AppError('FORBIDDEN', 'Tài khoản đã bị khóa', 403);

  const before = {
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
  };
  const after = { ...before, ...changes };
  const redactPhone = (profile) => ({
    ...profile,
    phone: profile.phone ? '[REDACTED]' : profile.phone,
  });
  await sequelize.transaction(async (transaction) => {
    await user.update(changes, { transaction });
    await writeAuditLog(
      {
        userId: user.id,
        action: 'update_profile',
        resource: 'user',
        resourceId: user.id,
        detail: { before: redactPhone(before), after: redactPhone(after) },
      },
      transaction,
    );
  });

  return getCurrentUser(auth);
}

async function changePassword(auth, { currentPassword, newPassword }) {
  const { User, RefreshToken } = getModels();
  const user = await User.findByPk(auth.id);
  if (!user) throw new AppError('UNAUTHORIZED', 'Tài khoản không còn tồn tại', 401);
  if (user.status !== 'active') throw new AppError('FORBIDDEN', 'Tài khoản đã bị khóa', 403);
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new AppError('UNAUTHORIZED', 'Mật khẩu hiện tại không đúng', 401);
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await sequelize.transaction(async (transaction) => {
    await user.update({ passwordHash }, { transaction });
    const where = { userId: user.id };
    if (auth.sessionHash) where.tokenHash = { [Op.ne]: auth.sessionHash };
    await RefreshToken.update({ revoked: true }, { where, transaction });
    await writeAuditLog(
      {
        userId: user.id,
        action: 'change_password',
        resourceId: user.id,
      },
      transaction,
    );
  });

  return { changed: true };
}

async function getActiveUser(auth) {
  const { User } = getModels();
  const user = await User.findByPk(auth.id);
  if (!user) throw new AppError('UNAUTHORIZED', 'Tài khoản không còn tồn tại', 401);
  if (user.status !== 'active') throw new AppError('FORBIDDEN', 'Tài khoản đã bị khóa', 403);
  return user;
}

async function setupTwoFactor(auth, { currentPassword }) {
  const user = await getActiveUser(auth);
  if (user.twoFactorEnabled) {
    throw new AppError('CONFLICT', 'Xác thực hai bước đã được bật', 409);
  }
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new AppError('UNAUTHORIZED', 'Mật khẩu hiện tại không đúng', 401);
  }

  const secret = generateSecret();
  await sequelize.transaction(async (transaction) => {
    await user.update({
      twoFactorSecretEncrypted: encryptValue(secret, 'users.two_factor_secret'),
    }, { transaction });
    await writeAuditLog({
      userId: user.id,
      action: 'setup_two_factor',
      resourceId: user.id,
    }, transaction);
  });

  return {
    secret,
    provisioningUri: provisioningUri(secret, user.username),
    twoFactorEnabled: false,
  };
}

async function enableTwoFactor(auth, { totpCode }) {
  const user = await getActiveUser(auth);
  if (user.twoFactorEnabled) return { twoFactorEnabled: true };
  const secret = decryptValue(user.twoFactorSecretEncrypted, 'users.two_factor_secret');
  if (!secret) throw new AppError('CONFLICT', 'Hãy thiết lập xác thực hai bước trước', 409);
  if (!verifyTotpCode(secret, totpCode)) {
    throw new AppError('VALIDATION_ERROR', 'Mã xác thực không đúng hoặc đã hết hạn', 400);
  }

  await sequelize.transaction(async (transaction) => {
    await user.update({ twoFactorEnabled: true }, { transaction });
    await writeAuditLog({
      userId: user.id,
      action: 'enable_two_factor',
      resourceId: user.id,
    }, transaction);
  });
  return { twoFactorEnabled: true };
}

async function disableTwoFactor(auth, { currentPassword, totpCode }) {
  const user = await getActiveUser(auth);
  if (!user.twoFactorEnabled) {
    throw new AppError('CONFLICT', 'Xác thực hai bước hiện chưa bật', 409);
  }
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new AppError('UNAUTHORIZED', 'Mật khẩu hiện tại không đúng', 401);
  }
  const secret = decryptValue(user.twoFactorSecretEncrypted, 'users.two_factor_secret');
  if (!secret || !verifyTotpCode(secret, totpCode)) {
    throw new AppError('VALIDATION_ERROR', 'Mã xác thực không đúng hoặc đã hết hạn', 400);
  }

  await sequelize.transaction(async (transaction) => {
    await user.update({ twoFactorEnabled: false, twoFactorSecretEncrypted: null }, { transaction });
    await writeAuditLog({
      userId: user.id,
      action: 'disable_two_factor',
      resourceId: user.id,
    }, transaction);
  });
  return { twoFactorEnabled: false };
}

module.exports = {
  login,
  refresh,
  logout,
  getCurrentUser,
  updateCurrentUser,
  changePassword,
  setupTwoFactor,
  enableTwoFactor,
  disableTwoFactor,
  hashToken,
};

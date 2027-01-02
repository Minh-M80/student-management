const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { sequelize } = require('../../core/db');
const AppError = require('../../core/utils/AppError');
const { parsePagination } = require('../../core/utils/pagination');

function getModels() {
  const { User, Role, RefreshToken, AuditLog } = sequelize.models;
  if (!User || !Role || !RefreshToken || !AuditLog) {
    throw new Error('Users models are not loaded. Ensure app.initialize() ran before serving requests.');
  }
  return { User, Role, RefreshToken, AuditLog };
}

function serializeUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    avatar: user.avatar,
    role: user.role
      ? { id: user.role.id, code: user.role.code, name: user.role.name, level: user.role.level }
      : undefined,
    status: user.status,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function serializeAuditUser(user) {
  const serialized = serializeUser(user);
  if (serialized.phone) serialized.phone = '[REDACTED]';
  return serialized;
}

async function writeAudit({ actorId, action, user, detail }, transaction) {
  const { AuditLog } = getModels();
  await AuditLog.create(
    {
      userId: actorId,
      action,
      resource: 'user',
      resourceId: String(user.id),
      detail: detail || null,
    },
    { transaction },
  );
}

async function getRoleOrThrow(roleId, transaction) {
  const { Role } = getModels();
  const role = await Role.findByPk(roleId, transaction ? { transaction } : undefined);
  if (!role) throw new AppError('NOT_FOUND', 'Không tìm thấy role', 404);
  return role;
}

function assertRoleBelowActor(actor, role) {
  if (Number(role.level) >= Number(actor.roleLevel)) {
    throw new AppError('FORBIDDEN', 'Chỉ được quản lý user có role level thấp hơn của bạn', 403);
  }
}

async function getUserOrThrow(actor, id, transaction) {
  const { User, Role } = getModels();
  const user = await User.findByPk(id, {
    include: [{ model: Role, as: 'role', attributes: ['id', 'code', 'name', 'level'] }],
    ...(transaction ? { transaction } : {}),
  });
  if (!user) throw new AppError('NOT_FOUND', 'Không tìm thấy người dùng', 404);
  assertRoleBelowActor(actor, user.role);
  return user;
}

async function listUsers(actor, query) {
  const { User, Role } = getModels();
  const pagination = parsePagination(query);
  const where = {};
  if (query.status) where.status = query.status;
  if (query.q) {
    where[Op.or] = [
      { username: { [Op.like]: '%' + query.q + '%' } },
      { email: { [Op.like]: '%' + query.q + '%' } },
      { fullName: { [Op.like]: '%' + query.q + '%' } },
    ];
  }

  const roleWhere = { level: { [Op.lt]: actor.roleLevel } };
  if (query.roleId) {
    const requestedRole = await getRoleOrThrow(query.roleId);
    assertRoleBelowActor(actor, requestedRole);
    roleWhere.id = requestedRole.id;
  }

  const sortFields = {
    id: 'id',
    username: 'username',
    email: 'email',
    fullName: 'fullName',
    status: 'status',
    createdAt: 'createdAt',
  };
  const sortBy = sortFields[pagination.sortBy] || 'id';
  const result = await User.findAndCountAll({
    where,
    include: [{ model: Role, as: 'role', attributes: ['id', 'code', 'name', 'level'], where: roleWhere }],
    order: [[sortBy, pagination.sortOrder.toUpperCase()]],
    limit: pagination.limit,
    offset: pagination.offset,
    distinct: true,
  });
  return {
    rows: result.rows.map(serializeUser),
    meta: { page: pagination.page, pageSize: pagination.pageSize, total: result.count },
  };
}

async function getUser(actor, id) {
  return serializeUser(await getUserOrThrow(actor, id));
}

async function createUser(actor, values) {
  const { User } = getModels();
  const role = await getRoleOrThrow(values.roleId);
  assertRoleBelowActor(actor, role);
  const passwordHash = await bcrypt.hash(values.password, 10);
  const user = await sequelize.transaction(async (transaction) => {
    const created = await User.create(
      {
        username: values.username,
        email: values.email,
        passwordHash,
        fullName: values.fullName,
        phone: values.phone ?? null,
        avatar: values.avatar ?? null,
        roleId: role.id,
        status: 'active',
      },
      { transaction },
    );
    await writeAudit(
      { actorId: actor.id, action: 'create', user: created, detail: { after: serializeAuditUser({ ...created.toJSON(), role }) } },
      transaction,
    );
    return created;
  });
  return getUser(actor, user.id);
}

async function updateUser(actor, id, values) {
  const user = await getUserOrThrow(actor, id);
  if (values.roleId !== undefined) {
    const role = await getRoleOrThrow(values.roleId);
    assertRoleBelowActor(actor, role);
  }
  const before = serializeAuditUser(user);
  await sequelize.transaction(async (transaction) => {
    await user.update(values, { transaction });
    await writeAudit(
      { actorId: actor.id, action: 'update', user, detail: { before, after: serializeAuditUser(user) } },
      transaction,
    );
  });
  return getUser(actor, user.id);
}

async function deleteUser(actor, id) {
  if (Number(actor.id) === Number(id)) {
    throw new AppError('FORBIDDEN', 'Không được tự xóa tài khoản của mình', 403);
  }
  const user = await getUserOrThrow(actor, id);
  const result = await sequelize.transaction(async (transaction) => {
    await writeAudit({ actorId: actor.id, action: 'delete', user, detail: { before: serializeAuditUser(user) } }, transaction);
    await user.destroy({ transaction });
    return { id: user.id, deleted: true };
  });
  return result;
}

async function updateUserStatus(actor, id, status) {
  if (Number(actor.id) === Number(id) && status === 'locked') {
    throw new AppError('FORBIDDEN', 'Không được tự khóa tài khoản của mình', 403);
  }
  const { RefreshToken } = getModels();
  const user = await getUserOrThrow(actor, id);
  const before = user.status;
  await sequelize.transaction(async (transaction) => {
    await user.update({ status }, { transaction });
    if (status === 'locked') {
      await RefreshToken.update({ revoked: true }, { where: { userId: user.id, revoked: false }, transaction });
    }
    await writeAudit(
      { actorId: actor.id, action: 'update_status', user, detail: { before, after: status } },
      transaction,
    );
  });
  return getUser(actor, user.id);
}

async function resetPassword(actor, id, password) {
  const { RefreshToken } = getModels();
  const user = await getUserOrThrow(actor, id);
  const passwordHash = await bcrypt.hash(password, 10);
  await sequelize.transaction(async (transaction) => {
    await user.update({ passwordHash }, { transaction });
    await RefreshToken.update({ revoked: true }, { where: { userId: user.id, revoked: false }, transaction });
    await writeAudit({ actorId: actor.id, action: 'reset_password', user }, transaction);
  });
  return { id: user.id, passwordReset: true };
}

module.exports = { listUsers, getUser, createUser, updateUser, deleteUser, updateUserStatus, resetPassword };

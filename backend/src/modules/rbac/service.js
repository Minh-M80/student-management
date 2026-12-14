const { Op } = require('sequelize');
const { sequelize } = require('../../core/db');
const AppError = require('../../core/utils/AppError');
const { parsePagination } = require('../../core/utils/pagination');
const permissionCache = require('../../core/services/permissionCache');

function getModels() {
  const { Role, Permission, RolePermission, User, AuditLog } = sequelize.models;
  if (!Role || !Permission || !RolePermission || !User || !AuditLog) {
    throw new Error('RBAC models are not loaded. Ensure app.initialize() ran before serving requests.');
  }
  return { Role, Permission, RolePermission, User, AuditLog };
}

function assertTargetBelowActor(actor, target) {
  if (Number(target.level) >= Number(actor.roleLevel)) {
    throw new AppError('FORBIDDEN', 'Chỉ được quản lý role có level thấp hơn của bạn', 403);
  }
}

async function getRoleOrThrow(id, transaction) {
  const { Role } = getModels();
  const role = await Role.findByPk(id, transaction ? { transaction } : undefined);
  if (!role) throw new AppError('NOT_FOUND', 'Không tìm thấy role', 404);
  return role;
}

async function writeAudit({ actorId, action, roleId, detail }, transaction) {
  const { AuditLog } = getModels();
  await AuditLog.create(
    {
      userId: actorId,
      action,
      resource: 'role',
      resourceId: String(roleId),
      detail,
    },
    { transaction },
  );
}

function serializeRole(role, userCount = undefined) {
  const result = {
    id: role.id,
    code: role.code,
    name: role.name,
    description: role.description,
    level: role.level,
    isSystem: Boolean(role.isSystem),
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  };
  if (userCount !== undefined) result.userCount = userCount;
  if (role.permissions) {
    result.permissions = role.permissions.map((permission) => ({
      id: permission.id,
      code: permission.code,
      resource: permission.resource,
      action: permission.action,
      description: permission.description,
      scope: permission.RolePermission.scope,
    }));
  }
  return result;
}

async function listRoles(query) {
  const { Role, User } = getModels();
  const pagination = parsePagination(query);
  const sortFields = { id: 'id', code: 'code', name: 'name', level: 'level', createdAt: 'createdAt' };
  const sortBy = sortFields[pagination.sortBy] || 'level';
  const where = query.q
    ? {
        [Op.or]: [
          { code: { [Op.like]: '%' + query.q + '%' } },
          { name: { [Op.like]: '%' + query.q + '%' } },
        ],
      }
    : undefined;
  const { count, rows } = await Role.findAndCountAll({
    where,
    order: [[sortBy, pagination.sortOrder.toUpperCase()]],
    limit: pagination.limit,
    offset: pagination.offset,
  });
  const data = await Promise.all(
    rows.map(async (role) => serializeRole(role, await User.count({ where: { roleId: role.id } }))),
  );
  return {
    rows: data,
    meta: {
      page: pagination.page,
      pageSize: pagination.pageSize,
      total: count,
      totalPages: Math.ceil(count / pagination.pageSize),
    },
  };
}

async function getRole(id) {
  const { Role, Permission, User } = getModels();
  const role = await Role.findByPk(id, {
    include: [
      {
        model: Permission,
        as: 'permissions',
        attributes: ['id', 'code', 'resource', 'action', 'description'],
        through: { attributes: ['scope'] },
      },
    ],
  });
  if (!role) throw new AppError('NOT_FOUND', 'Không tìm thấy role', 404);
  return serializeRole(role, await User.count({ where: { roleId: role.id } }));
}

async function listPermissions() {
  const { Permission } = getModels();
  const permissions = await Permission.findAll({
    order: [
      ['resource', 'ASC'],
      ['action', 'ASC'],
      ['code', 'ASC'],
    ],
  });
  const grouped = new Map();
  for (const permission of permissions) {
    if (!grouped.has(permission.resource)) grouped.set(permission.resource, []);
    grouped.get(permission.resource).push({
      id: permission.id,
      code: permission.code,
      action: permission.action,
      description: permission.description,
    });
  }
  return [...grouped.entries()].map(([resource, items]) => ({ resource, permissions: items }));
}

async function createRole(actor, values) {
  if (values.level >= actor.roleLevel) {
    throw new AppError('FORBIDDEN', 'Level role mới phải thấp hơn level của bạn', 403);
  }
  const { Role } = getModels();
  const role = await sequelize.transaction(async (transaction) => {
    const created = await Role.create(
      {
        code: values.code,
        name: values.name,
        description: values.description ?? null,
        level: values.level,
        isSystem: false,
      },
      { transaction },
    );
    await writeAudit(
      {
        actorId: actor.id,
        action: 'create',
        roleId: created.id,
        detail: { after: serializeRole(created) },
      },
      transaction,
    );
    return created;
  });
  return serializeRole(role, 0);
}

async function updateRole(actor, id, values) {
  const role = await getRoleOrThrow(id);
  assertTargetBelowActor(actor, role);
  if (values.level !== undefined && values.level >= actor.roleLevel) {
    throw new AppError('FORBIDDEN', 'Level role phải thấp hơn level của bạn', 403);
  }
  const before = serializeRole(role);
  await sequelize.transaction(async (transaction) => {
    await role.update(values, { transaction });
    await writeAudit(
      {
        actorId: actor.id,
        action: 'update',
        roleId: role.id,
        detail: { before, after: serializeRole(role) },
      },
      transaction,
    );
  });
  return getRole(role.id);
}

async function deleteRole(actor, id) {
  const role = await getRoleOrThrow(id);
  assertTargetBelowActor(actor, role);
  if (role.isSystem) {
    throw new AppError('FORBIDDEN', 'Không thể xóa role hệ thống', 403);
  }

  const { User } = getModels();
  const userCount = await User.count({ where: { roleId: role.id } });
  if (userCount > 0) {
    throw new AppError('CONFLICT', 'Không thể xóa role đang được gán cho người dùng', 409);
  }

  const before = serializeRole(role);
  await sequelize.transaction(async (transaction) => {
    await writeAudit(
      {
        actorId: actor.id,
        action: 'delete',
        roleId: role.id,
        detail: { before },
      },
      transaction,
    );
    await role.destroy({ transaction });
  });
  permissionCache.invalidate(role.id);
  return { id: role.id, deleted: true };
}

async function setRolePermissions(actor, id, requestedPermissions) {
  const { Permission, RolePermission } = getModels();
  const role = await getRoleOrThrow(id);
  assertTargetBelowActor(actor, role);
  if (role.id === actor.roleId) {
    throw new AppError('FORBIDDEN', 'Không thể tự thay đổi quyền của role đang sử dụng', 403);
  }

  const actorPermissions = await permissionCache.getPermissions(actor.roleId);
  for (const requested of requestedPermissions) {
    const actorScope = actorPermissions.get(requested.code);
    if (!actorScope || (requested.scope === 'all' && actorScope !== 'all')) {
      throw new AppError(
        'FORBIDDEN',
        'Bạn chỉ được cấp quyền và scope mà chính bạn đang có',
        403,
      );
    }
  }

  const codes = requestedPermissions.map((permission) => permission.code);
  const permissionRows = codes.length
    ? await Permission.findAll({ where: { code: { [Op.in]: codes } } })
    : [];
  if (permissionRows.length !== codes.length) {
    throw new AppError('VALIDATION_ERROR', 'Danh sách chứa mã quyền không tồn tại', 400, [
      { field: 'permissions', message: 'Hãy chọn các mã quyền có trong hệ thống.' },
    ]);
  }

  const permissionIdByCode = new Map(permissionRows.map((permission) => [permission.code, permission.id]));
  const beforeRows = await RolePermission.findAll({
    where: { roleId: role.id },
    include: [{ model: Permission, as: 'permission', attributes: ['code'] }],
  });
  const before = beforeRows
    .map((row) => ({ code: row.permission.code, scope: row.scope }))
    .sort((left, right) => left.code.localeCompare(right.code));
  const after = requestedPermissions
    .map(({ code, scope }) => ({ code, scope }))
    .sort((left, right) => left.code.localeCompare(right.code));

  await sequelize.transaction(async (transaction) => {
    await RolePermission.destroy({ where: { roleId: role.id }, transaction });
    if (requestedPermissions.length) {
      await RolePermission.bulkCreate(
        requestedPermissions.map(({ code, scope }) => ({
          roleId: role.id,
          permissionId: permissionIdByCode.get(code),
          scope,
        })),
        { transaction },
      );
    }
    await writeAudit(
      {
        actorId: actor.id,
        action: 'manage_permissions',
        roleId: role.id,
        detail: { before, after },
      },
      transaction,
    );
  });

  permissionCache.invalidate(role.id);
  return getRole(role.id);
}

module.exports = {
  listRoles,
  getRole,
  listPermissions,
  createRole,
  updateRole,
  deleteRole,
  setRolePermissions,
};

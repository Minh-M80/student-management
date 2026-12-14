const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { sequelize } = require('../../core/db');
const { emitChanged } = require('../../core/events');
const AppError = require('../../core/utils/AppError');
const { parsePagination } = require('../../core/utils/pagination');

function getModels() {
  const { Teacher, User, Role, AuditLog } = sequelize.models;
  if (!Teacher || !User || !Role || !AuditLog) throw new Error('Teacher models are not loaded.');
  return { Teacher, User, Role, AuditLog };
}

function serialize(teacher) {
  return {
    id: teacher.id,
    teacherCode: teacher.teacherCode,
    department: teacher.department,
    degree: teacher.degree,
    specialization: teacher.specialization,
    createdAt: teacher.createdAt,
    updatedAt: teacher.updatedAt,
    user: teacher.user && {
      id: teacher.user.id,
      username: teacher.user.username,
      email: teacher.user.email,
      fullName: teacher.user.fullName,
      phone: teacher.user.phone,
      avatar: teacher.user.avatar,
      status: teacher.user.status,
    },
  };
}

function includeUser() {
  return [{ model: sequelize.models.User, as: 'user', attributes: ['id', 'username', 'email', 'fullName', 'phone', 'avatar', 'status'] }];
}

async function audit(actorId, action, teacher, detail, transaction) {
  const { AuditLog } = getModels();
  await AuditLog.create(
    { userId: actorId, action, resource: 'teacher', resourceId: String(teacher.id), detail: detail || null },
    { transaction },
  );
}

async function roleForTeacher(actor, transaction) {
  const { Role } = getModels();
  const role = await Role.findOne({ where: { code: 'teacher' }, transaction });
  if (!role) throw new AppError('CONFLICT', 'Chưa cấu hình role dùng để tạo tài khoản giảng viên', 409);
  if (Number(role.level) >= Number(actor.roleLevel)) {
    throw new AppError('FORBIDDEN', 'Bạn không thể tạo tài khoản ở cấp bậc này', 403);
  }
  return role;
}

async function list(actor, query, scope) {
  const { Teacher, User } = getModels();
  const pagination = parsePagination(query);
  const where = scope === 'own' ? { userId: actor.id } : {};
  if (query.q) {
    const like = '%' + query.q + '%';
    where[Op.or] = [
      { teacherCode: { [Op.like]: like } },
      sequelize.where(sequelize.col('user.full_name'), { [Op.like]: like }),
      { '$user.email$': { [Op.like]: like } },
      { '$user.username$': { [Op.like]: like } },
    ];
  }
  const { rows, count } = await Teacher.findAndCountAll({
    where,
    include: [{ model: User, as: 'user', attributes: ['id', 'username', 'email', 'fullName', 'phone', 'avatar', 'status'] }],
    order: [['id', 'ASC']], limit: pagination.limit, offset: pagination.offset, distinct: true,
  });
  return { rows: rows.map(serialize), meta: { page: pagination.page, pageSize: pagination.pageSize, total: count } };
}

async function findOrThrow(id, scope, actorId) {
  const { Teacher } = getModels();
  const teacher = await Teacher.findByPk(id, { include: includeUser() });
  if (!teacher) throw new AppError('NOT_FOUND', 'Không tìm thấy giảng viên', 404);
  if (scope === 'own' && Number(teacher.userId) !== Number(actorId)) {
    throw new AppError('FORBIDDEN', 'Bạn chỉ được truy cập hồ sơ của mình', 403);
  }
  return teacher;
}

async function get(actor, id, scope) {
  return serialize(await findOrThrow(id, scope, actor.id));
}

async function create(actor, values) {
  const { Teacher, User } = getModels();
  const passwordHash = await bcrypt.hash(values.password, 10);
  const teacher = await sequelize.transaction(async (transaction) => {
    const role = await roleForTeacher(actor, transaction);
    const user = await User.create({
      username: values.username, email: values.email, passwordHash, fullName: values.fullName,
      phone: values.phone ?? null, roleId: role.id, status: 'active',
    }, { transaction });
    const created = await Teacher.create({
      userId: user.id, teacherCode: values.teacherCode, department: values.department ?? null,
      degree: values.degree ?? null, specialization: values.specialization ?? null,
    }, { transaction });
    await audit(actor.id, 'create', created, { username: user.username, teacherCode: created.teacherCode }, transaction);
    return created;
  });
  emitChanged({ entity: 'teacher', action: 'created', ids: [teacher.id], actorId: actor.id });
  return get(actor, teacher.id, 'all');
}

async function update(actor, id, values, scope) {
  const teacher = await findOrThrow(id, scope, actor.id);
  const before = serialize(teacher);
  const { User } = getModels();
  const userChanges = {};
  const teacherChanges = {};
  for (const key of ['username', 'email', 'fullName', 'phone']) if (values[key] !== undefined) userChanges[key] = values[key];
  for (const key of ['teacherCode', 'department', 'degree', 'specialization']) if (values[key] !== undefined) teacherChanges[key] = values[key];
  await sequelize.transaction(async (transaction) => {
    if (Object.keys(userChanges).length) await User.update(userChanges, { where: { id: teacher.userId }, transaction });
    if (Object.keys(teacherChanges).length) await teacher.update(teacherChanges, { transaction });
    await audit(actor.id, 'update', teacher, { before, changes: values }, transaction);
  });
  emitChanged({ entity: 'teacher', action: 'updated', ids: [teacher.id], actorId: actor.id });
  return get(actor, teacher.id, scope);
}

async function remove(actor, id, scope) {
  if (scope !== 'all') throw new AppError('FORBIDDEN', 'Cần quyền teacher.delete với scope all', 403);
  const teacher = await findOrThrow(id, 'all', actor.id);
  const { User } = getModels();
  await sequelize.transaction(async (transaction) => {
    await audit(actor.id, 'delete', teacher, { before: serialize(teacher) }, transaction);
    await teacher.destroy({ transaction });
    await User.destroy({ where: { id: teacher.userId }, transaction });
  });
  emitChanged({ entity: 'teacher', action: 'deleted', ids: [teacher.id], actorId: actor.id });
  return { id: teacher.id, deleted: true };
}

module.exports = { list, get, create, update, remove };

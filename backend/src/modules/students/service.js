const bcrypt = require('bcryptjs');
const { Op, QueryTypes } = require('sequelize');
const { sequelize } = require('../../core/db');
const { emitChanged } = require('../../core/events');
const AppError = require('../../core/utils/AppError');
const { parsePagination } = require('../../core/utils/pagination');

const SELF_EDITABLE_FIELDS = Object.freeze([
  'fullName', 'phone', 'avatar', 'dateOfBirth', 'gender', 'address',
]);

function getModels() {
  const { Student, User, Role, AuditLog } = sequelize.models;
  if (!Student || !User || !Role || !AuditLog) throw new Error('Student models are not loaded.');
  return { Student, User, Role, AuditLog, Class: sequelize.models.Class };
}

function includeRelations() {
  const { User, Class } = getModels();
  const include = [{ model: User, as: 'user', attributes: ['id', 'username', 'email', 'fullName', 'phone', 'avatar', 'status'] }];
  if (Class) include.push({ model: Class, as: 'class', attributes: ['id', 'classCode', 'className'] });
  return include;
}

function serialize(student) {
  const data = {
    id: student.id,
    studentCode: student.studentCode,
    classId: student.classId,
    dateOfBirth: student.dateOfBirth,
    gender: student.gender,
    address: student.address,
    enrolledYear: student.enrolledYear,
    status: student.status,
    createdAt: student.createdAt,
    updatedAt: student.updatedAt,
    user: student.user && {
      id: student.user.id,
      username: student.user.username,
      email: student.user.email,
      fullName: student.user.fullName,
      phone: student.user.phone,
      avatar: student.user.avatar,
      status: student.user.status,
    },
  };
  if (student.class) data.class = { id: student.class.id, classCode: student.class.classCode, className: student.class.className };
  return data;
}

async function audit(actorId, action, student, detail, transaction) {
  const { AuditLog } = getModels();
  await AuditLog.create(
    { userId: actorId, action, resource: 'student', resourceId: String(student.id), detail: detail || null },
    { transaction },
  );
}

async function ensureClassExists(classId) {
  if (classId == null) return;
  const { Class } = getModels();
  const exists = Class
    ? await Class.findByPk(classId)
    : (await sequelize.query('SELECT id FROM classes WHERE id = :classId LIMIT 1', {
        replacements: { classId }, type: QueryTypes.SELECT,
      }))[0];
  if (!exists) throw new AppError('NOT_FOUND', 'Không tìm thấy lớp', 404);
}

async function findOrThrow(id, scope, actorId) {
  const { Student } = getModels();
  const student = await Student.findByPk(id, { include: includeRelations() });
  if (!student) throw new AppError('NOT_FOUND', 'Không tìm thấy sinh viên', 404);
  if (scope === 'own' && Number(student.userId) !== Number(actorId)) {
    throw new AppError('FORBIDDEN', 'Bạn chỉ được truy cập hồ sơ của mình', 403);
  }
  return student;
}

async function list(actor, query, scope) {
  const { Student, User, Class } = getModels();
  const pagination = parsePagination(query);
  const where = {};
  if (scope === 'own') where.userId = actor.id;
  if (query.classId !== undefined) where.classId = query.classId;
  if (query.status) where.status = query.status;
  const userWhere = {};
  if (query.q) {
    where[Op.or] = [
      { studentCode: { [Op.like]: '%' + query.q + '%' } },
      sequelize.where(sequelize.col('user.full_name'), { [Op.like]: '%' + query.q + '%' }),
      { '$user.email$': { [Op.like]: '%' + query.q + '%' } },
    ];
  }
  const include = [{ model: User, as: 'user', attributes: ['id', 'username', 'email', 'fullName', 'phone', 'avatar', 'status'], ...(Object.keys(userWhere).length ? { where: userWhere } : {}) }];
  if (Class) include.push({ model: Class, as: 'class', attributes: ['id', 'classCode', 'className'], required: false });
  const { rows, count } = await Student.findAndCountAll({
    where,
    include,
    order: [['id', 'ASC']],
    limit: pagination.limit,
    offset: pagination.offset,
    distinct: true,
  });
  return { rows: rows.map(serialize), meta: { page: pagination.page, pageSize: pagination.pageSize, total: count } };
}

async function get(actor, id, scope) {
  return serialize(await findOrThrow(id, scope, actor.id));
}

async function create(actor, values) {
  const { Student, User, Role } = getModels();
  await ensureClassExists(values.classId);
  const passwordHash = await bcrypt.hash(values.password, 10);
  const student = await sequelize.transaction(async (transaction) => {
    const role = await Role.findOne({ where: { code: 'student' }, transaction });
    if (!role) throw new AppError('CONFLICT', 'Chưa cấu hình role dùng để tạo tài khoản sinh viên', 409);
    if (Number(role.level) >= Number(actor.roleLevel)) throw new AppError('FORBIDDEN', 'Bạn không thể tạo tài khoản ở cấp bậc này', 403);
    const user = await User.create({
      username: values.username, email: values.email, passwordHash, fullName: values.fullName,
      phone: values.phone ?? null, roleId: role.id, status: 'active',
    }, { transaction });
    const created = await Student.create({
      userId: user.id, studentCode: values.studentCode, classId: values.classId ?? null,
      dateOfBirth: values.dateOfBirth ?? null, gender: values.gender ?? null,
      address: values.address ?? null, enrolledYear: values.enrolledYear ?? null,
      status: values.status || 'studying',
    }, { transaction });
    await audit(actor.id, 'create', created, { username: user.username, studentCode: created.studentCode }, transaction);
    return created;
  });
  emitChanged({ entity: 'student', action: 'created', ids: [student.id], actorId: actor.id });
  return get(actor, student.id, 'all');
}

async function update(actor, id, values, scope) {
  const student = await findOrThrow(id, scope, actor.id);
  const changes = { ...values };
  if (scope === 'own') {
    const forbiddenFields = Object.keys(changes).filter((field) => !SELF_EDITABLE_FIELDS.includes(field));
    if (forbiddenFields.length) {
      throw new AppError('FORBIDDEN', 'Sinh viên chỉ được sửa họ tên, số điện thoại, ảnh, ngày sinh, giới tính và địa chỉ', 403,
        forbiddenFields.map((field) => ({ field, message: 'Không được phép tự sửa trường này.' })));
    }
  }
  const { User } = getModels();
  if (changes.classId !== undefined) await ensureClassExists(changes.classId);
  const before = serialize(student);
  const userChanges = {};
  for (const field of ['username', 'email', 'fullName', 'phone', 'avatar']) {
    if (changes[field] !== undefined) userChanges[field] = changes[field];
    delete changes[field];
  }
  await sequelize.transaction(async (transaction) => {
    if (Object.keys(userChanges).length) await User.update(userChanges, { where: { id: student.userId }, transaction });
    if (Object.keys(changes).length) await student.update(changes, { transaction });
    await audit(actor.id, 'update', student, { before, changes: values }, transaction);
  });
  emitChanged({ entity: 'student', action: 'updated', ids: [student.id], actorId: actor.id });
  return get(actor, student.id, scope);
}

async function remove(actor, id, scope) {
  if (scope !== 'all') throw new AppError('FORBIDDEN', 'Cần quyền student.delete với scope all', 403);
  const student = await findOrThrow(id, 'all', actor.id);
  await sequelize.transaction(async (transaction) => {
    await audit(actor.id, 'delete', student, { before: serialize(student) }, transaction);
    await student.destroy({ transaction });
    await destroyStudentUser(student.userId, transaction);
  });
  emitChanged({ entity: 'student', action: 'deleted', ids: [student.id], actorId: actor.id });
  return { id: student.id, deleted: true };
}

async function destroyStudentUser(userId, transaction) {
  const { User } = getModels();
  await User.destroy({ where: { id: userId }, transaction });
}

module.exports = { SELF_EDITABLE_FIELDS, list, get, create, update, remove };

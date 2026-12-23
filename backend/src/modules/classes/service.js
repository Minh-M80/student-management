const { Op } = require('sequelize');
const { sequelize } = require('../../core/db');
const { emitChanged } = require('../../core/events');
const AppError = require('../../core/utils/AppError');
const { parsePagination } = require('../../core/utils/pagination');

const SORT_FIELDS = Object.freeze({
  id: 'id',
  classCode: 'classCode',
  className: 'className',
  schoolYear: 'schoolYear',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
});

function getModels() {
  const { Class, Student, Teacher, User } = sequelize.models;
  if (!Class || !Student || !Teacher || !User) {
    throw new Error('Academic class models are not loaded.');
  }
  return { Class, Student, Teacher, User };
}

async function teacherIdForUser(userId, transaction) {
  const { Teacher } = getModels();
  const teacher = await Teacher.findOne({
    where: { userId },
    attributes: ['id'],
    ...(transaction ? { transaction } : {}),
  });
  return teacher ? Number(teacher.id) : null;
}

async function requireTeacherId(userId, transaction) {
  const teacherId = await teacherIdForUser(userId, transaction);
  if (teacherId === null) {
    throw new AppError('FORBIDDEN', 'Tài khoản không có hồ sơ giảng viên để dùng scope own', 403);
  }
  return teacherId;
}

async function assertClassScope(classRecord, userId, scope, transaction) {
  if (scope !== 'own') return;
  const teacherId = await teacherIdForUser(userId, transaction);
  if (teacherId === null || Number(classRecord.homeroomTeacherId) !== teacherId) {
    throw new AppError('FORBIDDEN', 'Bạn chỉ được thao tác với lớp do mình phụ trách', 403);
  }
}

async function findClassOrThrow(id, options = {}) {
  const { Class } = getModels();
  const classRecord = await Class.findByPk(id, options);
  if (!classRecord) throw new AppError('NOT_FOUND', 'Không tìm thấy lớp', 404);
  return classRecord;
}

async function ensureTeacherExists(teacherId, transaction) {
  if (teacherId == null) return;
  const { Teacher } = getModels();
  const teacher = await Teacher.findByPk(teacherId, transaction ? { transaction } : {});
  if (!teacher) throw new AppError('NOT_FOUND', 'Không tìm thấy giảng viên', 404);
}

function includeClassRelations({ includeStudents = false } = {}) {
  const { Student, Teacher, User } = getModels();
  const include = [
    {
      model: Teacher,
      as: 'homeroomTeacher',
      attributes: ['id', 'teacherCode'],
      required: false,
      include: [{ model: User, as: 'user', attributes: ['id', 'fullName'], required: false }],
    },
  ];

  if (includeStudents) {
    include.push({
      model: Student,
      as: 'students',
      attributes: ['id', 'studentCode'],
      required: false,
      include: [{ model: User, as: 'user', attributes: ['id', 'fullName'], required: false }],
    });
  }

  return include;
}

function serializeTeacher(teacher) {
  if (!teacher) return null;
  return {
    id: teacher.id,
    teacherCode: teacher.teacherCode,
    fullName: teacher.user?.fullName ?? null,
  };
}

function serializeStudent(student) {
  return {
    id: student.id,
    studentCode: student.studentCode,
    fullName: student.user?.fullName ?? null,
  };
}

function serializeClass(classRecord) {
  const result = {
    id: classRecord.id,
    classCode: classRecord.classCode,
    className: classRecord.className,
    homeroomTeacherId: classRecord.homeroomTeacherId,
    schoolYear: classRecord.schoolYear,
    createdAt: classRecord.createdAt,
    updatedAt: classRecord.updatedAt,
  };

  if (classRecord.homeroomTeacher !== undefined) {
    result.homeroomTeacher = serializeTeacher(classRecord.homeroomTeacher);
  }

  if (Array.isArray(classRecord.students)) {
    result.students = classRecord.students.map(serializeStudent);
    result.studentCount = result.students.length;
  } else if (classRecord.get('studentCount') !== undefined) {
    result.studentCount = Number(classRecord.get('studentCount')) || 0;
  }

  return result;
}

async function list(actor, query, scope) {
  const { Class, Student } = getModels();
  const pagination = parsePagination(query);
  const where = {};

  if (query.q) {
    const like = '%' + query.q + '%';
    where[Op.or] = [
      { classCode: { [Op.like]: like } },
      { className: { [Op.like]: like } },
    ];
  }

  if (scope === 'own') {
    const teacherId = await teacherIdForUser(actor.id);
    if (teacherId === null) {
      return {
        rows: [],
        meta: { page: pagination.page, pageSize: pagination.pageSize, total: 0 },
      };
    }
    where.homeroomTeacherId = teacherId;
  }

  const sortBy = SORT_FIELDS[pagination.sortBy] || 'id';
  const [records, total] = await Promise.all([
    Class.findAll({
      where,
      attributes: [
        'id',
        'classCode',
        'className',
        'homeroomTeacherId',
        'schoolYear',
        'createdAt',
        'updatedAt',
        [sequelize.fn('COUNT', sequelize.col('students.id')), 'studentCount'],
      ],
      include: [{ model: Student, as: 'students', attributes: [], required: false }],
      group: [sequelize.col('Class.id')],
      order: [[sortBy, pagination.sortOrder.toUpperCase()]],
      limit: pagination.limit,
      offset: pagination.offset,
      subQuery: false,
    }),
    Class.count({ where }),
  ]);

  return {
    rows: records.map(serializeClass),
    meta: { page: pagination.page, pageSize: pagination.pageSize, total },
  };
}

async function get(actor, id, scope) {
  const classRecord = await findClassOrThrow(id, { include: includeClassRelations({ includeStudents: true }) });
  await assertClassScope(classRecord, actor.id, scope);
  return serializeClass(classRecord);
}

async function create(actor, values, scope) {
  const { Class } = getModels();
  const createValues = { ...values };

  if (scope === 'own') {
    const teacherId = await requireTeacherId(actor.id);
    if (createValues.homeroomTeacherId !== undefined && Number(createValues.homeroomTeacherId) !== teacherId) {
      throw new AppError('FORBIDDEN', 'Scope own chỉ cho phép gán lớp cho chính giảng viên đang đăng nhập', 403);
    }
    createValues.homeroomTeacherId = teacherId;
  }

  await ensureTeacherExists(createValues.homeroomTeacherId);
  const classRecord = await sequelize.transaction((transaction) =>
    Class.create(createValues, { transaction }),
  );

  emitChanged({ entity: 'class', action: 'created', ids: [classRecord.id], actorId: actor.id });
  return get(actor, classRecord.id, 'all');
}

async function update(actor, id, values, scope) {
  const { Class } = getModels();
  const classRecord = await findClassOrThrow(id);
  await assertClassScope(classRecord, actor.id, scope);

  if (scope === 'own' && values.homeroomTeacherId !== undefined) {
    const teacherId = await requireTeacherId(actor.id);
    if (values.homeroomTeacherId == null || Number(values.homeroomTeacherId) !== teacherId) {
      throw new AppError('FORBIDDEN', 'Scope own không cho phép chuyển lớp cho giảng viên khác', 403);
    }
  }
  if (scope === 'all' && values.homeroomTeacherId !== undefined) {
    await ensureTeacherExists(values.homeroomTeacherId);
  }

  await sequelize.transaction((transaction) => classRecord.update(values, { transaction }));
  emitChanged({ entity: 'class', action: 'updated', ids: [classRecord.id], actorId: actor.id });
  return get(actor, classRecord.id, scope);
}

async function remove(actor, id, scope) {
  const { Student } = getModels();
  const result = await sequelize.transaction(async (transaction) => {
    const classRecord = await findClassOrThrow(id, { transaction, lock: transaction.LOCK.UPDATE });
    await assertClassScope(classRecord, actor.id, scope, transaction);
    const removedStudentCount = await Student.count({
      where: { classId: classRecord.id },
      transaction,
    });
    await classRecord.destroy({ transaction });
    return { id: classRecord.id, removedStudentCount, deleted: true };
  });

  emitChanged({ entity: 'class', action: 'deleted', ids: [result.id], actorId: actor.id });
  return result;
}

module.exports = { list, get, create, update, remove };

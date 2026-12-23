const { Op } = require('sequelize');
const { sequelize } = require('../../core/db');
const { emitChanged } = require('../../core/events');
const AppError = require('../../core/utils/AppError');
const { parsePagination } = require('../../core/utils/pagination');

const SORT_FIELDS = Object.freeze({
  id: 'id',
  courseCode: 'courseCode',
  courseName: 'courseName',
  credits: 'credits',
  teacherId: 'teacherId',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
});

function getModels() {
  const { Course, Teacher, User } = sequelize.models;
  if (!Course || !Teacher || !User) throw new Error('Academic course models are not loaded.');
  return { Course, Teacher, User };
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

async function assertCourseScope(course, userId, scope, transaction) {
  if (scope !== 'own') return;
  const teacherId = await teacherIdForUser(userId, transaction);
  if (teacherId === null || Number(course.teacherId) !== teacherId) {
    throw new AppError('FORBIDDEN', 'Bạn chỉ được thao tác với môn học do mình phụ trách', 403);
  }
}

async function findCourseOrThrow(id, options = {}) {
  const { Course } = getModels();
  const course = await Course.findByPk(id, options);
  if (!course) throw new AppError('NOT_FOUND', 'Không tìm thấy môn học', 404);
  return course;
}

async function ensureTeacherExists(teacherId, transaction) {
  if (teacherId == null) return;
  const { Teacher } = getModels();
  const teacher = await Teacher.findByPk(teacherId, transaction ? { transaction } : {});
  if (!teacher) throw new AppError('NOT_FOUND', 'Không tìm thấy giảng viên', 404);
}

function includeTeacher() {
  const { Teacher, User } = getModels();
  return [
    {
      model: Teacher,
      attributes: ['id', 'teacherCode'],
      required: false,
      include: [{ model: User, as: 'user', attributes: ['id', 'fullName'], required: false }],
    },
  ];
}

function serializeCourse(course) {
  const teacher = course.Teacher;
  return {
    id: course.id,
    courseCode: course.courseCode,
    courseName: course.courseName,
    credits: course.credits,
    teacherId: course.teacherId,
    description: course.description,
    createdAt: course.createdAt,
    updatedAt: course.updatedAt,
    teacher: teacher
      ? {
          id: teacher.id,
          teacherCode: teacher.teacherCode,
          fullName: teacher.user?.fullName ?? null,
        }
      : null,
  };
}

async function list(actor, query, scope) {
  const { Course } = getModels();
  const pagination = parsePagination(query);
  const where = {};

  if (query.q) {
    const like = '%' + query.q + '%';
    where[Op.or] = [
      { courseCode: { [Op.like]: like } },
      { courseName: { [Op.like]: like } },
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
    where.teacherId = teacherId;
  }

  const sortBy = SORT_FIELDS[pagination.sortBy] || 'id';
  const { rows, count } = await Course.findAndCountAll({
    where,
    include: includeTeacher(),
    order: [[sortBy, pagination.sortOrder.toUpperCase()]],
    limit: pagination.limit,
    offset: pagination.offset,
    distinct: true,
  });

  return {
    rows: rows.map(serializeCourse),
    meta: { page: pagination.page, pageSize: pagination.pageSize, total: count },
  };
}

async function get(actor, id, scope) {
  const course = await findCourseOrThrow(id, { include: includeTeacher() });
  await assertCourseScope(course, actor.id, scope);
  return serializeCourse(course);
}

async function create(actor, values, scope) {
  const { Course } = getModels();
  const createValues = { ...values };

  if (scope === 'own') {
    const teacherId = await requireTeacherId(actor.id);
    if (createValues.teacherId !== undefined && Number(createValues.teacherId) !== teacherId) {
      throw new AppError('FORBIDDEN', 'Scope own chỉ cho phép giao môn học cho chính giảng viên đang đăng nhập', 403);
    }
    createValues.teacherId = teacherId;
  }

  await ensureTeacherExists(createValues.teacherId);
  const course = await sequelize.transaction((transaction) =>
    Course.create(createValues, { transaction }),
  );

  emitChanged({ entity: 'course', action: 'created', ids: [course.id], actorId: actor.id });
  return get(actor, course.id, 'all');
}

async function update(actor, id, values, scope) {
  const course = await findCourseOrThrow(id);
  await assertCourseScope(course, actor.id, scope);

  if (scope === 'own' && values.teacherId !== undefined) {
    const teacherId = await requireTeacherId(actor.id);
    if (values.teacherId == null || Number(values.teacherId) !== teacherId) {
      throw new AppError('FORBIDDEN', 'Scope own không cho phép chuyển môn học cho giảng viên khác', 403);
    }
  }
  if (scope === 'all' && values.teacherId !== undefined) {
    await ensureTeacherExists(values.teacherId);
  }

  await sequelize.transaction((transaction) => course.update(values, { transaction }));
  emitChanged({ entity: 'course', action: 'updated', ids: [course.id], actorId: actor.id });
  return get(actor, course.id, scope);
}

async function remove(actor, id, scope) {
  const result = await sequelize.transaction(async (transaction) => {
    const course = await findCourseOrThrow(id, { transaction, lock: transaction.LOCK.UPDATE });
    await assertCourseScope(course, actor.id, scope, transaction);
    await course.destroy({ transaction });
    return { id: course.id, deleted: true };
  });

  emitChanged({ entity: 'course', action: 'deleted', ids: [result.id], actorId: actor.id });
  return result;
}

module.exports = { list, get, create, update, remove };

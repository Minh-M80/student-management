const { Op } = require('sequelize');
const { sequelize } = require('../../core/db');
const { emitChanged } = require('../../core/events');
const AppError = require('../../core/utils/AppError');
const { parsePagination } = require('../../core/utils/pagination');

const SORT_FIELDS = Object.freeze({
  id: 'id',
  midtermScore: 'midtermScore',
  finalScore: 'finalScore',
  totalScore: 'totalScore',
  updatedAt: 'updatedAt',
});

function getModels() {
  const { Grade, Enrollment, Student, Course, User, Class } = sequelize.models;
  if (!Grade || !Enrollment || !Student || !Course || !User || !Class) {
    throw new Error('Academic grade models are not loaded.');
  }
  return { Grade, Enrollment, Student, Course, User, Class };
}

function gradeIncludes({ studentWhere = {}, enrollmentWhere = {} } = {}) {
  const { Enrollment, Student, Course, User, Class } = getModels();
  const studentInclude = {
    model: Student,
    attributes: ['id', 'studentCode', 'userId', 'classId'],
    required: true,
    include: [
      { model: User, as: 'user', attributes: ['id', 'fullName'], required: false },
      { model: Class, as: 'class', attributes: ['id', 'classCode', 'className'], required: false },
    ],
  };
  if (Object.keys(studentWhere).length) studentInclude.where = studentWhere;

  const include = {
    model: Enrollment,
    attributes: ['id', 'studentId', 'courseId', 'semester'],
    required: true,
    include: [
      studentInclude,
      {
        model: Course,
        attributes: ['id', 'courseCode', 'courseName', 'credits'],
        required: true,
      },
    ],
  };

  if (Object.keys(enrollmentWhere).length) include.where = enrollmentWhere;
  return [include];
}

function buildGradeFilters(query, scope, actorId) {
  const studentWhere = {};
  const enrollmentWhere = {};

  if (scope === 'own') {
    // Ignore query.studentId for own scope; the caller cannot select another student's records.
    studentWhere.userId = actorId;
  } else if (query.studentId !== undefined) {
    studentWhere.id = query.studentId;
  }

  if (query.classId !== undefined) studentWhere.classId = query.classId;
  if (query.courseId !== undefined) enrollmentWhere.courseId = query.courseId;
  if (query.semester !== undefined) enrollmentWhere.semester = query.semester;

  return { studentWhere, enrollmentWhere };
}

function asScore(value) {
  return value == null ? null : Number(value);
}

function calculateTotalScore(midtermScore, finalScore) {
  if (midtermScore == null || finalScore == null) return null;

  const midtermHundredths = Math.round(Number(midtermScore) * 100);
  const finalHundredths = Math.round(Number(finalScore) * 100);
  const totalHundredths = Math.round((midtermHundredths * 40 + finalHundredths * 60) / 100);
  return totalHundredths / 100;
}

function classifyTotalScore(totalScore) {
  if (totalScore == null) return { letterGrade: null, note: null };
  if (totalScore < 4) return { letterGrade: 'F', note: 'Trượt môn' };
  if (totalScore < 7) return { letterGrade: 'C', note: 'Đồ án trung bình' };
  if (totalScore < 8.5) return { letterGrade: 'B', note: 'Đồ án khá' };
  return { letterGrade: 'A', note: 'Đồ án giỏi' };
}

function serializeGrade(grade) {
  const enrollment = grade.Enrollment;
  const student = enrollment?.Student;
  const course = enrollment?.Course;
  const totalScore = asScore(grade.totalScore);
  const classification = classifyTotalScore(totalScore);

  return {
    id: grade.id,
    enrollmentId: grade.enrollmentId,
    studentId: enrollment?.studentId ?? null,
    courseId: enrollment?.courseId ?? null,
    semester: enrollment?.semester ?? null,
    midtermScore: asScore(grade.midtermScore),
    finalScore: asScore(grade.finalScore),
    totalScore,
    letterGrade: classification.letterGrade,
    note: totalScore == null ? grade.note : classification.note,
    updatedAt: grade.updatedAt,
    student: student
      ? {
          id: student.id,
          studentCode: student.studentCode,
          fullName: student.user?.fullName ?? null,
          class: student.class
            ? {
                id: student.class.id,
                classCode: student.class.classCode,
                className: student.class.className,
              }
            : null,
        }
      : null,
    course: course
      ? {
          id: course.id,
          courseCode: course.courseCode,
          courseName: course.courseName,
          credits: course.credits,
        }
      : null,
  };
}

async function findStudentForActor(actorId, transaction) {
  const { Student } = getModels();
  const student = await Student.findOne({
    where: { userId: actorId },
    attributes: ['id', 'userId'],
    ...(transaction ? { transaction } : {}),
  });
  return student;
}

async function assertOwnEnrollment(student, actorId, scope) {
  if (scope === 'own' && Number(student.userId) !== Number(actorId)) {
    throw new AppError('FORBIDDEN', 'Bạn chỉ được thao tác với đăng ký và điểm của mình', 403);
  }
}

async function listGrades(actor, query, scope) {
  const { Grade } = getModels();
  const pagination = parsePagination(query);
  const sortBy = SORT_FIELDS[pagination.sortBy] || 'id';
  const { rows, count } = await Grade.findAndCountAll({
    include: gradeIncludes(buildGradeFilters(query, scope, actor.id)),
    order: [[sortBy, pagination.sortOrder.toUpperCase()]],
    limit: pagination.limit,
    offset: pagination.offset,
    distinct: true,
  });

  return {
    rows: rows.map(serializeGrade),
    meta: { page: pagination.page, pageSize: pagination.pageSize, total: count },
  };
}

async function summary(actor, query, scope) {
  const { Grade, Student } = getModels();
  let studentId = query.studentId;

  if (scope === 'own') {
    const student = await findStudentForActor(actor.id);
    if (!student) throw new AppError('NOT_FOUND', 'Không tìm thấy hồ sơ sinh viên', 404);
    studentId = Number(student.id);
  } else {
    if (studentId === undefined) {
      throw new AppError('VALIDATION_ERROR', 'Cần cung cấp studentId', 400, [
        { field: 'studentId', message: 'studentId là bắt buộc với scope all.' },
      ]);
    }
    const student = await Student.findByPk(studentId, { attributes: ['id'] });
    if (!student) throw new AppError('NOT_FOUND', 'Không tìm thấy sinh viên', 404);
  }

  const { studentWhere, enrollmentWhere } = buildGradeFilters(
    { ...query, studentId },
    'all',
    actor.id,
  );
  studentWhere.id = studentId;

  const grades = await Grade.findAll({
    attributes: ['totalScore'],
    where: { totalScore: { [Op.ne]: null } },
    include: gradeIncludes({ studentWhere, enrollmentWhere }),
  });

  let weightedScore = 0;
  let totalCredits = 0;
  let gradedCourseCount = 0;
  for (const grade of grades) {
    const score = Number(grade.totalScore);
    const credits = Number(grade.Enrollment?.Course?.credits);
    if (!Number.isFinite(score) || !Number.isFinite(credits) || credits <= 0) continue;
    weightedScore += score * credits;
    totalCredits += credits;
    gradedCourseCount += 1;
  }

  return {
    studentId,
    semester: query.semester ?? null,
    averageScore: totalCredits ? Number((weightedScore / totalCredits).toFixed(2)) : null,
    totalCredits,
    gradedCourseCount,
  };
}

async function createEnrollment(actor, values, scope) {
  const { Enrollment, Student, Course } = getModels();
  return sequelize.transaction(async (transaction) => {
    const student = await Student.findByPk(values.studentId, {
      attributes: ['id', 'userId'],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!student) throw new AppError('NOT_FOUND', 'Không tìm thấy sinh viên', 404);
    await assertOwnEnrollment(student, actor.id, scope);

    const course = await Course.findByPk(values.courseId, {
      attributes: ['id'],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!course) throw new AppError('NOT_FOUND', 'Không tìm thấy môn học', 404);

    const duplicate = await Enrollment.findOne({
      where: values,
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (duplicate) {
      throw new AppError('CONFLICT', 'Sinh viên đã đăng ký môn học trong học kỳ này', 409);
    }

    const enrollment = await Enrollment.create(values, { transaction });
    return {
      id: enrollment.id,
      studentId: enrollment.studentId,
      courseId: enrollment.courseId,
      semester: enrollment.semester,
    };
  });
}

async function removeEnrollment(actor, id, scope) {
  const { Enrollment, Student, Grade } = getModels();
  const result = await sequelize.transaction(async (transaction) => {
    const enrollment = await Enrollment.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!enrollment) throw new AppError('NOT_FOUND', 'Không tìm thấy đăng ký học phần', 404);

    const student = await Student.findByPk(enrollment.studentId, {
      attributes: ['id', 'userId'],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!student) throw new AppError('NOT_FOUND', 'Không tìm thấy sinh viên', 404);
    await assertOwnEnrollment(student, actor.id, scope);

    const grade = await Grade.findOne({
      where: { enrollmentId: enrollment.id },
      attributes: ['id'],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    await enrollment.destroy({ transaction });

    return { id: enrollment.id, deletedGradeId: grade ? grade.id : null };
  });

  if (result.deletedGradeId !== null) {
    emitChanged({
      entity: 'grade',
      action: 'deleted',
      ids: [result.deletedGradeId],
      actorId: actor.id,
    });
  }

  return { id: result.id, deleted: true };
}

async function updateGrade(actor, enrollmentId, values, scope) {
  const { Enrollment, Student, Grade } = getModels();
  const changes = {};
  for (const field of ['midtermScore', 'finalScore', 'note']) {
    if (values[field] !== undefined) changes[field] = values[field];
  }

  const result = await sequelize.transaction(async (transaction) => {
    const enrollment = await Enrollment.findByPk(enrollmentId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!enrollment) throw new AppError('NOT_FOUND', 'Không tìm thấy đăng ký học phần', 404);

    const student = await Student.findByPk(enrollment.studentId, {
      attributes: ['id', 'userId'],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!student) throw new AppError('NOT_FOUND', 'Không tìm thấy sinh viên', 404);
    await assertOwnEnrollment(student, actor.id, scope);

    let grade = await Grade.findOne({
      where: { enrollmentId: enrollment.id },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (values.midtermScore !== undefined || values.finalScore !== undefined) {
      const nextMidtermScore = changes.midtermScore !== undefined
        ? changes.midtermScore
        : grade?.midtermScore ?? null;
      const nextFinalScore = changes.finalScore !== undefined
        ? changes.finalScore
        : grade?.finalScore ?? null;
      changes.note = classifyTotalScore(
        calculateTotalScore(nextMidtermScore, nextFinalScore),
      ).note;
    }

    let action = 'updated';
    if (grade) {
      await grade.update(changes, { transaction });
    } else {
      grade = await Grade.create({ enrollmentId: enrollment.id, ...changes }, { transaction });
      action = 'created';
    }

    return { gradeId: grade.id, action };
  });

  emitChanged({ entity: 'grade', action: result.action, ids: [result.gradeId], actorId: actor.id });

  const grade = await Grade.findByPk(result.gradeId, {
    include: gradeIncludes(),
  });
  if (!grade) throw new AppError('NOT_FOUND', 'Không tìm thấy điểm sau khi lưu', 404);
  return serializeGrade(grade);
}

module.exports = { listGrades, summary, createEnrollment, removeEnrollment, updateGrade };

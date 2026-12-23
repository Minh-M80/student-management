const { Op, QueryTypes } = require('sequelize');

const STUDENT_SELECT = `
  SELECT
    s.id AS id,
    s.user_id AS userId,
    s.student_code AS studentCode,
    u.full_name AS fullName,
    u.email AS email,
    c.class_code AS classCode,
    c.class_name AS className,
    s.status AS status
  FROM students AS s
  LEFT JOIN users AS u ON u.id = s.user_id
  LEFT JOIN classes AS c ON c.id = s.class_id
`;

const COURSE_SELECT = `
  SELECT
    c.id AS id,
    c.course_code AS courseCode,
    c.course_name AS courseName,
    c.credits AS credits,
    c.description AS description,
    u.full_name AS teacherName
  FROM courses AS c
  LEFT JOIN teachers AS t ON t.id = c.teacher_id
  LEFT JOIN users AS u ON u.id = t.user_id
`;

const TEACHER_SELECT = `
  SELECT
    t.id AS id,
    t.user_id AS userId,
    t.teacher_code AS teacherCode,
    u.full_name AS fullName,
    t.department AS department,
    t.degree AS degree,
    t.specialization AS specialization
  FROM teachers AS t
  LEFT JOIN users AS u ON u.id = t.user_id
`;

const CLASS_SELECT = `
  SELECT
    c.id AS id,
    c.class_code AS classCode,
    c.class_name AS className,
    c.school_year AS schoolYear,
    t.user_id AS ownerUserId
  FROM classes AS c
  LEFT JOIN teachers AS t ON t.id = c.homeroom_teacher_id
`;

function normalizeIds(ids) {
  const values = Array.isArray(ids) ? ids : ids === undefined || ids === null ? [] : [ids];
  return [...new Set(values.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))];
}

function getSequelize(models) {
  const model = models.Product || models.Student || models.User || models.Teacher || models.Class;
  if (!model?.sequelize) throw new Error('No loaded Sequelize model is available for search sync.');
  return model.sequelize;
}

async function queryRows(models, sql, replacements = {}) {
  return getSequelize(models).query(sql, {
    replacements,
    type: QueryTypes.SELECT,
  });
}

function buildWhere(primaryKey, { ids, afterId }) {
  if (ids) return { [primaryKey]: { [Op.in]: ids } };
  if (afterId !== undefined && afterId !== null) {
    return { [primaryKey]: { [Op.gt]: afterId } };
  }
  return undefined;
}

function withLimit(options, limit) {
  if (limit !== undefined && limit !== null) options.limit = limit;
  return options;
}

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function toPlain(record) {
  return typeof record?.get === 'function' ? record.get({ plain: true }) : record;
}

function toProductDocument(record) {
  const product = toPlain(record);
  const productId = Number(product.ProductID);

  return {
    ProductID: productId,
    ProductName: product.ProductName,
    PathImage: product.PathImage ?? null,
    ProductType: product.ProductType,
    Quantity: toNumber(product.Quantity),
    Unit: product.Unit,
    Price: toNumber(product.Price),
    Description: product.Description ?? null,
    CreateDate: product.CreateDate ?? null,
    UpdateDate: product.UpdateDate ?? null,
    ProductCode: `SP${String(productId).padStart(6, '0')}`,
  };
}

async function fetchProducts(models, options) {
  const Product = models.Product;
  if (!Product) throw new Error('Product model is not loaded.');

  const query = withLimit(
    {
      where: buildWhere('ProductID', options),
      order: [['ProductID', 'ASC']],
      raw: true,
    },
    options.limit,
  );
  if (!query.where) delete query.where;

  const rows = await Product.findAll(query);
  return rows.map(toProductDocument);
}

async function fetchClassDetails(models, classIds) {
  if (classIds.length === 0) return new Map();

  let rows;
  if (models.Class) {
    rows = await models.Class.findAll({
      where: { id: { [Op.in]: classIds } },
      attributes: ['id', 'classCode', 'className'],
      raw: true,
    });
  } else {
    rows = await queryRows(
      models,
      'SELECT id, class_code AS classCode, class_name AS className FROM classes WHERE id IN (:ids)',
      { ids: classIds },
    );
  }

  return new Map(rows.map((row) => [Number(row.id), row]));
}

function toStudentDocument(record, classDetails = new Map()) {
  const student = toPlain(record);
  const associatedClass = student.class || student.Class;
  const classInfo = associatedClass || classDetails.get(Number(student.classId));
  const user = student.user || student.User || {};

  return {
    id: Number(student.id),
    userId: Number(student.userId),
    studentCode: student.studentCode,
    fullName: user.fullName ?? student.fullName ?? null,
    email: user.email ?? student.email ?? null,
    classCode: classInfo?.classCode ?? student.classCode ?? null,
    className: classInfo?.className ?? student.className ?? null,
    status: student.status,
  };
}

async function fetchStudentsWithSql(models, options) {
  const replacements = {};
  let sql;

  if (options.ids) {
    sql = `${STUDENT_SELECT} WHERE s.id IN (:ids) ORDER BY s.id ASC`;
    replacements.ids = options.ids;
  } else if (options.afterId !== undefined && options.afterId !== null) {
    sql = `${STUDENT_SELECT} WHERE s.id > :afterId ORDER BY s.id ASC LIMIT :limit`;
    replacements.afterId = options.afterId;
    replacements.limit = options.limit;
  } else {
    sql = `${STUDENT_SELECT} ORDER BY s.id ASC LIMIT :limit`;
    replacements.limit = options.limit;
  }

  const rows = await queryRows(models, sql, replacements);
  return rows.map((row) => toStudentDocument(row));
}

async function fetchStudents(models, options) {
  const Student = models.Student;
  if (!Student) throw new Error('Student model is not loaded.');

  const userAssociation = Student.associations?.user;
  if (!userAssociation || !models.User) return fetchStudentsWithSql(models, options);

  const include = [
    { model: models.User, as: userAssociation.as, attributes: ['fullName', 'email'], required: false },
  ];
  const classAssociation = Student.associations?.class;
  if (classAssociation && models.Class) {
    include.push({
      model: models.Class,
      as: classAssociation.as,
      attributes: ['classCode', 'className'],
      required: false,
    });
  }

  const query = withLimit(
    {
      where: buildWhere('id', options),
      attributes: ['id', 'userId', 'studentCode', 'classId', 'status'],
      include,
      order: [['id', 'ASC']],
    },
    options.limit,
  );
  if (!query.where) delete query.where;

  const rows = await Student.findAll(query);
  if (classAssociation && models.Class) return rows.map((row) => toStudentDocument(row));

  const classIds = normalizeIds(rows.map((row) => toPlain(row).classId));
  const classDetails = await fetchClassDetails(models, classIds);
  return rows.map((row) => toStudentDocument(row, classDetails));
}

async function fetchTeacherNames(models, teacherIds) {
  if (teacherIds.length === 0) return new Map();

  const Teacher = models.Teacher;
  const User = models.User;
  const userAssociation = Teacher?.associations?.user;
  if (Teacher && User && userAssociation) {
    const rows = await Teacher.findAll({
      where: { id: { [Op.in]: teacherIds } },
      attributes: ['id'],
      include: [{ model: User, as: userAssociation.as, attributes: ['fullName'], required: false }],
    });
    return new Map(
      rows.map((record) => {
        const teacher = toPlain(record);
        const user = teacher[userAssociation.as] || {};
        return [Number(teacher.id), user.fullName ?? null];
      }),
    );
  }

  const rows = await queryRows(
    models,
    `SELECT t.id AS id, u.full_name AS fullName
     FROM teachers AS t
     LEFT JOIN users AS u ON u.id = t.user_id
     WHERE t.id IN (:ids)`,
    { ids: teacherIds },
  );
  return new Map(rows.map((row) => [Number(row.id), row.fullName ?? null]));
}

function toCourseDocument(record, teacherNames = new Map()) {
  const course = toPlain(record);
  const id = Number(course.id);
  const teacherId = course.teacherId ?? course.teacher_id;

  return {
    id,
    courseCode: course.courseCode ?? course.course_code,
    courseName: course.courseName ?? course.course_name,
    description: course.description ?? null,
    teacherName: course.teacherName ?? teacherNames.get(Number(teacherId)) ?? null,
    credits: toNumber(course.credits),
  };
}

async function fetchCoursesWithSql(models, options) {
  const replacements = {};
  let sql;

  if (options.ids) {
    sql = `${COURSE_SELECT} WHERE c.id IN (:ids) ORDER BY c.id ASC`;
    replacements.ids = options.ids;
  } else if (options.afterId !== undefined && options.afterId !== null) {
    sql = `${COURSE_SELECT} WHERE c.id > :afterId ORDER BY c.id ASC LIMIT :limit`;
    replacements.afterId = options.afterId;
    replacements.limit = options.limit;
  } else {
    sql = `${COURSE_SELECT} ORDER BY c.id ASC LIMIT :limit`;
    replacements.limit = options.limit;
  }

  const rows = await queryRows(models, sql, replacements);
  return rows.map((row) => toCourseDocument(row));
}

async function fetchCourses(models, options) {
  const Course = models.Course;
  if (!Course) return fetchCoursesWithSql(models, options);

  const availableAttributes = Course.rawAttributes || {};
  const attributes = ['id', 'courseCode', 'courseName', 'credits', 'description', 'teacherId'].filter(
    (attribute) => availableAttributes[attribute],
  );
  if (!attributes.includes('id') || !attributes.includes('courseCode') || !attributes.includes('courseName')) {
    return fetchCoursesWithSql(models, options);
  }

  const query = withLimit(
    {
      where: buildWhere('id', options),
      attributes,
      order: [['id', 'ASC']],
      raw: true,
    },
    options.limit,
  );
  if (!query.where) delete query.where;

  const rows = await Course.findAll(query);
  const teacherIds = normalizeIds(rows.map((row) => row.teacherId ?? row.teacher_id));
  const teacherNames = await fetchTeacherNames(models, teacherIds);
  return rows.map((row) => toCourseDocument(row, teacherNames));
}

function toTeacherDocument(row) {
  return {
    id: Number(row.id),
    userId: Number(row.userId),
    teacherCode: row.teacherCode,
    fullName: row.fullName ?? null,
    department: row.department ?? null,
    degree: row.degree ?? null,
    specialization: row.specialization ?? null,
  };
}

async function fetchTeachers(models, options) {
  const replacements = {};
  let sql;

  if (options.ids) {
    sql = `${TEACHER_SELECT} WHERE t.id IN (:ids) ORDER BY t.id ASC`;
    replacements.ids = options.ids;
  } else if (options.afterId !== undefined && options.afterId !== null) {
    sql = `${TEACHER_SELECT} WHERE t.id > :afterId ORDER BY t.id ASC LIMIT :limit`;
    replacements.afterId = options.afterId;
    replacements.limit = options.limit;
  } else {
    sql = `${TEACHER_SELECT} ORDER BY t.id ASC LIMIT :limit`;
    replacements.limit = options.limit;
  }

  const rows = await queryRows(models, sql, replacements);
  return rows.map(toTeacherDocument);
}

async function fetchUsers(models, options) {
  const User = models.User;
  if (!User) throw new Error('User model is not loaded.');

  const query = withLimit(
    {
      where: buildWhere('id', options),
      attributes: ['id', 'username', 'fullName', 'email', 'status'],
      order: [['id', 'ASC']],
      raw: true,
    },
    options.limit,
  );
  if (!query.where) delete query.where;

  return User.findAll(query);
}

async function fetchClasses(models, options) {
  const replacements = {};
  let sql;

  if (options.ids) {
    sql = `${CLASS_SELECT} WHERE c.id IN (:ids) ORDER BY c.id ASC`;
    replacements.ids = options.ids;
  } else if (options.afterId !== undefined && options.afterId !== null) {
    sql = `${CLASS_SELECT} WHERE c.id > :afterId ORDER BY c.id ASC LIMIT :limit`;
    replacements.afterId = options.afterId;
    replacements.limit = options.limit;
  } else {
    sql = `${CLASS_SELECT} ORDER BY c.id ASC LIMIT :limit`;
    replacements.limit = options.limit;
  }

  const rows = await queryRows(models, sql, replacements);
  return rows.map((row) => ({
    id: Number(row.id),
    classCode: row.classCode,
    className: row.className,
    schoolYear: row.schoolYear ?? null,
    ownerUserId: row.ownerUserId === null ? null : Number(row.ownerUserId),
  }));
}

async function fetchDocuments(entity, models, options = {}) {
  const normalizedOptions = {
    ...options,
    ids: options.ids ? normalizeIds(options.ids) : undefined,
  };
  if (normalizedOptions.ids?.length === 0) return [];

  if (entity === 'product') return fetchProducts(models, normalizedOptions);
  if (entity === 'student') return fetchStudents(models, normalizedOptions);
  if (entity === 'course') return fetchCourses(models, normalizedOptions);
  if (entity === 'teacher') return fetchTeachers(models, normalizedOptions);
  if (entity === 'user') return fetchUsers(models, normalizedOptions);
  if (entity === 'class') return fetchClasses(models, normalizedOptions);
  throw new Error(`Unsupported search entity "${entity}".`);
}

module.exports = {
  fetchDocuments,
  normalizeIds,
};

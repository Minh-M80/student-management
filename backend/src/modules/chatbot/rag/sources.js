function plain(row) {
  return row?.get ? row.get({ plain: true }) : row;
}

function field(row, ...names) {
  for (const name of names) {
    if (row?.[name] !== undefined) return row[name];
  }
  return undefined;
}

function idString(value) {
  return value === undefined || value === null ? null : String(value);
}

function display(value, fallback = 'Chưa cập nhật') {
  return value === undefined || value === null || String(value).trim() === '' ? fallback : String(value).trim();
}

async function readRows(model) {
  if (!model) return null;
  const rows = await model.findAll({ raw: true, logging: false });
  return rows.map(plain);
}

function productDocuments(rows) {
  return rows.map((row) => {
    const id = field(row, 'ProductID', 'productId', 'id');
    const name = display(field(row, 'ProductName', 'productName', 'name'), `Sản phẩm ${id}`);
    const type = display(field(row, 'ProductType', 'productType', 'type'));
    const quantity = display(field(row, 'Quantity', 'quantity'), '0');
    const unit = display(field(row, 'Unit', 'unit'));
    const price = display(field(row, 'Price', 'price'), '0');
    const description = display(field(row, 'Description', 'description'), 'Không có mô tả.');

    return {
      sourceType: 'product',
      sourceId: idString(id),
      title: name,
      content: `Sản phẩm: ${name}. Loại: ${type}. Giá: ${price} đồng. Tồn kho: ${quantity} ${unit}. Mô tả: ${description}`,
      requiredPermission: 'product.read',
      ownerUserId: null,
    };
  }).filter((document) => document.sourceId !== null);
}

function courseDocuments(rows) {
  return rows.map((row) => {
    const id = field(row, 'id', 'courseId');
    const code = display(field(row, 'courseCode', 'course_code', 'code'), String(id));
    const name = display(field(row, 'courseName', 'course_name', 'name'), `Môn học ${code}`);
    const credits = display(field(row, 'credits'), 'Chưa xác định');
    const description = display(field(row, 'description'), 'Không có mô tả.');

    return {
      sourceType: 'course',
      sourceId: idString(id),
      title: `${code} – ${name}`,
      content: `Môn học ${code}: ${name}. Số tín chỉ: ${credits}. Mô tả: ${description}`,
      requiredPermission: 'course.read',
      ownerUserId: null,
    };
  }).filter((document) => document.sourceId !== null);
}

function classDocuments(rows) {
  return rows.map((row) => {
    const id = field(row, 'id', 'classId');
    const code = display(field(row, 'classCode', 'class_code', 'code'), String(id));
    const name = display(field(row, 'className', 'class_name', 'name'), `Lớp ${code}`);
    const schoolYear = display(field(row, 'schoolYear', 'school_year'), 'Chưa xác định');

    return {
      sourceType: 'class',
      sourceId: idString(id),
      title: `${code} – ${name}`,
      content: `Lớp ${code}: ${name}. Niên khóa: ${schoolYear}.`,
      requiredPermission: 'class.read',
      ownerUserId: null,
    };
  }).filter((document) => document.sourceId !== null);
}

function gradeDocuments({ grades, enrollments, students, courses, users }) {
  const enrollmentById = new Map(enrollments.map((row) => [
    idString(field(row, 'id', 'enrollmentId')),
    row,
  ]));
  const studentById = new Map(students.map((row) => [idString(field(row, 'id', 'studentId')), row]));
  const courseById = new Map((courses || []).map((row) => [idString(field(row, 'id', 'courseId')), row]));
  const userById = new Map((users || []).map((row) => [idString(field(row, 'id', 'userId')), row]));
  const gradesByUserId = new Map();

  for (const grade of grades) {
    const enrollment = enrollmentById.get(idString(field(grade, 'enrollmentId', 'enrollment_id')));
    if (!enrollment) continue;
    const student = studentById.get(idString(field(enrollment, 'studentId', 'student_id')));
    if (!student) continue;

    const ownerUserId = field(student, 'userId', 'user_id');
    if (ownerUserId === undefined || ownerUserId === null) continue;
    const courseId = field(enrollment, 'courseId', 'course_id');
    const course = courseById.get(idString(courseId));
    const courseCode = display(field(course, 'courseCode', 'course_code'), `Môn ${courseId}`);
    const courseName = display(field(course, 'courseName', 'course_name', 'name'), courseCode);
    const studentCode = display(field(student, 'studentCode', 'student_code'), `Sinh viên ${ownerUserId}`);
    const midterm = field(grade, 'midtermScore', 'midterm_score');
    const final = field(grade, 'finalScore', 'final_score');
    const total = field(grade, 'totalScore', 'total_score');
    const semester = display(field(enrollment, 'semester'), 'Chưa xác định');
    const note = field(grade, 'note');
    const details = [
      `Môn: ${courseCode} – ${courseName}`,
      `Học kỳ: ${semester}`,
      `Điểm giữa kỳ: ${display(midterm, 'Chưa có')}`,
      `Điểm cuối kỳ: ${display(final, 'Chưa có')}`,
      `Điểm tổng kết: ${display(total, 'Chưa có')}`,
    ];
    if (note) details.push(`Ghi chú: ${String(note).trim()}`);

    const current = gradesByUserId.get(idString(ownerUserId)) || { studentCode, details: [] };
    current.details.push(details.join('. '));
    gradesByUserId.set(idString(ownerUserId), current);
  }

  return students
    .filter((student) => field(student, 'userId', 'user_id') !== undefined && field(student, 'userId', 'user_id') !== null)
    .map((student) => {
      const ownerUserId = field(student, 'userId', 'user_id');
      const user = userById.get(idString(ownerUserId));
      const studentCode = display(field(student, 'studentCode', 'student_code'), `Sinh viên ${ownerUserId}`);
      const userName = display(field(user, 'fullName', 'full_name'), studentCode);
      const record = gradesByUserId.get(idString(ownerUserId));
      const details = record?.details.length ? record.details.join('\n') : 'Chưa có điểm được ghi nhận.';
      return {
        sourceType: 'grade',
        sourceId: idString(ownerUserId),
        title: `Bảng điểm cá nhân – ${studentCode}`,
        content: `Sinh viên: ${userName} (${studentCode}).\n${details}`,
        requiredPermission: 'grade.read',
        ownerUserId: Number(ownerUserId),
      };
    });
}

async function buildSourceDocuments(models) {
  const documents = [];
  const managedTypes = [];

  if (models.Product) {
    documents.push(...productDocuments(await readRows(models.Product)));
    managedTypes.push('product');
  }

  if (models.Course) {
    documents.push(...courseDocuments(await readRows(models.Course)));
    managedTypes.push('course');
  }

  if (models.Class) {
    documents.push(...classDocuments(await readRows(models.Class)));
    managedTypes.push('class');
  }

  if (models.Grade && models.Enrollment && models.Student) {
    const [grades, enrollments, students, courses, users] = await Promise.all([
      readRows(models.Grade),
      readRows(models.Enrollment),
      readRows(models.Student),
      readRows(models.Course),
      readRows(models.User),
    ]);
    documents.push(...gradeDocuments({ grades, enrollments, students, courses, users }));
    managedTypes.push('grade');
  }

  return { documents, managedTypes };
}

module.exports = {
  buildSourceDocuments,
  productDocuments,
  courseDocuments,
  classDocuments,
  gradeDocuments,
};

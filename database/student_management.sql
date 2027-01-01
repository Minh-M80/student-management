-- =====================================================================
-- STUDENT MANAGEMENT - MySQL 8.0.16+ (cần để CHECK constraint hoạt động)
-- Cách chạy:  mysql -u root -p < database/student_management.sql
-- Mật khẩu của TẤT CẢ tài khoản mẫu: 123456  (bcrypt cost 10)
-- Ghi chú đặt tên: bảng `products` giữ đúng tên cột theo đề (PascalCase),
-- các bảng còn lại dùng snake_case.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS student_management
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE student_management;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS chat_messages;
DROP TABLE IF EXISTS chat_sessions;
DROP TABLE IF EXISTS kb_chunks;
DROP TABLE IF EXISTS kb_documents;
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS grades;
DROP TABLE IF EXISTS enrollments;
DROP TABLE IF EXISTS courses;
DROP TABLE IF EXISTS students;
DROP TABLE IF EXISTS classes;
DROP TABLE IF EXISTS teachers;
DROP TABLE IF EXISTS refresh_tokens;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS role_permissions;
DROP TABLE IF EXISTS permissions;
DROP TABLE IF EXISTS roles;

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- 1. PHÂN QUYỀN ĐỘNG (RBAC)  -- owner: Minh
-- =====================================================================
CREATE TABLE roles (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code        VARCHAR(50)  NOT NULL,                 -- admin | teacher | student | user | ...
  name        VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  level       INT NOT NULL DEFAULT 1,                -- cấp bậc: chỉ được sửa role có level thấp hơn mình
  is_system   TINYINT(1) NOT NULL DEFAULT 0,         -- 1 = role hệ thống, không cho xóa
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_roles_code (code)
) ENGINE=InnoDB;

CREATE TABLE permissions (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code        VARCHAR(100) NOT NULL,                 -- dạng resource.action, vd: product.update
  resource    VARCHAR(50)  NOT NULL,
  action      VARCHAR(50)  NOT NULL,
  description VARCHAR(255) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_permissions_code (code),
  KEY idx_permissions_resource (resource)
) ENGINE=InnoDB;

CREATE TABLE role_permissions (
  role_id       INT UNSIGNED NOT NULL,
  permission_id INT UNSIGNED NOT NULL,
  scope         ENUM('own','all') NOT NULL DEFAULT 'all',  -- own = chỉ dữ liệu của chính mình
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_rp_perm FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username      VARCHAR(50)  NOT NULL,
  email         VARCHAR(150) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  full_name     VARCHAR(150) NOT NULL,
  phone         VARCHAR(20)  NULL,
  avatar        VARCHAR(500) NULL,
  role_id       INT UNSIGNED NOT NULL,
  status        ENUM('active','locked') NOT NULL DEFAULT 'active',
  last_login_at DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role (role_id),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB;

CREATE TABLE refresh_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     INT UNSIGNED NOT NULL,
  token_hash  CHAR(64) NOT NULL,                     -- sha256 của refresh token
  expires_at  DATETIME NOT NULL,
  revoked     TINYINT(1) NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_refresh_token_hash (token_hash),
  KEY idx_refresh_user (user_id),
  CONSTRAINT fk_refresh_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 2. HỒ SƠ GIẢNG VIÊN / SINH VIÊN  -- owner: Minh
-- =====================================================================
CREATE TABLE teachers (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id        INT UNSIGNED NOT NULL,
  teacher_code   VARCHAR(20)  NOT NULL,
  department     VARCHAR(100) NULL,
  degree         VARCHAR(50)  NULL,
  specialization VARCHAR(150) NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_teachers_user (user_id),
  UNIQUE KEY uq_teachers_code (teacher_code),
  CONSTRAINT fk_teachers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 3. LỚP / MÔN HỌC / ĐĂNG KÝ / ĐIỂM  -- owner: Thành
-- (bảng students nằm sau classes vì students.class_id tham chiếu classes)
-- =====================================================================
CREATE TABLE classes (
  id                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  class_code          VARCHAR(20)  NOT NULL,
  class_name          VARCHAR(150) NOT NULL,
  homeroom_teacher_id INT UNSIGNED NULL,
  school_year         VARCHAR(20)  NULL,             -- vd: 2024-2028
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_classes_code (class_code),
  CONSTRAINT fk_classes_teacher FOREIGN KEY (homeroom_teacher_id) REFERENCES teachers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE students (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id       INT UNSIGNED NOT NULL,
  student_code  VARCHAR(20)  NOT NULL,
  class_id      INT UNSIGNED NULL,
  date_of_birth DATE NULL,
  gender        ENUM('male','female','other') NULL,
  address       VARCHAR(255) NULL,
  enrolled_year YEAR NULL,
  status        ENUM('studying','reserved','graduated','dropped') NOT NULL DEFAULT 'studying',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_students_user (user_id),
  UNIQUE KEY uq_students_code (student_code),
  KEY idx_students_class (class_id),
  CONSTRAINT fk_students_user  FOREIGN KEY (user_id)  REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_students_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE courses (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  course_code VARCHAR(20)  NOT NULL,
  course_name VARCHAR(150) NOT NULL,
  credits     TINYINT UNSIGNED NOT NULL DEFAULT 3,
  teacher_id  INT UNSIGNED NULL,
  description TEXT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_courses_code (course_code),
  CONSTRAINT fk_courses_teacher FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE enrollments (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_id INT UNSIGNED NOT NULL,
  course_id  INT UNSIGNED NOT NULL,
  semester   VARCHAR(20) NOT NULL,                   -- vd: 2025-HK1
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_enroll (student_id, course_id, semester),
  CONSTRAINT fk_enroll_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_enroll_course  FOREIGN KEY (course_id)  REFERENCES courses(id)  ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE grades (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  enrollment_id INT UNSIGNED NOT NULL,
  midterm_score DECIMAL(4,2) NULL,
  final_score   DECIMAL(4,2) NULL,
  total_score   DECIMAL(4,2) GENERATED ALWAYS AS (ROUND(midterm_score * 0.4 + final_score * 0.6, 2)) STORED,
  note          VARCHAR(255) NULL,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_grades_enrollment (enrollment_id),
  CONSTRAINT chk_grades_mid   CHECK (midterm_score IS NULL OR (midterm_score BETWEEN 0 AND 10)),
  CONSTRAINT chk_grades_final CHECK (final_score   IS NULL OR (final_score   BETWEEN 0 AND 10)),
  CONSTRAINT fk_grades_enroll FOREIGN KEY (enrollment_id) REFERENCES enrollments(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 4. MODULE PRODUCT  -- owner: Dũng  (tên cột đúng theo đề bài)
-- =====================================================================
CREATE TABLE products (
  ProductID   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  ProductName VARCHAR(255) NOT NULL,
  PathImage   VARCHAR(500) NULL,
  ProductType VARCHAR(100) NOT NULL,
  Quantity    INT NOT NULL DEFAULT 0,
  Unit        VARCHAR(50)  NOT NULL,
  Price       DECIMAL(15,2) NOT NULL DEFAULT 0,
  Description TEXT NULL,
  CreateDate  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdateDate  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (ProductID),
  KEY idx_products_type (ProductType),
  KEY idx_products_name (ProductName),
  FULLTEXT KEY ft_products_search (ProductName, Description),
  CONSTRAINT chk_products_qty   CHECK (Quantity >= 0),
  CONSTRAINT chk_products_price CHECK (Price >= 0)
) ENGINE=InnoDB;

-- =====================================================================
-- 5. NHẬT KÝ  -- owner: Minh
-- =====================================================================
CREATE TABLE audit_logs (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     INT UNSIGNED NULL,
  action      VARCHAR(50)  NOT NULL,                 -- create | update | delete | login | ...
  resource    VARCHAR(50)  NOT NULL,
  resource_id VARCHAR(50)  NULL,
  detail      JSON NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_user (user_id),
  KEY idx_audit_resource (resource, resource_id)
) ENGINE=InnoDB;

-- =====================================================================
-- 6. AI: KNOWLEDGE BASE (RAG) + CHATBOT  -- owner: Thành
-- =====================================================================
CREATE TABLE kb_documents (
  id                    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  source_type           VARCHAR(50)  NOT NULL,       -- faq | regulation | product | course | class | upload
  source_id             VARCHAR(50)  NULL,           -- id bản ghi gốc (nếu sinh tự động từ DB)
  title                 VARCHAR(255) NOT NULL,
  content               MEDIUMTEXT   NOT NULL,
  required_permission   VARCHAR(100) NULL,           -- NULL = ai đăng nhập cũng xem được; vd: product.read
  owner_user_id         INT UNSIGNED NULL,           -- NOT NULL = tài liệu riêng của 1 user (vd: bảng điểm cá nhân)
  created_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_kb_source (source_type, source_id),
  KEY idx_kb_owner (owner_user_id)
) ENGINE=InnoDB;

CREATE TABLE kb_chunks (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  document_id INT UNSIGNED NOT NULL,
  chunk_index INT NOT NULL,
  content     TEXT NOT NULL,
  embedding   JSON NULL,                             -- mảng số thực; tính cosine trong Node.js
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_chunk (document_id, chunk_index),
  CONSTRAINT fk_chunks_doc FOREIGN KEY (document_id) REFERENCES kb_documents(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE chat_sessions (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    INT UNSIGNED NOT NULL,
  title      VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_chat_sessions_user (user_id),
  CONSTRAINT fk_chat_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE chat_messages (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id BIGINT UNSIGNED NOT NULL,
  role       ENUM('user','assistant') NOT NULL,
  content    TEXT NOT NULL,
  sources    JSON NULL,                              -- [{documentId,title,chunkIndex,score}]
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_chat_messages_session (session_id),
  CONSTRAINT fk_chat_messages_session FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- DỮ LIỆU MẪU
-- =====================================================================

-- ---------- Roles ----------
INSERT INTO roles (code, name, description, level, is_system) VALUES
('admin',   'Quản trị viên', 'Toàn quyền hệ thống, chỉnh được quyền của các role thấp hơn', 100, 1),
('teacher', 'Giảng viên',    'Quản lý sinh viên, lớp, môn, điểm',                             50, 1),
('student', 'Sinh viên',     'Xem/sửa hồ sơ của chính mình, xem điểm của mình',               10, 1),
('user',    'Người dùng',    'Tài khoản thường: xem tin tức, dùng tìm kiếm và chatbot',       1, 1);

-- ---------- Permissions (resource.action) ----------
INSERT INTO permissions (code, resource, action, description) VALUES
('user.read','user','read','Xem danh sách/chi tiết người dùng'),
('user.create','user','create','Tạo người dùng'),
('user.update','user','update','Sửa người dùng'),
('user.delete','user','delete','Xóa người dùng'),
('role.read','role','read','Xem role và quyền'),
('role.create','role','create','Tạo role'),
('role.update','role','update','Sửa thông tin role'),
('role.delete','role','delete','Xóa role'),
('role.manage_permissions','role','manage_permissions','Gán/gỡ quyền cho role'),
('student.read','student','read','Xem sinh viên'),
('student.create','student','create','Thêm sinh viên'),
('student.update','student','update','Sửa sinh viên'),
('student.delete','student','delete','Xóa sinh viên'),
('teacher.read','teacher','read','Xem giảng viên'),
('teacher.create','teacher','create','Thêm giảng viên'),
('teacher.update','teacher','update','Sửa giảng viên'),
('teacher.delete','teacher','delete','Xóa giảng viên'),
('class.read','class','read','Xem lớp'),
('class.create','class','create','Thêm lớp'),
('class.update','class','update','Sửa lớp'),
('class.delete','class','delete','Xóa lớp'),
('course.read','course','read','Xem môn học'),
('course.create','course','create','Thêm môn học'),
('course.update','course','update','Sửa môn học'),
('course.delete','course','delete','Xóa môn học'),
('grade.read','grade','read','Xem điểm'),
('grade.update','grade','update','Nhập/sửa điểm'),
('product.read','product','read','Xem tin tức'),
('product.create','product','create','Đăng tin tức'),
('product.update','product','update','Sửa tin tức'),
('product.delete','product','delete','Xóa tin tức (1 hoặc nhiều)'),
('product.duplicate','product','duplicate','Sao chép tin tức (1 hoặc nhiều)'),
('product.import','product','import','Nhập dữ liệu tin tức'),
('product.export','product','export','Xuất dữ liệu tin tức'),
('chatbot.use','chatbot','use','Dùng chatbot hỏi đáp'),
('search.use','search','use','Dùng tìm kiếm nâng cao'),
('kb.manage','kb','manage','Quản lý cơ sở tri thức của chatbot'),
('audit.read','audit','read','Xem nhật ký hệ thống');

-- ---------- Gán quyền cho role ----------
-- admin: toàn bộ quyền, phạm vi all
INSERT INTO role_permissions (role_id, permission_id, scope)
SELECT r.id, p.id, 'all' FROM roles r CROSS JOIN permissions p WHERE r.code = 'admin';

-- teacher: phạm vi all
INSERT INTO role_permissions (role_id, permission_id, scope)
SELECT r.id, p.id, 'all' FROM roles r JOIN permissions p
  ON p.code IN ('student.read','student.update','student.create',
                'class.read','class.update',
                'course.read','grade.read','grade.update',
                'teacher.read',
                'product.read',
                'chatbot.use','search.use')
WHERE r.code = 'teacher';
-- teacher: phạm vi own (chỉ hồ sơ / môn của mình)
INSERT INTO role_permissions (role_id, permission_id, scope)
SELECT r.id, p.id, 'own' FROM roles r JOIN permissions p
  ON p.code IN ('teacher.update','course.update')
WHERE r.code = 'teacher';

-- student
INSERT INTO role_permissions (role_id, permission_id, scope)
SELECT r.id, p.id, 'all' FROM roles r JOIN permissions p
  ON p.code IN ('class.read','course.read','product.read','chatbot.use','search.use')
WHERE r.code = 'student';
INSERT INTO role_permissions (role_id, permission_id, scope)
SELECT r.id, p.id, 'own' FROM roles r JOIN permissions p
  ON p.code IN ('student.read','student.update','grade.read')
WHERE r.code = 'student';

-- user (người dùng thường)
INSERT INTO role_permissions (role_id, permission_id, scope)
SELECT r.id, p.id, 'all' FROM roles r JOIN permissions p
  ON p.code IN ('product.read','chatbot.use','search.use')
WHERE r.code = 'user';

-- ---------- Users (mật khẩu: 123456) ----------
INSERT INTO users (username, email, password_hash, full_name, phone, role_id) VALUES
('admin',     'admin@school.edu.vn',     '$2b$10$5hSPY8rYjrtaJkevascRmealx1WVUeHz9oFPurJWN4ustArJKtqnq', 'Quản Trị Viên',     '0900000001', (SELECT id FROM roles WHERE code='admin')),
('gv_an',     'an.nguyen@school.edu.vn', '$2b$10$5hSPY8rYjrtaJkevascRmealx1WVUeHz9oFPurJWN4ustArJKtqnq', 'Nguyễn Văn An',     '0900000002', (SELECT id FROM roles WHERE code='teacher')),
('gv_binh',   'binh.tran@school.edu.vn', '$2b$10$5hSPY8rYjrtaJkevascRmealx1WVUeHz9oFPurJWN4ustArJKtqnq', 'Trần Thị Bình',     '0900000003', (SELECT id FROM roles WHERE code='teacher')),
('sv_minh',   'minh@student.edu.vn',     '$2b$10$5hSPY8rYjrtaJkevascRmealx1WVUeHz9oFPurJWN4ustArJKtqnq', 'Minh',             '0900000004', (SELECT id FROM roles WHERE code='student')),
('sv_dung',   'dung@student.edu.vn',     '$2b$10$5hSPY8rYjrtaJkevascRmealx1WVUeHz9oFPurJWN4ustArJKtqnq', 'Dũng',             '0900000005', (SELECT id FROM roles WHERE code='student')),
('sv_thanh',  'thanh@student.edu.vn',    '$2b$10$5hSPY8rYjrtaJkevascRmealx1WVUeHz9oFPurJWN4ustArJKtqnq', 'Thành',            '0900000006', (SELECT id FROM roles WHERE code='student')),
('sv_lan',    'lan@student.edu.vn',      '$2b$10$5hSPY8rYjrtaJkevascRmealx1WVUeHz9oFPurJWN4ustArJKtqnq', 'Phạm Thị Lan',     '0900000007', (SELECT id FROM roles WHERE code='student')),
('guest01',   'guest01@gmail.com',       '$2b$10$5hSPY8rYjrtaJkevascRmealx1WVUeHz9oFPurJWN4ustArJKtqnq', 'Khách Tham Quan',  '0900000008', (SELECT id FROM roles WHERE code='user'));

-- ---------- Teachers ----------
INSERT INTO teachers (user_id, teacher_code, department, degree, specialization) VALUES
((SELECT id FROM users WHERE username='gv_an'),   'GV001', 'Công nghệ thông tin', 'Thạc sĩ',  'Lập trình web, cơ sở dữ liệu'),
((SELECT id FROM users WHERE username='gv_binh'), 'GV002', 'Công nghệ thông tin', 'Tiến sĩ',  'Trí tuệ nhân tạo, xử lý ngôn ngữ tự nhiên');

-- ---------- Classes ----------
INSERT INTO classes (class_code, class_name, homeroom_teacher_id, school_year) VALUES
('CNTT01', 'Công nghệ thông tin 01', (SELECT id FROM teachers WHERE teacher_code='GV001'), '2023-2027'),
('CNTT02', 'Công nghệ thông tin 02', (SELECT id FROM teachers WHERE teacher_code='GV002'), '2023-2027');

-- ---------- Students ----------
INSERT INTO students (user_id, student_code, class_id, date_of_birth, gender, address, enrolled_year, status) VALUES
((SELECT id FROM users WHERE username='sv_minh'),  'SV001', (SELECT id FROM classes WHERE class_code='CNTT01'), '2004-03-15', 'male',   'Hải Phòng', 2023, 'studying'),
((SELECT id FROM users WHERE username='sv_dung'),  'SV002', (SELECT id FROM classes WHERE class_code='CNTT01'), '2004-07-22', 'male',   'Hà Nội',    2023, 'studying'),
((SELECT id FROM users WHERE username='sv_thanh'), 'SV003', (SELECT id FROM classes WHERE class_code='CNTT02'), '2004-11-02', 'male',   'Hải Dương', 2023, 'studying'),
((SELECT id FROM users WHERE username='sv_lan'),   'SV004', (SELECT id FROM classes WHERE class_code='CNTT02'), '2004-01-30', 'female', 'Nam Định',  2023, 'studying');

-- ---------- Courses ----------
INSERT INTO courses (course_code, course_name, credits, teacher_id, description) VALUES
('WEB101', 'Lập trình Web',            3, (SELECT id FROM teachers WHERE teacher_code='GV001'), 'HTML, CSS, JavaScript, Node.js và React cơ bản'),
('DB101',  'Cơ sở dữ liệu',            3, (SELECT id FROM teachers WHERE teacher_code='GV001'), 'Mô hình quan hệ, SQL, thiết kế CSDL với MySQL'),
('AI101',  'Nhập môn Trí tuệ nhân tạo', 3, (SELECT id FROM teachers WHERE teacher_code='GV002'), 'Học máy cơ bản, NLP, RAG và chatbot'),
('SE101',  'Công nghệ phần mềm',       3, (SELECT id FROM teachers WHERE teacher_code='GV002'), 'Quy trình phát triển phần mềm, Git, làm việc nhóm');

-- ---------- Enrollments ----------
INSERT INTO enrollments (student_id, course_id, semester) VALUES
((SELECT id FROM students WHERE student_code='SV001'), (SELECT id FROM courses WHERE course_code='WEB101'), '2025-HK1'),
((SELECT id FROM students WHERE student_code='SV001'), (SELECT id FROM courses WHERE course_code='DB101'),  '2025-HK1'),
((SELECT id FROM students WHERE student_code='SV002'), (SELECT id FROM courses WHERE course_code='WEB101'), '2025-HK1'),
((SELECT id FROM students WHERE student_code='SV002'), (SELECT id FROM courses WHERE course_code='AI101'),  '2025-HK1'),
((SELECT id FROM students WHERE student_code='SV003'), (SELECT id FROM courses WHERE course_code='AI101'),  '2025-HK1'),
((SELECT id FROM students WHERE student_code='SV003'), (SELECT id FROM courses WHERE course_code='SE101'),  '2025-HK1'),
((SELECT id FROM students WHERE student_code='SV004'), (SELECT id FROM courses WHERE course_code='DB101'),  '2025-HK1'),
((SELECT id FROM students WHERE student_code='SV004'), (SELECT id FROM courses WHERE course_code='SE101'),  '2025-HK1');

-- ---------- Grades (total_score tự tính = 40% giữa kỳ + 60% cuối kỳ) ----------
INSERT INTO grades (enrollment_id, midterm_score, final_score, note)
SELECT e.id, v.mid, v.fin, v.note
FROM enrollments e
JOIN students s ON s.id = e.student_id
JOIN courses  c ON c.id = e.course_id
JOIN (
  SELECT 'SV001' sc, 'WEB101' cc, 8.5 mid, 9.0 fin, 'Làm bài tốt' note UNION ALL
  SELECT 'SV001', 'DB101',  7.0, 7.5, NULL UNION ALL
  SELECT 'SV002', 'WEB101', 9.0, 8.5, NULL UNION ALL
  SELECT 'SV002', 'AI101',  6.5, 7.0, NULL UNION ALL
  SELECT 'SV003', 'AI101',  8.0, 9.5, 'Đồ án xuất sắc' UNION ALL
  SELECT 'SV003', 'SE101',  7.5, NULL, 'Chưa thi cuối kỳ' UNION ALL
  SELECT 'SV004', 'DB101',  9.5, 9.0, NULL UNION ALL
  SELECT 'SV004', 'SE101',  8.0, 8.0, NULL
) v ON v.sc = s.student_code AND v.cc = c.course_code;

-- ---------- Tin tức mẫu (15 bản ghi để test phân trang 10 / 15 / trang 2) ----------
INSERT INTO products (ProductName, PathImage, ProductType, Quantity, Unit, Price, Description) VALUES
('Thông báo đăng ký học phần học kỳ mới', NULL, 'Đào tạo', 0, 'tin', 0, 'Sinh viên theo dõi cổng thông tin đào tạo để xem kế hoạch đăng ký học phần, điều kiện tiên quyết và hướng dẫn hoàn tất đăng ký.'),
('Lịch thi cuối kỳ đã được cập nhật', NULL, 'Lịch thi', 0, 'tin', 0, 'Nhà trường đã cập nhật lịch thi cuối kỳ. Sinh viên kiểm tra môn thi, phòng thi và thời gian trên tài khoản cá nhân trước ngày thi.'),
('Hướng dẫn xác nhận thông tin sinh viên', NULL, 'Thông báo', 0, 'tin', 0, 'Sinh viên vui lòng rà soát thông tin cá nhân, lớp và chương trình đào tạo. Liên hệ phòng công tác sinh viên nếu phát hiện dữ liệu chưa chính xác.'),
('Chương trình học bổng khuyến khích học tập', NULL, 'Học bổng', 0, 'tin', 0, 'Nhà trường thông báo tiếp nhận hồ sơ học bổng khuyến khích học tập. Điều kiện xét và danh sách giấy tờ được công bố tại phòng công tác sinh viên.'),
('Ngày hội việc làm và kết nối doanh nghiệp', NULL, 'Sự kiện', 0, 'tin', 0, 'Sinh viên có cơ hội gặp gỡ doanh nghiệp, tìm hiểu vị trí thực tập và tham gia hoạt động tư vấn nghề nghiệp tại ngày hội việc làm của trường.'),
('Mở đăng ký tham gia nghiên cứu khoa học', NULL, 'Nghiên cứu', 0, 'tin', 0, 'Sinh viên quan tâm đến nghiên cứu khoa học có thể đăng ký đề tài cùng giảng viên hướng dẫn. Khoa sẽ phổ biến quy trình và tiêu chí xét chọn.'),
('Hội thảo kỹ năng viết CV và phỏng vấn', NULL, 'Hoạt động sinh viên', 0, 'tin', 0, 'Buổi hội thảo chia sẻ cách chuẩn bị CV, giới thiệu bản thân và trả lời câu hỏi phỏng vấn dành cho sinh viên đang tìm nơi thực tập.'),
('Thông báo bảo trì cổng thông tin đào tạo', NULL, 'Hệ thống', 0, 'tin', 0, 'Cổng thông tin đào tạo có thể tạm gián đoạn trong thời gian bảo trì. Sinh viên nên lưu lại nội dung đang nhập và thử truy cập lại sau.'),
('Lịch tư vấn học tập trong học kỳ', NULL, 'Đào tạo', 0, 'tin', 0, 'Cố vấn học tập tổ chức các buổi tư vấn về kế hoạch học tập, đăng ký môn và điều kiện tốt nghiệp. Sinh viên xem lịch của lớp để tham gia.'),
('Cuộc thi ý tưởng khởi nghiệp sinh viên', NULL, 'Cuộc thi', 0, 'tin', 0, 'Cuộc thi dành cho sinh viên có ý tưởng đổi mới sáng tạo. Các đội đăng ký theo nhóm và trình bày giải pháp trước hội đồng chuyên môn.'),
('Hướng dẫn sử dụng thư viện số', NULL, 'Hướng dẫn', 0, 'tin', 0, 'Sinh viên có thể sử dụng tài khoản trường để truy cập tài liệu điện tử, tra cứu học liệu và xem hướng dẫn sử dụng thư viện số.'),
('Chương trình tình nguyện dành cho sinh viên', NULL, 'Hoạt động sinh viên', 0, 'tin', 0, 'Đoàn trường mở đăng ký tình nguyện viên cho các hoạt động cộng đồng. Sinh viên xem nội dung công việc và lịch sinh hoạt trước khi đăng ký.'),
('Thông báo đăng ký ký túc xá', NULL, 'Sinh viên', 0, 'tin', 0, 'Sinh viên có nhu cầu ở ký túc xá theo dõi thông báo về hồ sơ, quy trình đăng ký và hướng dẫn liên hệ ban quản lý ký túc xá.'),
('Seminar công nghệ dành cho sinh viên', NULL, 'Sự kiện', 0, 'tin', 0, 'Khoa tổ chức seminar chia sẻ xu hướng công nghệ và kinh nghiệm thực tế. Chương trình phù hợp với sinh viên quan tâm đến nghiên cứu và phát triển phần mềm.'),
('Kế hoạch sinh hoạt đầu khóa', NULL, 'Thông báo', 0, 'tin', 0, 'Sinh viên đầu khóa theo dõi kế hoạch sinh hoạt, nội dung cần chuẩn bị và các hướng dẫn làm quen với hệ thống học tập của nhà trường.');

-- ---------- Knowledge base mẫu cho chatbot RAG (chunks + embedding do script rag:ingest tạo) ----------
INSERT INTO kb_documents (source_type, source_id, title, content, required_permission) VALUES
('regulation', 'REG-01', 'Quy chế thi cử',
 'Sinh viên phải có mặt trước giờ thi 15 phút và mang theo thẻ sinh viên. Không được mang điện thoại vào phòng thi. Sinh viên vi phạm quy chế thi lần đầu bị đình chỉ thi môn đó và bị điểm 0 cho môn đó. Điểm tổng kết môn bằng 40% điểm giữa kỳ cộng 60% điểm cuối kỳ. Sinh viên có điểm tổng kết dưới 4.0 phải học lại.',
 'chatbot.use'),
('faq', 'FAQ-01', 'Hướng dẫn đăng ký học phần',
 'Sinh viên đăng ký học phần trong 2 tuần đầu của mỗi học kỳ. Mỗi học kỳ đăng ký tối thiểu 14 tín chỉ và tối đa 24 tín chỉ. Muốn hủy học phần phải gửi đơn cho giảng viên phụ trách trước tuần thứ 4 của học kỳ. Mọi thắc mắc liên hệ phòng đào tạo.',
 'chatbot.use'),
('faq', 'FAQ-02', 'Hướng dẫn mua giáo trình và đồng phục',
 'Giáo trình, văn phòng phẩm và đồng phục được bán tại cửa hàng của trường. Danh sách sản phẩm, giá và số lượng tồn kho xem trong mục Sản phẩm. Sinh viên được mua tối đa 2 bộ đồng phục mỗi năm học với giá ưu đãi.',
 'chatbot.use');

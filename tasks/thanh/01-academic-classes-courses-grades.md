# THÀNH – 01: Học vụ – Lớp, Môn học, Đăng ký, Điểm

## 1. Mục tiêu
CRUD Lớp, Môn học, Đăng ký học phần và Điểm với phân quyền `own/all`. Dữ liệu này cũng là nguồn tri thức cho chatbot ở file 03.

## 2. Phạm vi file
**ĐƯỢC sửa:** `backend/src/modules/classes/**`, `courses/**`, `grades/**` (gồm model `Enrollment`), `frontend/src/modules/classes/**`, `courses/**`, `grades/**`, `database/migrations/*_thanh_*.sql`, `backend/.env.example` (**chỉ khối `# ===== THANH =====`**).
**KHÔNG sửa:** `students/**`, `teachers/**`, `users/**` (của Minh). Chỉ **đọc** dữ liệu qua `models.Student`, `models.Teacher` (đã được loader gom).

## 3. Điều kiện tiên quyết
`scaffold-v1` của Minh. Với `grade` scope `own` cần có `authenticate` + `requirePermission` (Minh làm trong 02-auth-rbac).

## 4. Các Step

### Step 1 – Models & association
- Models: `Class`, `Course`, `Enrollment`, `Grade` ánh xạ đúng bảng trong SQL (`classes`, `courses`, `enrollments`, `grades`). Cột `total_score` là **generated column**: khai báo `VIRTUAL`/chỉ đọc, **không bao giờ ghi** vào cột này.
- Association khai báo ở phía có FK: `Class.belongsTo(models.Teacher, { as: 'homeroomTeacher' })`, `Course.belongsTo(models.Teacher)`, `Enrollment.belongsTo(models.Student/Course)`, `Grade.belongsTo(models.Enrollment)`. **Không sửa** model Student của Minh; nếu cần `student.getClass()` thì dùng `Class.hasMany(models.Student, { foreignKey: 'class_id' })` đặt trong model `Class` của bạn.

**Nghiệm thu**
- [ ] Script nhỏ lấy `Class` kèm `homeroomTeacher` và danh sách sinh viên chạy được

### Step 2 – Lớp & Môn học (API)
- `/api/classes`: GET list (class.read; phân trang, `q` theo mã/tên, kèm số sinh viên), GET :id (kèm danh sách sinh viên), POST/PUT/DELETE (class.create/update/delete).
- `/api/courses`: tương tự với `course.*`; kèm tên giảng viên.
- **Scope `own` của `course.update`:** giảng viên chỉ sửa môn có `courses.teacher_id` thuộc chính mình (tra qua `teachers.user_id = req.user.id`). Môn của người khác → `FORBIDDEN`.
- Xóa lớp còn sinh viên: để DB `SET NULL` (đúng schema) và trả thông báo đã gỡ N sinh viên khỏi lớp.
- Phát `emitChanged({ entity: 'class' | 'course', ... })`.

**Nghiệm thu**
- [ ] `gv_an` sửa được môn `WEB101` (của mình), sửa `AI101` của `gv_binh` → 403
- [ ] `sv_minh` xem được danh sách lớp/môn nhưng không thấy nút thêm

### Step 3 – Đăng ký học phần & Điểm (API)
- `POST /api/enrollments` `{ studentId, courseId, semester }` (quyền `grade.update` hoặc `course.update` — chọn 1 và ghi chú trong code); trùng → `CONFLICT`. `DELETE /api/enrollments/:id`.
- `GET /api/grades` (grade.read): 
  - `scope = own` → chỉ điểm của sinh viên có `user_id = req.user.id`.
  - `scope = all` → có thể lọc `courseId`, `classId`, `semester`, `studentId`.
- `PUT /api/grades/:enrollmentId` (grade.update): body `midtermScore`, `finalScore`, `note`; điểm 0–10, tối đa 2 chữ số thập phân; `null` nghĩa là chưa có điểm. Chỉ ghi `midterm_score`, `final_score`, `note`.
- Tính GPA/điểm TB học kỳ trong service: `GET /api/grades/summary?studentId=` (điểm TB có trọng số theo `credits`, bỏ qua môn chưa đủ điểm).
- Phát `emitChanged({ entity: 'grade', ... })`.

**Nghiệm thu**
- [ ] `sv_minh` gọi `GET /api/grades` chỉ thấy 2 dòng của mình; thử `?studentId=2` vẫn chỉ ra điểm của mình
- [ ] Nhập điểm giữa kỳ 11 → `VALIDATION_ERROR`
- [ ] `total_score` tự đúng 40/60 (WEB101 của SV001: 8.5×0.4 + 9.0×0.6 = 8.8)

### Step 4 – Giao diện Lớp / Môn học / Điểm
- `modules/classes/`, `modules/courses/`, `modules/grades/` mỗi nơi có `routes.jsx` + `menu.js` (order 40, 50, 60) + `pages/` + `api.js`.
- Bảng Ant Design phân trang server-side, tìm kiếm có debounce; Modal thêm/sửa; ẩn nút theo `can()`.
- Trang **Nhập điểm** (giảng viên): chọn môn + học kỳ → bảng sinh viên có ô nhập giữa kỳ / cuối kỳ (`InputNumber` 0–10), tự tính tổng, nút Lưu hàng loạt (gọi nhiều `PUT` hoặc 1 API bulk nếu bạn bổ sung).
- Trang **Điểm của tôi** (khi `scopeOf('grade.read') === 'own'`): bảng điểm + điểm TB.

**Nghiệm thu**
- [ ] `gv_an` nhập điểm cho SV trong môn của mình và lưu thành công
- [ ] `sv_minh` mở "Điểm của tôi" chỉ thấy điểm của mình

## 5. Cách tự test
```bash
curl "localhost:5000/api/classes?page=1&pageSize=10" -H "Authorization: Bearer $TOKEN"
curl -X PUT localhost:5000/api/grades/1 -H "Authorization: Bearer $TOKEN_GV_AN" \
  -H 'Content-Type: application/json' -d '{"midtermScore":9,"finalScore":8.5}'
```

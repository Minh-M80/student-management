# MINH – 03: Người dùng, Sinh viên, Giảng viên, Dashboard

## 1. Mục tiêu
CRUD người dùng (admin), hồ sơ sinh viên và giảng viên với scope `own/all`, trang tổng quan. Giảng viên sửa được sinh viên; sinh viên chỉ sửa hồ sơ của mình — nhưng **tất cả do quyền trong DB quyết định**, không do tên role.

## 2. Phạm vi file
**ĐƯỢC sửa:** `backend/src/modules/users/**`, `students/**`, `teachers/**`, `frontend/src/modules/users/**`, `students/**`, `teachers/**`, `dashboard/**` (frontend), `frontend/src/core/pages/Dashboard.jsx`.
**KHÔNG sửa:** `classes/**`, `courses/**`, `grades/**` (của Thành). Chỉ **đọc** để dùng.

## 3. Điều kiện tiên quyết
Xong `02-auth-rbac.md` Step 1–5. Bảng `classes` đã có trong SQL; model `Class` do Thành viết, nên `Student.belongsTo(models.Class)` chỉ gọi qua `models.Class` khi tồn tại (bọc `if (models.Class)`).

## 4. Các Step

### Step 1 – Users (admin quản lý tài khoản)
- Model `User` (đã có từ 02). Service/controller/routes:
  - `GET /api/users` (user.read): phân trang, `q` (username, email, họ tên), `roleId`, `status`.
  - `GET /api/users/:id`, `POST /api/users` (user.create), `PUT /api/users/:id` (user.update), `DELETE /api/users/:id` (user.delete).
  - `PATCH /api/users/:id/status` (khóa/mở khóa), `POST /api/users/:id/reset-password`.
- Quy tắc: không tạo/sửa user có role level ≥ level của mình; không tự xóa/khóa chính mình; password hash bằng bcrypt (cost 10), **không bao giờ trả `password_hash` trong response**.
- Validator zod: username `^[a-z0-9_]{3,50}$`, email hợp lệ, mật khẩu ≥ 8 ký tự.

**Nghiệm thu**
- [ ] Admin tạo user mới role `user` rồi đăng nhập được
- [ ] Response không có `password_hash`; trùng username/email → `CONFLICT`

### Step 2 – Teachers
- `GET/POST/PUT/DELETE /api/teachers` với quyền `teacher.*`.
- Tạo giảng viên = tạo **User (role teacher) + Teacher** trong 1 transaction (nhận thông tin cả hai trong body).
- `scope = own` cho `teacher.update`: chỉ sửa hồ sơ có `teachers.user_id = req.user.id`; vi phạm → `FORBIDDEN`.
- Phát `emitChanged({ entity: 'teacher', ... })` sau khi commit.

**Nghiệm thu**
- [ ] `gv_an` sửa được hồ sơ của mình, sửa hồ sơ `gv_binh` → 403
- [ ] Xóa giảng viên đang chủ nhiệm lớp: để DB tự `SET NULL` (đúng FK), không lỗi 500

### Step 3 – Students
- `GET /api/students` (student.read): phân trang, `q` (mã SV, họ tên, email), lọc `classId`, `status`. Dữ liệu kèm `class` (nếu có model Class).
- `GET /api/students/:id`, `POST` (tạo User role student + Student trong 1 transaction), `PUT`, `DELETE`.
- **Scope:** khi `req.permission.scope === 'own'`, danh sách và chi tiết tự thêm điều kiện `user_id = req.user.id`; sửa người khác → 403. Khi `all` thì không giới hạn.
- Sinh viên với `student.update` scope `own` **không được đổi** `student_code`, `class_id`, `status` (chỉ đổi họ tên, SĐT, địa chỉ, ngày sinh, avatar). Danh sách trường được phép tách thành hằng số `SELF_EDITABLE_FIELDS`.
- Giảng viên với `student.update` scope `all` sửa được mọi trường.
- Phát `emitChanged({ entity: 'student', ... })`.

**Nghiệm thu**
- [ ] `sv_minh` gọi `GET /api/students` chỉ thấy đúng 1 bản ghi của mình
- [ ] `gv_an` sửa được `class_id` của `sv_dung`; `sv_minh` gửi `class_id` bị bỏ qua hoặc báo lỗi rõ ràng
- [ ] Admin hạ quyền `student.update` của teacher xuống `own` trên giao diện → `gv_an` hết sửa được SV khác (chứng minh hệ thống linh hoạt)

### Step 4 – Giao diện Users / Students / Teachers
- `modules/users/pages/UserPage.jsx`: bảng (phân trang, tìm kiếm, lọc role/status), Modal thêm/sửa, nút khóa/mở khóa, reset mật khẩu.
- `modules/students/pages/StudentPage.jsx`, `StudentFormModal.jsx`; `modules/teachers/pages/TeacherPage.jsx`.
- Dùng `can()` / `<Can>` để ẩn nút Thêm/Sửa/Xóa; nếu `scopeOf('student.read') === 'own'` thì hiển thị trang "Hồ sơ của tôi" thay cho bảng danh sách.
- Mỗi module có `routes.jsx` và `menu.js` (order: Users 70, Students 10, Teachers 20).

**Nghiệm thu**
- [ ] 4 tài khoản mẫu đăng nhập thấy menu/nút khác nhau đúng quyền
- [ ] Form validate trước khi gửi, hiển thị lỗi từ server ở đúng ô

### Step 5 – Dashboard & nhật ký
- `GET /api/dashboard/summary`: đếm số sinh viên, giảng viên, lớp, sản phẩm; **chỉ đếm những mục user có quyền `*.read`**, bỏ các mục còn lại.
- `modules/dashboard/`: trang tổng quan hiển thị thẻ thống kê theo kết quả API.
- `GET /api/audit-logs` (audit.read) phân trang + trang xem nhật ký đơn giản cho admin.
- Dashboard đếm sản phẩm/lớp bằng **truy vấn `COUNT` trực tiếp bảng** (raw query bảng `products`, `classes`), không import code module của Dũng/Thành.

**Nghiệm thu**
- [ ] `guest01` chỉ thấy thẻ có quyền; admin thấy đủ
- [ ] Mọi thay đổi user/quyền xuất hiện trong nhật ký

## 5. Cách tự test
```bash
curl -H "Authorization: Bearer $TOKEN_SV_MINH" localhost:5000/api/students      # 1 bản ghi
curl -H "Authorization: Bearer $TOKEN_GV_AN"   localhost:5000/api/students      # tất cả
curl -X PUT -H "Authorization: Bearer $TOKEN_SV_MINH" -H 'Content-Type: application/json' \
  -d '{"classId":2}' localhost:5000/api/students/2                              # phải 403
```

# MINH – 02: Đăng nhập & Phân quyền động (RBAC)

## 1. Mục tiêu
Đăng nhập JWT, phân quyền **động** theo `resource.action` + scope `own/all`, giao diện admin chỉnh quyền của role. Đây là phần cả nhóm phụ thuộc: Dũng và Thành chỉ cần `authenticate`, `requirePermission`, `usePermission`.

## 2. Phạm vi file
**ĐƯỢC sửa:** `backend/src/core/middlewares/auth.js`, `backend/src/core/services/permissionCache.js`, `backend/src/modules/auth/**`, `backend/src/modules/rbac/**`, `frontend/src/core/auth/**`, `frontend/src/modules/auth/**`, `frontend/src/modules/rbac/**`.
**KHÔNG sửa:** thư mục module của Dũng và Thành.

## 3. Điều kiện tiên quyết
Xong `01-foundation-setup.md` (loader, response utils).

## 4. Các Step

### Step 1 – Models
- `modules/rbac/models/`: `Role`, `Permission`, `RolePermission` (khóa chính kép, cột `scope`). `modules/users/models/User` và `modules/auth/models/RefreshToken`.
- Association: `User.belongsTo(Role)`, `Role.belongsToMany(Permission, { through: RolePermission })`.
- Model ánh xạ đúng tên bảng/cột trong `database/student_management.sql`.

**Nghiệm thu**
- [ ] Script nhỏ `node scripts/check-models.js` truy vấn user `admin` kèm role + permissions thành công

### Step 2 – Auth API
- `POST /api/auth/login`: kiểm tra `status = active`, `bcrypt.compare`, trả `accessToken` (payload: `sub`, `roleId`), `refreshToken` ngẫu nhiên (lưu sha256 vào `refresh_tokens`), cập nhật `last_login_at`, ghi `audit_logs`.
- `POST /api/auth/refresh`: xoay vòng (thu hồi token cũ, cấp token mới); token đã thu hồi mà bị dùng lại → thu hồi toàn bộ token của user đó.
- `POST /api/auth/logout`: thu hồi refresh token.
- `GET /api/auth/me`: user + role + `permissions: [{code, scope}]`.
- `PUT /api/auth/change-password`: đổi mật khẩu (yêu cầu mật khẩu cũ, tối thiểu 8 ký tự), thu hồi các refresh token khác.
- Giới hạn tốc độ đăng nhập (vd 10 lần / 15 phút / IP) bằng middleware tự viết đơn giản trong bộ nhớ.

**Nghiệm thu**
- [ ] Đăng nhập sai mật khẩu → `UNAUTHORIZED`, tài khoản `locked` → `FORBIDDEN`
- [ ] Dùng lại refresh token cũ bị từ chối
- [ ] Access token hết hạn → refresh ở frontend tự chạy, người dùng không bị đá ra

### Step 3 – Middleware phân quyền
- `core/middlewares/auth.js`:
  - `authenticate`: đọc Bearer token, nạp `req.user = { id, roleId, roleLevel }`.
  - `requirePermission(code, { allowOwn = true } = {})`: tra quyền của role trong **permission cache**; không có → `FORBIDDEN`; có thì gắn `req.permission = { code, scope }`.
  - `requireAnyPermission([...])` (tùy chọn).
- `core/services/permissionCache.js`: cache `roleId → Map(code → scope)` trong bộ nhớ, TTL 5 phút, có hàm `invalidate(roleId)` gọi mỗi khi quyền role đổi (không cần restart server).
- Xuất thêm helper `can(req, code)` cho service cần kiểm tra thêm.

**Nghiệm thu**
- [ ] Route thử `GET /api/_perm-test` bảo vệ bằng `requirePermission('product.read')`: admin/teacher/student/user đều vào; bỏ quyền ở DB + gọi invalidate → bị 403 ngay
- [ ] Không có chỗ nào kiểm tra `role.code` trong code

### Step 4 – API quản lý Role & Permission (module `rbac`)
- `GET /api/roles` (role.read), `GET /api/roles/:id` (kèm quyền), `POST /api/roles` (role.create), `PUT /api/roles/:id` (role.update), `DELETE /api/roles/:id` (role.delete; cấm xóa `is_system=1` hoặc role còn user).
- `GET /api/permissions` (role.read): trả danh sách quyền nhóm theo `resource` (để vẽ ma trận).
- `PUT /api/roles/:id/permissions` (role.manage_permissions): body `{ permissions: [{ code, scope }] }`, thay thế toàn bộ trong 1 transaction, rồi `permissionCache.invalidate`.
- **Quy tắc cấp bậc (bắt buộc):**
  - Chỉ được sửa/xóa role có `level` **thấp hơn** level của mình.
  - Chỉ được gán quyền mà chính mình đang có (kể cả scope: không thể cấp `all` nếu mình chỉ có `own`).
  - Không được tạo role có level ≥ level của mình.
  - Không ai được tự hạ quyền role của chính mình (tránh khóa mình ra khỏi hệ thống).
- Ghi `audit_logs` cho mọi thay đổi quyền (lưu diff trước/sau).

**Nghiệm thu**
- [ ] Admin sửa quyền teacher thành công; teacher gọi API này → 403
- [ ] Teacher (nếu được cấp `role.manage_permissions`) cố sửa role `admin` → 403 do level
- [ ] Sửa quyền xong, user đang đăng nhập có hiệu lực ở lần gọi `/api/auth/me` kế tiếp

### Step 5 – Frontend: đăng nhập & công cụ phân quyền
- `core/auth/AuthContext.jsx`: lưu token (localStorage), nạp `/auth/me` khi mở app, hàm `login`, `logout`.
- `core/auth/usePermission.js` → `{ can(code), scopeOf(code) }`; `core/auth/Can.jsx` (`<Can permission="x">`).
- `core/auth/ProtectedRoute.jsx`: chưa đăng nhập → `/login`; thiếu quyền → trang Forbidden. `App.jsx` của khung đã đọc `permission` từ `routes.jsx` — nối vào đây (đây là phần Minh sở hữu).
- `modules/auth/pages/LoginPage.jsx`, `ProfilePage.jsx` (xem/sửa hồ sơ, đổi mật khẩu).

**Nghiệm thu**
- [ ] Đăng nhập `guest01`: chỉ thấy menu có quyền, vào URL không có quyền → trang 403
- [ ] F5 vẫn giữ đăng nhập; đăng xuất xóa token

### Step 6 – Frontend: màn hình quản trị Role (ma trận quyền)
- `modules/rbac/pages/RolePage.jsx`: danh sách role (tên, level, số user), nút thêm/sửa/xóa.
- `modules/rbac/pages/RolePermissionMatrix.jsx`: bảng **hàng = resource, cột = action** (read/create/update/delete/…); mỗi ô là Checkbox + Select nhỏ `Của mình / Tất cả` (scope). Nút "Chọn cả hàng/cột", "Lưu", báo thay đổi chưa lưu.
- Ô nào mình không có quyền để cấp → vô hiệu hóa (theo quy tắc cấp bậc).
- `menu.js`: mục "Phân quyền" (permission `role.read`, order 90).

**Nghiệm thu**
- [ ] Admin tích/bỏ quyền → lưu → đăng nhập bằng tài khoản teacher ở tab khác thấy thay đổi sau khi tải lại
- [ ] Tạo role "Trợ giảng" mới (level 30), gán vài quyền, tạo user dùng role đó, dùng được ngay mà không sửa code

## 5. Cách tự test
```bash
TOKEN=$(curl -s -X POST localhost:5000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"123456"}' | jq -r .data.accessToken)
curl -H "Authorization: Bearer $TOKEN" localhost:5000/api/auth/me
curl -H "Authorization: Bearer $TOKEN" localhost:5000/api/roles
```
Viết jest + supertest cho: đăng nhập, refresh, ma trận quy tắc cấp bậc (tối thiểu 6 test).

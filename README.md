# 🎓 STUDENT MANAGEMENT SYSTEM

> **File này là "bản đồ tổng" của dự án.** Khi giao việc cho AI, luôn đính kèm file này + `docs/CONTRACTS.md` + file task của bạn trong `tasks/<tên>/`.

- Nhóm: **Minh, Dũng, Thành** (làm việc bằng Git)
- Stack: **Node.js (Express) + React (Vite) + MySQL 8**
- Điểm nhấn: **Module Product đầy đủ chức năng** + **AI: Chatbot RAG** + **Tìm kiếm tối ưu (Meilisearch)** (để đạt điểm giỏi, tối đa 10)

---

## 1. Công nghệ

| Lớp | Công nghệ |
|---|---|
| Backend | Node.js 20+, Express, Sequelize 6 + mysql2, zod (validate), bcryptjs, jsonwebtoken, multer, exceljs, fast-xml-parser, helmet, cors, morgan |
| Frontend | React 18 + Vite, Ant Design 5, react-router-dom, axios, @tanstack/react-query |
| Database | MySQL 8.0.16+ (file `database/student_management.sql`) |
| Tìm kiếm | Meilisearch (chạy bằng Docker), fallback MySQL LIKE/FULLTEXT |
| AI (RAG) | Adapter đa nhà cung cấp (Gemini / OpenAI / Ollama), embedding lưu trong MySQL, truy xuất lai (keyword + vector) |

Ngôn ngữ: JavaScript (không dùng TypeScript để AI sinh code nhanh, ít lỗi cấu hình).

---

## 2. Cấu trúc thư mục & người sở hữu

Quy tắc vàng: **mỗi thư mục chỉ có 1 chủ sở hữu. Không sửa file trong thư mục của người khác.**

```
student-management/
├── backend/
│   ├── package.json, .env.example          (Minh)
│   └── src/
│       ├── server.js, app.js               (Minh)
│       ├── core/                           (Minh) db, middlewares, utils, eventBus, module loader
│       └── modules/
│           ├── auth/                       (Minh)
│           ├── rbac/        (roles, permissions)   (Minh)
│           ├── users/                      (Minh)
│           ├── students/                   (Minh)
│           ├── teachers/                   (Minh)
│           ├── product/                    (Dũng)
│           ├── classes/                    (Thành)
│           ├── courses/                    (Thành)
│           ├── grades/                     (Thành)
│           ├── search/                     (Thành)
│           └── chatbot/                    (Thành)
├── frontend/
│   ├── package.json, vite.config.js        (Minh)
│   └── src/
│       ├── main.jsx, App.jsx               (Minh)
│       ├── core/        (api client, AuthContext, layout, guards)   (Minh)
│       └── modules/     (cùng tên với backend, mỗi module do người sở hữu quản lý)
├── database/
│   ├── student_management.sql              (file khởi tạo + dữ liệu mẫu, đã có sẵn)
│   └── migrations/                         (thay đổi DB sau này, đặt tên YYYYMMDD_<tên>_<mô tả>.sql)
├── docs/                                   (CONTRACTS.md, AI_PROMPT.md)
├── tasks/
│   ├── minh/   01-foundation-setup.md, 02-auth-rbac.md, 03-users-students-teachers.md
│   ├── dung/   01-product-backend.md, 02-product-frontend-table.md, 03-product-import-export-shortcuts.md
│   └── thanh/  01-academic-classes-courses-grades.md, 02-search-meilisearch.md, 03-rag-chatbot.md
└── uploads/                                (không commit)
```

Mỗi module backend có cấu trúc giống nhau: `index.js`, `models/`, `routes.js`, `controller.js`, `service.js`, `validators.js`.
Mỗi module frontend có: `routes.jsx`, `menu.js`, `pages/`, `components/`, `api.js` (tùy chọn `widget.jsx`).

---

## 3. Phân quyền linh hoạt (RBAC động, không fix cứng)

### Nguyên tắc
- Quyền đặt tên theo dạng **`resource.action`** (vd `product.update`, `student.read`). Danh sách đã có trong bảng `permissions`.
- Mỗi role có nhiều quyền qua bảng `role_permissions`; mỗi quyền kèm **scope**: `all` (mọi bản ghi) hoặc `own` (chỉ bản ghi của chính mình).
- **Code không bao giờ kiểm tra tên role** (`if role === 'admin'` là bị cấm). Chỉ kiểm tra quyền: `requirePermission('product.update')`.
- Muốn thêm role mới (vd "Trợ giảng") → admin tạo role trên giao diện, tích quyền, xong. Không phải sửa code.
- **Cấp bậc (`roles.level`)**: người dùng chỉ được sửa role có level thấp hơn level của mình, và chỉ được cấp những quyền mình đang có.

### 4 role mặc định (đã gộp cho gọn)

| Role | Level | Quyền chính |
|---|---|---|
| `admin` | 100 | Toàn bộ quyền, sửa được quyền của teacher / student / user |
| `teacher` | 50 | Xem + **sửa sinh viên**, xem/sửa lớp, nhập điểm, sửa môn của mình, xem/xuất sản phẩm, dùng chatbot/tìm kiếm |
| `student` | 10 | Xem + sửa hồ sơ của mình (`own`), xem điểm của mình, xem lớp/môn/sản phẩm, dùng chatbot/tìm kiếm |
| `user` | 1 | Người dùng thường: xem sản phẩm, dùng chatbot/tìm kiếm |

> "Người dùng" và "khách" được gộp thành `user`. "Trợ giảng/Quản lý" không tạo sẵn vì admin tự tạo được.

Tài khoản mẫu (mật khẩu **123456**): `admin`, `gv_an`, `gv_binh`, `sv_minh`, `sv_dung`, `sv_thanh`, `sv_lan`, `guest01`.

---

## 4. Phân chia công việc 3 người

| Người | Phần việc | Task files |
|---|---|---|
| **Minh** – Nền tảng & Phân quyền | Scaffold dự án, Auth (JWT), RBAC động + giao diện ma trận quyền, quản lý Users, hồ sơ Students/Teachers, layout/menu | `tasks/minh/` (3 file) |
| **Dũng** – Module Product | Toàn bộ 11 chức năng của Product: bảng phân trang, CRUD, xóa nhiều, tìm kiếm, sao chép, import/export, ẩn/hiện cột, phím tắt | `tasks/dung/` (3 file) |
| **Thành** – Học vụ & AI | Lớp / Môn học / Điểm, **Tìm kiếm tối ưu (Meilisearch)**, **Chatbot RAG** | `tasks/thanh/` (3 file) |

### Thứ tự thực hiện
1. **Phase 0 (ngày 1–2): Minh làm `01-foundation-setup.md`** rồi push tag `scaffold-v1`. Trong lúc chờ, Dũng và Thành đọc docs, chạy file SQL, cài Meilisearch, thiết kế màn hình trên giấy.
2. **Phase 1:** cả 3 làm song song bước 01–02 của mình trên các nhánh riêng.
3. **Phase 2:** các bước 03. Đến đây mới tích hợp chéo (Dũng ↔ Thành: tìm kiếm thông minh trong trang Product).
4. **Phase 3:** kiểm thử chung, quay video demo, chuẩn bị báo cáo.

### Cách các phần nối với nhau mà không sửa file của nhau
- **Tự động nạp module:** backend quét `modules/*/index.js`, frontend quét `modules/*/routes.jsx`, `menu.js`, `widget.jsx` (`import.meta.glob`). Thêm module mới **không cần sửa** `app.js` hay `App.jsx`.
- **Event bus:** Dũng phát sự kiện `entity.changed` khi Product thay đổi, Thành lắng nghe để đồng bộ Meilisearch. Hai bên không import code của nhau (xem `docs/CONTRACTS.md`).
- **Hợp đồng API:** mọi API theo format chung trong `docs/CONTRACTS.md`.

---

## 5. Quy tắc Git (tránh xung đột)

1. Nhánh: `main` (luôn chạy được) ← `develop` ← `feature/<ten>-<mo-ta>`, vd `feature/dung-product-table`.
2. Mỗi người **chỉ commit trong thư mục của mình** (xem mục 2). Có file `.github/CODEOWNERS` để GitHub tự gán reviewer.
3. Commit nhỏ, thông điệp dạng `feat(product): thêm xóa nhiều`, `fix(auth): ...`.
4. Mỗi sáng: `git pull --rebase origin develop` trước khi code. Merge vào `develop` bằng Pull Request, ít nhất 1 người review.
5. **File dùng chung chỉ Minh sửa:** `package.json`, `package-lock.json`, `.env.example`, `app.js`, `App.jsx`, `core/`.
   - Dũng/Thành cần thêm thư viện: tự `npm install` trên nhánh của mình, **tạo PR riêng chỉ chứa thay đổi `package*.json`** và merge ngay. Nếu `package-lock.json` bị xung đột: xóa phần xung đột, chạy lại `npm install`.
   - `.env.example` đã chia sẵn 3 khối `# ===== MINH =====`, `# ===== DUNG =====`, `# ===== THANH =====`, chỉ sửa khối của mình.
6. **Thay đổi DB:** không sửa `student_management.sql` sau khi chốt. Tạo file mới `database/migrations/YYYYMMDD_<ten>_<mo-ta>.sql`.
7. Khóa ngoại giữa module: chỉ khai báo association ở phía **sở hữu cột FK** (xem CONTRACTS).
8. Không commit `.env`, `node_modules`, `uploads/`.

---

## 6. Chạy dự án

### Cơ sở dữ liệu
Nếu đã chạy `database/student_management.sql` trong MySQL, bỏ qua bước khởi tạo database. File SQL có lệnh xóa và tạo lại bảng; chỉ chạy lại khi chấp nhận khởi tạo lại dữ liệu.
Nếu chưa nạp schema, chạy từ thư mục gốc dự án bằng MySQL CLI: `mysql -u root -p < database/student_management.sql`.

### Backend (PowerShell)
```powershell
cd backend
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Mở backend/.env và điền DB_USER, DB_PASSWORD theo tài khoản MySQL local
npm install
npm run dev
```
Backend chạy tại `http://localhost:5000`. Kết nối thành công sẽ in `DB connected`.

### Frontend (PowerShell)
```powershell
cd frontend
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm install
npm run dev
```
Frontend chạy tại `http://localhost:5173`.

### MySQL bằng Docker (tùy chọn)
Nếu muốn dùng MySQL trong Docker thay cho MySQL local, có thể đặt biến môi trường `MYSQL_ROOT_PASSWORD` rồi chạy `docker compose --profile local-mysql up -d mysql`. Nếu không đặt, Compose dùng mật khẩu local mặc định `local-only-change-me`; chỉ dùng cấu hình này cho máy phát triển. Container dùng port `3307` và volume riêng; cập nhật `DB_PORT=3307` trong `backend/.env`, sau đó nạp schema vào container mới. Không cần chạy lệnh này nếu đang dùng MySQL local.

### Meilisearch
Service Meilisearch sẽ được thêm trong task của Thành. Chưa chạy `docker compose up -d meilisearch` cho đến khi service được khai báo.

---

## 7. Cách dùng bộ README này với AI

Xem **`docs/AI_PROMPT.md`** để lấy sẵn các câu lệnh: khởi động AI, giao từng step, kiểm tra trước khi merge, và câu lệnh nhờ AI tự chia README.

Mỗi file trong `tasks/` gồm: *Mục tiêu → File được phép sửa → Điều kiện tiên quyết → Các Step (có checklist nghiệm thu) → Cách tự test*. AI làm **tuần tự từng Step**, xong Step nào tick Step đó rồi mới sang Step tiếp theo.

---

## 8. Checklist nghiệm thu toàn dự án

- [ ] Đăng nhập 4 role, menu và nút bấm hiển thị đúng theo quyền
- [ ] Admin sửa quyền role teacher/student trên giao diện, có hiệu lực ngay (không cần restart)
- [ ] Teacher sửa được sinh viên, student chỉ sửa được hồ sơ của mình
- [ ] Product: đủ 11 chức năng (phân trang 10–15, thêm, sửa, xem, xóa 1/nhiều, tìm kiếm, sao chép 1/nhiều, import/export, ẩn/hiện cột, phím tắt)
- [ ] Tìm kiếm Meilisearch: gõ sai chính tả / không dấu vẫn ra kết quả, có highlight
- [ ] Chatbot RAG: trả lời có trích nguồn, từ chối khi không có thông tin, không lộ dữ liệu vượt quyền
- [ ] Không có xung đột Git khi merge 3 nhánh
- [ ] Có video demo + báo cáo so sánh LIKE vs Meilisearch + bộ câu hỏi đánh giá chatbot

# MINH – 01: Dựng nền tảng dự án (Phase 0)

## 1. Mục tiêu
Dựng khung backend + frontend chạy được, có cơ chế **tự nạp module**, response/lỗi chuẩn, event bus. Dũng và Thành sẽ nhánh ra từ khung này, nên phải xong sớm (ngày 1–2) và gắn tag `scaffold-v1`.

## 2. Phạm vi file
**ĐƯỢC sửa:** `backend/package.json`, `backend/.env.example`, `backend/src/server.js`, `backend/src/app.js`, `backend/src/core/**`, `frontend/package.json`, `frontend/vite.config.js`, `frontend/index.html`, `frontend/.env.example`, `frontend/src/main.jsx`, `frontend/src/App.jsx`, `frontend/src/core/**`, `.gitignore`, `.github/CODEOWNERS`, `docker-compose.yml` (chỉ khung, Thành bổ sung Meilisearch ở nhánh của Thành sau).
**KHÔNG sửa:** `backend/src/modules/product/**`, `classes|courses|grades|search|chatbot/**` và các thư mục module của người khác (chỉ tạo thư mục rỗng có `.gitkeep`).

## 3. Điều kiện tiên quyết
Đã chạy `database/student_management.sql` vào MySQL local.

## 4. Các Step

### Step 1 – Khởi tạo repo & backend
- Tạo cấu trúc thư mục theo README mục 2 (thư mục module rỗng kèm `.gitkeep`).
- `cd backend && npm init -y`, cài: `express sequelize mysql2 dotenv cors helmet morgan zod bcryptjs jsonwebtoken multer cookie-parser` và dev: `nodemon jest supertest`.
- Scripts: `dev` (nodemon src/server.js), `start`, `test`.
- `.env.example` đúng 3 khối như CONTRACTS mục 9.
- `core/config/index.js`: đọc env, có giá trị mặc định, báo lỗi rõ khi thiếu biến bắt buộc.
- `core/db/index.js`: khởi tạo Sequelize (MySQL, timezone `+07:00`, `underscored: false`, `define: { timestamps: false }`), hàm `connect()`.

**Nghiệm thu**
- [ ] `npm run dev` kết nối được MySQL, in log "DB connected"
- [ ] Thiếu `JWT_ACCESS_SECRET` thì báo lỗi dễ hiểu và dừng

### Step 2 – Tiện ích dùng chung (`core/utils`, `core/middlewares`)
- `utils/response.js`: `ok`, `paginated`, `fail`; `utils/AppError.js`; `utils/pagination.js` (`parsePagination` trả `{page,pageSize,offset,limit,sortBy,sortOrder}`, giới hạn `pageSize` 1–100); `utils/asyncHandler.js`.
- `middlewares/errorHandler.js`: chuyển `AppError`, `ZodError` (→ `VALIDATION_ERROR` kèm `errors[]`), lỗi Sequelize unique (→ `CONFLICT`) về đúng format CONTRACTS; lỗi lạ → `INTERNAL_ERROR` (ẩn stack ở production).
- `middlewares/validate.js`: `validate({ body, query, params })` dùng zod, ghi kết quả đã parse vào `req.validated`.
- `middlewares/upload.js`: factory multer `createUploader({ dir, maxMB, allowedMimes })`, lưu vào `UPLOAD_DIR/<dir>`, đặt tên file ngẫu nhiên, chặn mime lạ.
- `events.js`: `eventBus` (EventEmitter) + helper `emitChanged({ entity, action, ids, actorId })`.

**Nghiệm thu**
- [ ] Route thử gửi sai dữ liệu trả đúng JSON lỗi `VALIDATION_ERROR`
- [ ] `emitChanged` có test jest đơn giản (listener nhận đúng payload)

### Step 3 – Loader module backend
- `core/loader.js`:
  - Quét `src/modules/*/models/*.js`, gọi `(sequelize, DataTypes)`, gom vào object `models` theo tên model, rồi gọi `associate(models)` nếu có.
  - Quét `src/modules/*/index.js`, mount `router` tại `/api` + `basePath`, gọi `init({ models, eventBus })` nếu có.
  - Bỏ qua thư mục không có `index.js` (module chưa làm), log danh sách module đã nạp.
- `app.js`: helmet, cors (theo `CORS_ORIGIN`), json (limit 2mb), morgan, cookie-parser, static `/uploads`, route `GET /api/health`, loader, 404 handler, errorHandler.
- `server.js`: connect DB → loader → listen.

**Nghiệm thu**
- [ ] `GET /api/health` trả `{ success: true }`
- [ ] Tạo thử module giả `modules/_demo/index.js` → tự mount, xóa đi thì không lỗi
- [ ] Lỗi 404 trả JSON đúng format

### Step 4 – Khung frontend
- `npm create vite@latest frontend -- --template react`, cài: `antd @ant-design/icons react-router-dom axios @tanstack/react-query dayjs`.
- `core/api/client.js`: axios instance (`VITE_API_URL`), request gắn `Authorization`, response interceptor tự gọi refresh khi 401 (chỉ 1 lần, xếp hàng các request chờ), hết hạn thì xóa token về `/login`.
- `main.jsx`: `ConfigProvider` (locale `vi_VN`), `QueryClientProvider`, `BrowserRouter`.
- `App.jsx`: dùng `import.meta.glob('./modules/*/routes.jsx', { eager: true })` gom route; `import.meta.glob('./modules/*/menu.js', { eager: true })` gom menu; `import.meta.glob('./modules/*/widget.jsx', { eager: true })` gom widget.
- `core/layout/MainLayout.jsx`: Sider + Header (tên user, đăng xuất) + Content; menu sắp xếp theo `order`, ẩn mục mà user không có `permission`; render tất cả widget ở cuối layout; có `<Outlet />`.
- Trang tạm: `core/pages/NotFound.jsx`, `core/pages/Forbidden.jsx`, `core/pages/Dashboard.jsx` (placeholder).
- Ánh xạ tên icon (chuỗi) → component trong `core/layout/icons.js`.

**Nghiệm thu**
- [ ] `npm run dev` chạy, thấy layout rỗng
- [ ] Thêm `modules/_demo/routes.jsx` + `menu.js` → menu và route tự xuất hiện không cần sửa `App.jsx`

### Step 5 – Quy trình Git & bàn giao
- `.gitignore` (node_modules, .env, uploads, dist).
- `.github/CODEOWNERS` theo bảng sở hữu thư mục ở README.
- ESLint + Prettier cấu hình chung (cả backend và frontend) để code ba người cùng format, tránh xung đột dòng.
- `docker-compose.yml` khung (service mysql tùy chọn).
- Viết mục "Chạy dự án" kiểm tra lại cho đúng thực tế.
- Merge vào `develop`, gắn tag `scaffold-v1`, **nhắn Dũng và Thành**.

**Nghiệm thu**
- [ ] Máy sạch: clone → làm theo README mục 6 → chạy được cả backend và frontend
- [ ] Dũng và Thành tạo được nhánh `feature/...` từ `scaffold-v1`

## 5. Cách tự test
```bash
curl http://localhost:5000/api/health
curl http://localhost:5000/api/khong-ton-tai      # phải ra JSON NOT_FOUND
```

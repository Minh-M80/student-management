# 📜 CONTRACTS – Hợp đồng chung giữa 3 người

Đây là các quy ước **bất biến** để code của Minh, Dũng, Thành ghép lại với nhau mà không sửa file của nhau. Muốn đổi hợp đồng → báo cả nhóm, sửa file này trong 1 PR riêng.

---

## 1. Format phản hồi API

Tất cả API bắt đầu bằng `/api`. Dữ liệu JSON, camelCase **trừ module Product dùng đúng tên cột của đề** (`ProductID`, `ProductName`, `PathImage`, `ProductType`, `Quantity`, `Unit`, `Price`, `Description`, `CreateDate`, `UpdateDate`).

Thành công:
```json
{ "success": true, "data": { }, "message": "OK" }
```
Danh sách có phân trang:
```json
{
  "success": true,
  "data": [ ],
  "meta": { "page": 1, "pageSize": 10, "total": 57, "totalPages": 6 }
}
```
Lỗi:
```json
{ "success": false, "code": "VALIDATION_ERROR", "message": "Dữ liệu không hợp lệ",
  "errors": [ { "field": "Price", "message": "Giá phải >= 0" } ] }
```

Mã lỗi chuẩn: `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `INTERNAL_ERROR` (500).

Tham số danh sách chuẩn: `?page=1&pageSize=10&sortBy=CreateDate&sortOrder=desc&q=từ-khóa`. `pageSize` hợp lệ: 10, 15 (tối đa 100 cho export nội bộ).

Backend cung cấp sẵn trong `core/utils` (Minh viết): `ok(res, data, message)`, `paginated(res, rows, meta)`, `fail(...)`, `AppError(code, message, status, errors)`, `parsePagination(req.query)`, `asyncHandler(fn)`.

---

## 2. Xác thực & phân quyền

- Access token JWT gửi qua header `Authorization: Bearer <token>`. Refresh token xoay vòng, lưu hash trong `refresh_tokens`.
- API của Minh:
  - `POST /api/auth/login` `{ username, password }` → `{ user, accessToken, refreshToken }`
  - `POST /api/auth/refresh`, `POST /api/auth/logout`
  - `GET /api/auth/me` → `{ id, username, fullName, role: {code,name,level}, permissions: [ { code: "product.read", scope: "all" } ] }`
- Middleware (Minh viết trong `core/middlewares`, mọi module dùng):
  ```js
  const { authenticate, requirePermission } = require('../../core/middlewares/auth');
  router.get('/', authenticate, requirePermission('product.read'), controller.list);
  ```
  Sau `requirePermission`, `req.user` = `{ id, roleId, roleLevel }` và `req.permission` = `{ code, scope }` (`'own'` hoặc `'all'`).
- Service xử lý `scope === 'own'` bằng cách lọc theo `req.user.id` (vd `students.user_id`). Mỗi module tự xử lý scope của bản ghi mình.
- Frontend (Minh viết trong `core/`): 
  ```jsx
  import { usePermission } from '../../core/auth/usePermission';
  const { can } = usePermission();       // can('product.create') → boolean
  ```
  và component `<Can permission="product.delete">...</Can>`.
- **Cấm** so sánh tên role trong code. Chỉ dùng quyền.

---

## 3. Cách module được nạp tự động

### Backend – `backend/src/modules/<ten>/index.js`
```js
module.exports = {
  basePath: '/products',           // sẽ mount tại /api/products
  router: require('./routes'),
  // init: async ({ models, eventBus }) => {}   // tùy chọn, chạy sau khi DB sẵn sàng
};
```
- Model: `modules/<ten>/models/*.js`, mỗi file `module.exports = (sequelize, DataTypes) => Model`. Loader gom tất cả vào `models` (key = tên model: `Product`, `Student`, `Class`...).
- Association khai báo trong `Model.associate = (models) => {...}`. **Chỉ khai báo ở phía có cột FK** và dùng `models.Tên` (không `require` file model của người khác).

### Frontend – `frontend/src/modules/<ten>/`
- `routes.jsx`: `export default [{ path: '/products', element: <ProductPage />, permission: 'product.read' }]`
- `menu.js`: `export default [{ key: 'products', label: 'Sản phẩm', icon: 'ShoppingOutlined', path: '/products', permission: 'product.read', order: 30 }]`
- `widget.jsx` (tùy chọn): component luôn gắn trong layout (vd chatbot nổi), do Thành viết.
- Icon dùng tên chuỗi của `@ant-design/icons`; Minh ánh xạ sang component.

Khung xương này do Minh dựng ở Phase 0; các module khác chỉ thêm file trong thư mục của mình.

---

## 4. Event bus (đồng bộ không phụ thuộc code)

`backend/src/core/events.js` (Minh) xuất `eventBus` (Node `EventEmitter`). Quy ước **một sự kiện duy nhất**:

```js
eventBus.emit('entity.changed', {
  entity: 'product',          // product | student | teacher | class | course | kb
  action: 'created',          // created | updated | deleted
  ids: [12, 13],
  actorId: req.user.id,
});
```
- **Người ghi dữ liệu phát sự kiện** *sau khi commit thành công* (Dũng phát cho `product`, Minh cho `student`/`teacher`, Thành cho `class`/`course`/`grade`).
- Thành lắng nghe để cập nhật chỉ mục Meilisearch và cơ sở tri thức RAG bằng cách **đọc lại bản ghi theo `ids`** từ DB. Không import service của người khác.
- Với `action: 'deleted'` chỉ cần `ids`.

---

## 5. Danh sách mã quyền (khớp bảng `permissions`)

`user.*`, `role.*` (+ `role.manage_permissions`), `student.*`, `teacher.*`, `class.*`, `course.*` (đủ read/create/update/delete), `grade.read`, `grade.update`,
`product.read|create|update|delete|duplicate|import|export`, `chatbot.use`, `search.use`, `kb.manage`, `audit.read`.

Thêm quyền mới → tạo migration `INSERT INTO permissions ...` và báo Minh để gán cho admin.

---

## 6. Module Product – API Dũng cung cấp

| Method | URL | Quyền | Ghi chú |
|---|---|---|---|
| GET | `/api/products` | product.read | page, pageSize, sortBy, sortOrder, `q`, `field` (name/description/id/type/all), `type`, `minPrice`, `maxPrice` |
| GET | `/api/products/:id` | product.read | chi tiết |
| POST | `/api/products` | product.create | multipart (có ảnh) |
| PUT | `/api/products/:id` | product.update | multipart |
| DELETE | `/api/products/:id` | product.delete | xóa 1 |
| POST | `/api/products/bulk-delete` | product.delete | body `{ ids: [] }` |
| POST | `/api/products/:id/duplicate` | product.duplicate | sao chép 1 |
| POST | `/api/products/bulk-duplicate` | product.duplicate | body `{ ids: [] }` |
| GET | `/api/products/export` | product.export | `format=xlsx\|csv\|json\|xml`, `ids`, hoặc bộ lọc như list |
| GET | `/api/products/import-template` | product.import | tải file mẫu `format=` |
| POST | `/api/products/import` | product.import | multipart `file`, `mode=skip\|update`, `dryRun=true\|false` |

## 7. Tìm kiếm & Chatbot – API Thành cung cấp

| Method | URL | Quyền | Ghi chú |
|---|---|---|---|
| GET | `/api/search?q=&index=` | search.use | index: `products`, `students`, `courses`, `all` |
| GET | `/api/search/products?q=&page=&pageSize=&type=&minPrice=&maxPrice=` | search.use | trả `data` kèm `_highlight`, `facets`, `meta` |
| GET | `/api/search/suggest?q=` | search.use | gợi ý tự động |
| POST | `/api/chatbot/sessions` | chatbot.use | tạo phiên |
| GET | `/api/chatbot/sessions` , `/:id/messages` | chatbot.use | lịch sử của chính mình |
| POST | `/api/chatbot/chat` | chatbot.use | `{ sessionId, message }`, trả stream SSE |
| DELETE | `/api/chatbot/sessions/:id` | chatbot.use | xóa phiên của mình |
| POST | `/api/chatbot/kb/reindex` | kb.manage | nạp lại cơ sở tri thức |

---

## 8. Phím tắt (Dũng định nghĩa duy nhất trong `modules/product/shortcuts.js`)

Dùng `event.code` (không dùng `event.key`, vì Alt trên Mac sinh ký tự đặc biệt) và luôn `preventDefault()`.

| Phím | Chức năng |
|---|---|
| `Alt+N` | Thêm mới |
| `Alt+E` | Sửa bản ghi đang chọn |
| `Alt+V` | Xem chi tiết |
| `Alt+S` | Lưu (khi đang mở form) |
| `Alt+Delete` | Xóa bản ghi đã chọn |
| `Alt+C` | Sao chép bản ghi đã chọn |
| `Alt+F` | Focus ô tìm kiếm |
| `Alt+H` | Mở cấu hình ẩn/hiện cột |
| `Alt+I` / `Alt+O` | Import / Export |
| `Alt+R` | Tải lại |
| `Alt+/` | Hiện bảng trợ giúp phím tắt |
| `Esc` | Đóng modal / drawer |

Một số tổ hợp có thể bị trình duyệt chiếm; nếu gặp, đổi trong file cấu hình phím tắt (một nơi duy nhất) và cập nhật bảng này.

---

## 9. Biến môi trường

`backend/.env.example` chia 3 khối riêng (mỗi người chỉ sửa khối của mình):

```ini
# ===== MINH =====
PORT=5000
NODE_ENV=development
DB_HOST=localhost
DB_PORT=3306
DB_NAME=student_management
DB_USER=root
DB_PASSWORD=
JWT_ACCESS_SECRET=change_me_access
JWT_REFRESH_SECRET=change_me_refresh
JWT_ACCESS_EXPIRES=15m
JWT_REFRESH_EXPIRES=7d
CORS_ORIGIN=http://localhost:5173
UPLOAD_DIR=uploads

# ===== DUNG =====
PRODUCT_MAX_IMAGE_MB=5
PRODUCT_IMPORT_MAX_MB=10

# ===== THANH =====
MEILI_HOST=http://localhost:7700
MEILI_MASTER_KEY=masterKey
AI_PROVIDER=gemini
AI_API_KEY=
AI_CHAT_MODEL=
AI_EMBED_MODEL=
RAG_TOP_K=5
RAG_CHUNK_SIZE=800
RAG_CHUNK_OVERLAP=100
```
`frontend/.env.example`: `VITE_API_URL=http://localhost:5000/api`.

Khóa API **không bao giờ** commit. Tên model AI thay đổi theo thời gian → để trống trong `.env.example` và điền theo tài liệu của nhà cung cấp lúc làm.

---

## 10. Quy ước code chung

- Backend: tách `routes → controller → service`. Controller mỏng, logic trong service. Mọi input qua zod ở `validators.js`.
- Truy vấn SQL luôn qua Sequelize / tham số hóa, không nối chuỗi.
- Frontend: mỗi module có `api.js` riêng gọi qua axios instance `core/api/client.js` (tự gắn token, tự refresh khi 401).
- Văn bản giao diện bằng tiếng Việt. Tên biến/hàm/commit tiếng Anh.
- Mỗi tính năng xong phải có: (1) chạy được, (2) kiểm tra được bằng lệnh `curl`/file `.http` ghi trong task, (3) tick checklist.

# DŨNG – 01: Product Backend (API)

## 1. Mục tiêu
Xây API đầy đủ cho module Product: danh sách phân trang + tìm kiếm + lọc, chi tiết, thêm, sửa, xóa 1 / nhiều, sao chép 1 / nhiều. (Import/Export ở file 03.)

Trường dữ liệu (đúng tên theo đề): `ProductID, ProductName, PathImage, ProductType, Quantity, Unit, Price, Description, CreateDate, UpdateDate`.

## 2. Phạm vi file
**ĐƯỢC sửa:** `backend/src/modules/product/**` và `database/migrations/*_dung_*.sql`, `backend/.env.example` (**chỉ khối `# ===== DUNG =====`**).
**KHÔNG sửa:** mọi thư mục khác. Cần sửa `core/` → nhắn Minh.

## 3. Điều kiện tiên quyết
Tag `scaffold-v1` của Minh (loader, response utils, `authenticate`, `requirePermission`, `upload`, `emitChanged`). Trong lúc chờ có thể thiết kế sẵn model và validator.

Cấu trúc:
```
modules/product/
├── index.js            { basePath: '/products', router }
├── models/Product.js
├── routes.js
├── controller.js
├── service.js
├── validators.js
├── importExport/       (file 03)
└── __tests__/
```

## 4. Các Step

### Step 1 – Model & validator
- `models/Product.js`: ánh xạ bảng `products` (`tableName: 'products'`, `timestamps: false`, tên thuộc tính **PascalCase đúng như cột**). `CreateDate`/`UpdateDate` do DB tự quản lý (`defaultValue` literal, không để Sequelize ghi).
- `validators.js` (zod):
  - `ProductName`: chuỗi 1–255, trim. `ProductType`: 1–100. `Unit`: 1–50.
  - `Quantity`: số nguyên ≥ 0. `Price`: số ≥ 0, tối đa 2 chữ số thập phân.
  - `Description`, `PathImage`: tùy chọn.
  - Schema cho `list query`: `page`, `pageSize` (chỉ 10 hoặc 15; mặc định 10), `sortBy` (whitelist: ProductID, ProductName, ProductType, Quantity, Price, CreateDate, UpdateDate), `sortOrder`, `q`, `field` (`all|name|description|id|type`), `type`, `minPrice`, `maxPrice`.
- Dữ liệu form gửi dạng multipart nên số có thể là chuỗi → dùng `z.coerce`.

**Nghiệm thu**
- [ ] Unit test validator: giá âm, số lượng thập phân, tên rỗng → lỗi đúng thông báo tiếng Việt

### Step 2 – Danh sách có phân trang, tìm kiếm, lọc, sắp xếp
- `GET /api/products` (quyền `product.read`).
- Trả `{ success, data: [...], meta: { page, pageSize, total, totalPages } }`.
- Tìm kiếm `q` theo `field`:
  - `name` → `ProductName LIKE %q%`; `description` → `Description LIKE %q%`; `type` → `ProductType`;
  - `id` → khớp `ProductID` (cho phép nhập `SP12` hoặc `12`: bỏ tiền tố chữ);
  - `all` (mặc định) → OR của tất cả các trường trên.
  - Thoát ký tự đặc biệt `%` `_` trong `q`. Nhiều từ: AND giữa các từ, mỗi từ OR giữa các trường.
- Lọc: `type`, `minPrice`, `maxPrice`. Sắp xếp theo whitelist (**cấm** truyền thẳng `sortBy` vào SQL).
- Thêm `GET /api/products/meta/types` trả danh sách `ProductType` distinct (để làm bộ lọc).
- Index đã có trong SQL (`idx_products_type`, `idx_products_name`); kiểm tra bằng `EXPLAIN` nếu bảng lớn (seed script tạo 5.000 bản ghi để thử, ghi kết quả vào `docs` của bạn).

**Nghiệm thu**
- [ ] `?pageSize=10` trả 10 bản ghi, `total=15`, `totalPages=2` với dữ liệu mẫu; trang 2 có 5 bản ghi
- [ ] `?q=bút` ra các sản phẩm bút; `?q=12&field=id` ra ProductID 12
- [ ] `?sortBy=DROP TABLE` → `VALIDATION_ERROR` (không lỗi 500)

### Step 3 – Chi tiết, thêm, sửa
- `GET /api/products/:id` (product.read) → 404 `NOT_FOUND` nếu không có.
- `POST /api/products` (product.create): multipart, field ảnh `image` (jpg/png/webp, tối đa `PRODUCT_MAX_IMAGE_MB`), dùng `createUploader` của Minh với thư mục `products`. Lưu `PathImage = /uploads/products/<tên-file>`.
- `PUT /api/products/:id` (product.update): ảnh mới thì thay và xóa file cũ (bọc try/catch, không để lỗi xóa file làm hỏng request); cho phép giữ ảnh cũ hoặc gửi `removeImage=true`.
- Sau khi commit: `emitChanged({ entity: 'product', action: 'created' | 'updated', ids: [id], actorId: req.user.id })`.
- Không cho client ghi đè `CreateDate`/`UpdateDate`/`ProductID`.

**Nghiệm thu**
- [ ] Thêm có ảnh → file nằm trong `uploads/products`, truy cập được qua `/uploads/products/...`
- [ ] Sửa đổi ảnh → file cũ bị xóa; `UpdateDate` tự đổi, `CreateDate` giữ nguyên
- [ ] Upload file `.exe` đổi đuôi `.jpg` bị từ chối (kiểm tra mime thật)

### Step 4 – Xóa 1 và xóa nhiều
- `DELETE /api/products/:id` (product.delete).
- `POST /api/products/bulk-delete` body `{ ids: number[] }`: tối đa 500 id, validate là số nguyên dương, loại trùng; xóa trong **một transaction**; trả `{ deleted: n, notFound: [ids] }`.
- Xóa file ảnh sau khi transaction commit (ảnh không dùng chung — xem Step 5 về sao chép).
- Phát `emitChanged({ action: 'deleted', ids })` một lần cho cả lô.

**Nghiệm thu**
- [ ] Xóa 3 id (1 id không tồn tại) → `deleted: 2`, `notFound: [id]`, DB đúng
- [ ] Gửi `ids: []` → `VALIDATION_ERROR`

### Step 5 – Sao chép 1 và nhiều
- `POST /api/products/:id/duplicate` và `POST /api/products/bulk-duplicate` (quyền `product.duplicate`).
- Quy tắc bản sao: tên `"<Tên gốc> (Bản sao)"` (nếu đã trùng thì thêm số: `(Bản sao 2)`), giữ nguyên các trường còn lại, `CreateDate`/`UpdateDate` = hiện tại, **sao chép file ảnh sang file mới** (để xóa bản này không làm mất ảnh bản kia).
- Bulk: trong 1 transaction, giữ thứ tự id đầu vào, trả danh sách bản ghi mới.
- Phát `emitChanged({ action: 'created', ids: [các id mới] })`.

**Nghiệm thu**
- [ ] Sao chép 1 bản ghi có ảnh → bản mới có ảnh riêng; xóa bản mới, bản gốc vẫn hiện ảnh
- [ ] Sao chép nhiều → số bản ghi tăng đúng, tên có hậu tố

### Step 6 – Phân quyền & kiểm thử
- Mỗi route gắn `authenticate` + `requirePermission('product.<action>')` đúng bảng CONTRACTS mục 6. Không kiểm tra tên role.
- Viết `__tests__/product.test.js` (jest + supertest) tối thiểu: list phân trang, tìm kiếm, tạo, sửa, xóa nhiều, sao chép, và 3 ca quyền (`guest01` đọc được nhưng tạo bị 403; `sv_minh` xóa bị 403; `admin` ok).
- Tạo file `tasks/dung/product.http` (REST Client) chứa mọi request mẫu.

**Nghiệm thu**
- [ ] `npm test` xanh cho module product
- [ ] Teacher có `product.export` nhưng không có `product.delete` → đúng như bảng phân quyền mẫu

## 5. Cách tự test
```bash
curl "localhost:5000/api/products?page=1&pageSize=10" -H "Authorization: Bearer $TOKEN"
curl -X POST localhost:5000/api/products/bulk-delete -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"ids":[14,15]}'
```

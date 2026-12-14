# THÀNH – 02: Tìm kiếm tối ưu với Meilisearch

## 1. Mục tiêu
Triển khai tìm kiếm full-text **chịu lỗi chính tả, không phân biệt dấu, có tô sáng, lọc theo facet, gợi ý tự động**. Đồng bộ dữ liệu tự động qua event bus, có phương án dự phòng khi Meilisearch tắt, và có số liệu so sánh với `LIKE` để báo cáo cho giảng viên.

## 2. Phạm vi file
**ĐƯỢC sửa:** `backend/src/modules/search/**`, `frontend/src/modules/search/**`, `docker-compose.yml` (**chỉ thêm service `meilisearch`**, báo Minh trước vì file này Minh tạo khung), `backend/.env.example` (khối THANH).
**KHÔNG sửa:** `modules/product/**` của Dũng. Dũng chỉ cần phát sự kiện `entity.changed` (đã có trong CONTRACTS); bạn đọc dữ liệu trực tiếp từ DB (qua `models.Product`).

## 3. Điều kiện tiên quyết
`scaffold-v1` (loader, event bus) và có dữ liệu `products` mẫu trong DB.

Cấu trúc:
```
modules/search/
├── index.js            { basePath: '/search', router, init }
├── meili/client.js     khởi tạo SDK `meilisearch`
├── meili/indexes.js    định nghĩa cấu hình từng index
├── sync/listener.js    lắng nghe entity.changed
├── sync/reindex.js     nạp lại toàn bộ (npm script)
├── fallback.js         tìm bằng MySQL khi Meili lỗi
├── routes.js, controller.js, service.js
└── __tests__/
```

## 4. Các Step

### Step 1 – Chạy Meilisearch & kết nối
- `docker-compose.yml`: service `meilisearch` (image `getmeili/meilisearch` phiên bản cố định, port 7700, volume dữ liệu, biến `MEILI_MASTER_KEY` lấy từ env, `MEILI_ENV=development`).
- Cài `meilisearch` (SDK JS). `meili/client.js` đọc `MEILI_HOST`, `MEILI_MASTER_KEY`; hàm `isHealthy()` (có timeout ngắn).
- Khi khởi động (`init`): kiểm tra health, **không làm sập server nếu Meili chưa chạy** (chỉ log cảnh báo).

**Nghiệm thu**
- [ ] `docker compose up -d meilisearch` → `curl localhost:7700/health` trả `available`
- [ ] Tắt Meili, khởi động backend: server vẫn chạy

### Step 2 – Thiết kế index
Tạo các index: `products`, `students`, `courses` (tuỳ chọn `kb` ở file 03).
- **products**
  - `primaryKey`: `ProductID`
  - `searchableAttributes` (theo thứ tự ưu tiên): `ProductName`, `ProductType`, `Description`, `ProductCode` (trường ảo `SP` + id đệm 6 số)
  - `filterableAttributes`: `ProductType`, `Price`, `Quantity`, `Unit`
  - `sortableAttributes`: `Price`, `Quantity`, `CreateDate`, `ProductName`
  - `displayedAttributes`: đủ các cột để bảng hiển thị như API list
  - `typoTolerance`: bật, ngưỡng từ 4 ký tự cho 1 lỗi, 8 ký tự cho 2 lỗi
  - `synonyms` tiếng Việt: ví dụ `usb ↔ ổ cứng usb`, `laptop ↔ máy tính xách tay`, `bút ↔ viết` (tự thêm 10–15 cặp phù hợp dữ liệu)
  - `stopWords`: một vài từ như `và`, `của`, `là`, `cho`, `các`
  - `rankingRules`: mặc định + tùy chọn đẩy `Quantity > 0` lên trước nếu cần
- **students**: tìm theo mã SV, họ tên, email, tên lớp; lọc `classCode`, `status`. **students**/**courses** chỉ chứa trường công khai tối thiểu (không đưa địa chỉ, SĐT, ngày sinh vào index).
- **courses**: mã, tên, mô tả, tên giảng viên; lọc `credits`.
- Hàm `applySettings()` chạy lại được nhiều lần (idempotent).

**Nghiệm thu**
- [ ] `npm run search:setup` tạo đủ index và áp cấu hình
- [ ] Gõ "usb" ra cả sản phẩm có từ đồng nghĩa đã khai báo

### Step 3 – Đồng bộ dữ liệu
- `sync/reindex.js` (`npm run search:reindex`): đọc DB theo lô 1.000 bản ghi, `addDocuments` theo lô, chờ task hoàn thành, in thống kê số tài liệu từng index.
- `sync/listener.js`: đăng ký `eventBus.on('entity.changed', handler)`; theo `entity` + `action`:
  - `created|updated` → đọc lại các bản ghi theo `ids` từ DB (qua `models.*`) rồi `addDocuments`/`updateDocuments`
  - `deleted` → `deleteDocuments(ids)`
- Mọi lỗi đồng bộ chỉ log, **không ném ra làm hỏng request của người khác**; hàng đợi thử lại đơn giản (tối đa 3 lần, lùi dần).
- Với `student`: gộp thêm `fullName`, `className` khi lập tài liệu (join bảng `users`, `classes`).

**Nghiệm thu**
- [ ] Sau khi Dũng thêm/sửa/xóa 1 sản phẩm qua API, kết quả tìm kiếm cập nhật trong vài giây mà không chạy lại reindex
- [ ] Reindex lại nhiều lần không sinh bản ghi trùng

### Step 4 – API tìm kiếm
- `GET /api/search/products` (quyền `search.use`): tham số `q`, `page`, `pageSize` (10|15), `type`, `minPrice`, `maxPrice`, `sortBy`, `sortOrder`. Dùng `attributesToHighlight`, `highlightPreTag='<mark>'`, `highlightPostTag='</mark>'`, `facets: ['ProductType']`.
- Trả về cùng cấu trúc phân trang CONTRACTS + `data[i]._highlight` + `facets`. (Meili phân trang kiểu `hitsPerPage/page` để có `totalHits`.)
- `GET /api/search?q=&index=all|products|students|courses` — tìm đa index; **kết quả `students` phải lọc theo quyền**: người không có `student.read` thì không nhận mục này (kiểm tra bằng `can`). Người có `student.read` scope `own` chỉ thấy chính mình (lọc `filter: userId = x`).
- `GET /api/search/suggest?q=` — trả tối đa 8 gợi ý (tên sản phẩm/môn học) rất nhanh (`limit: 8`, chỉ trường tên).
- **Làm sạch `<mark>`:** bảo đảm HTML trả về chỉ chứa `<mark>`; escape mọi ký tự `<`, `>` khác do dữ liệu người dùng nhập trước khi index/hiển thị.
- **Fallback:** nếu Meili không sẵn sàng → `fallback.js` tìm bằng MySQL (`LIKE` + `FULLTEXT` trên `products`), trả cùng cấu trúc, thêm cờ `meta.engine: 'mysql'` (bình thường là `'meilisearch'`).

**Nghiệm thu**
- [ ] "bút bi" ↔ "but bi" ↔ "büt bì" đều ra "Bút bi xanh Thiên Long"
- [ ] Gõ sai "gaio trinh" vẫn ra "Giáo trình ..."
- [ ] Tắt Meili → API vẫn trả kết quả với `meta.engine = 'mysql'`
- [ ] `guest01` gọi `?index=students` không nhận dữ liệu sinh viên

### Step 5 – Giao diện tìm kiếm toàn cục
- `modules/search/widget.jsx` (được layout của Minh nạp tự động): ô **Tìm nhanh** mở bằng phím `/` (khi không đang gõ ở ô khác) hoặc nút trên header. Hiển thị gợi ý theo thời gian thực (debounce 250ms), nhóm kết quả theo loại (Sản phẩm / Môn học / Sinh viên), có tô sáng `<mark>`, bấm vào chuyển trang tương ứng.
- Điều hướng bằng ↑/↓/Enter, Esc để đóng.
- `modules/search/api.js` xuất hàm `searchProducts(params)` để Dũng dùng ở Step 5 của file 03 (chỉ gọi **qua HTTP API**, không import file của bạn).
- `routes.jsx`: trang `/search` kết quả đầy đủ có bộ lọc facet (loại, khoảng giá).

**Nghiệm thu**
- [ ] Bấm `/` mở hộp tìm nhanh, gõ ra gợi ý < 300 ms cảm nhận được
- [ ] Trang `/search` lọc theo facet loại sản phẩm hoạt động

### Step 6 – Đo hiệu năng & báo cáo (để ăn điểm)
- Script `npm run search:bench`: sinh 20.000 sản phẩm giả (dùng `database/migrations` riêng hoặc script, **không đưa vào seed chính**), chạy cùng 20 truy vấn (gồm cả sai chính tả, không dấu) trên 3 phương án: `LIKE`, `FULLTEXT`, `Meilisearch`; ghi thời gian trung bình/p95 và **tỉ lệ tìm đúng**.
- Xuất `docs/search-benchmark.md` (bảng so sánh + biểu đồ nếu muốn) + 5 ví dụ đời thực nơi Meili thắng LIKE.
- Chuẩn bị 1 slide giải thích: chỉ mục ngược (inverted index), typo tolerance, ranking rules, vì sao LIKE `%x%` không dùng được index.

**Nghiệm thu**
- [ ] Có file báo cáo số liệu thật từ máy của bạn (không bịa số)

## 5. Cách tự test
```bash
curl "localhost:5000/api/search/products?q=but%20bi&pageSize=10" -H "Authorization: Bearer $TOKEN"
curl "localhost:5000/api/search/suggest?q=gia" -H "Authorization: Bearer $TOKEN"
```

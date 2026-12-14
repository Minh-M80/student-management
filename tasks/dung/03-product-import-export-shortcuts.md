# DŨNG – 03: Import / Export, Phím tắt, Hoàn thiện & tích hợp

## 1. Mục tiêu
Nhập/xuất dữ liệu Product (Excel, CSV, JSON, XML), hệ thống phím tắt cho các chức năng CRUD, tích hợp tìm kiếm thông minh của Thành, rồi nghiệm thu đủ 11 chức năng.

## 2. Phạm vi file
**ĐƯỢC sửa:** `backend/src/modules/product/importExport/**`, `backend/src/modules/product/routes.js` (thêm route), `frontend/src/modules/product/**`.
**KHÔNG sửa:** thư mục của Minh và Thành. Thư viện mới (`exceljs`, `fast-xml-parser`, `papaparse`) → tạo PR riêng chỉ chứa `package*.json`.

## 3. Điều kiện tiên quyết
Xong file 01 (backend) và 02 (frontend Step 1–5).

## 4. Các Step

### Step 1 – Export (backend)
- `GET /api/products/export` (quyền `product.export`), tham số:
  - `format`: `xlsx | csv | json | xml`
  - Phạm vi: `ids=1,2,3` (các dòng đã chọn) **hoặc** bộ lọc giống API list (`q`, `field`, `type`, `minPrice`, `maxPrice`) → xuất toàn bộ kết quả lọc (không phân trang); không có gì thì xuất tất cả.
  - `columns=ProductName,Price,...` (tùy chọn, dùng để xuất đúng các cột đang hiện).
- Cài đặt:
  - `xlsx`: dùng `exceljs`, tiêu đề tiếng Việt, độ rộng cột hợp lý, định dạng số/ngày, dòng tiêu đề đậm + `autoFilter`; ghi dạng **stream** để không tốn RAM khi nhiều dòng.
  - `csv`: UTF-8 **có BOM** (để Excel hiển thị đúng tiếng Việt), thoát dấu phẩy/xuống dòng đúng chuẩn.
  - `json`: mảng đối tượng (tên trường đúng như cột đề).
  - `xml`: `<Products><Product><ProductID>..</ProductID>...</Product></Products>`, escape ký tự đặc biệt (dùng `fast-xml-parser` builder, không nối chuỗi tay).
  - Header `Content-Disposition: attachment; filename="products_YYYYMMDD_HHmm.<ext>"`.
- Giới hạn cứng 50.000 dòng/lần xuất, vượt thì báo lỗi gợi ý thêm bộ lọc.

**Nghiệm thu**
- [ ] Mở file `.xlsx` và `.csv` bằng Excel: tiếng Việt không vỡ font
- [ ] Xuất 3 dòng đã chọn → file đúng 3 dòng
- [ ] XML mở bằng trình duyệt hợp lệ, mô tả có ký tự `&`, `<` không làm hỏng file

### Step 2 – Import (backend)
- `GET /api/products/import-template?format=xlsx|csv|json|xml` (quyền `product.import`): trả file mẫu có sẵn 2 dòng ví dụ.
- `POST /api/products/import` (quyền `product.import`), multipart `file` (tối đa `PRODUCT_IMPORT_MAX_MB`), body: `mode=skip|update`, `dryRun=true|false`.
  1. Nhận diện định dạng theo **đuôi + mime**; phân tích file thành mảng bản ghi thô (xlsx qua `exceljs`, csv qua `papaparse`, json/xml qua parser).
  2. Chuẩn hóa tên cột: chấp nhận tiêu đề tiếng Việt hoặc tên trường gốc (bảng ánh xạ), không phân biệt hoa thường/khoảng trắng.
  3. Validate **từng dòng** bằng đúng schema zod ở file 01; thu lỗi theo `{ row, field, message }`.
  4. Xử lý trùng: nếu có `ProductID` đã tồn tại → `mode=update` thì cập nhật, `mode=skip` thì bỏ qua; không có `ProductID` thì thêm mới.
  5. `dryRun=true`: chỉ trả báo cáo, không ghi DB. `dryRun=false`: ghi trong **1 transaction** theo lô (vd 500 dòng/lô); chỉ ghi khi **không có dòng lỗi** (hoặc cho phép tham số `skipInvalid=true` để bỏ dòng lỗi).
  6. Trả `{ total, inserted, updated, skipped, errors: [{ row, field, message }] }` (tối đa 100 lỗi đầu tiên + tổng số lỗi).
- Chống tấn công: giới hạn số dòng (20.000), từ chối XML có DOCTYPE/entity (chống XXE), bỏ qua các ô bắt đầu bằng `=`,`+`,`-`,`@` khi ghi lại sang file khác (CSV injection) — nếu import cho phép thì khử ký tự đầu.
- Xong thì `emitChanged({ entity: 'product', action: 'created' | 'updated', ids })`.

**Nghiệm thu**
- [ ] Import file template nguyên bản → thêm thành công 2 dòng
- [ ] File có 1 dòng giá âm → báo lỗi dòng đó rõ ràng, DB không bị ghi nửa chừng
- [ ] `dryRun=true` không làm đổi số bản ghi
- [ ] File XML chứa `<!DOCTYPE ... ENTITY ...>` bị từ chối

### Step 3 – Giao diện Import / Export
- Nút **Export** (Dropdown): chọn định dạng; nếu đang có dòng chọn → hỏi "Xuất N dòng đã chọn" / "Xuất theo bộ lọc hiện tại" / "Xuất tất cả"; truyền `columns` theo cột đang hiện. Tải file bằng `blob` (axios `responseType: 'blob'`) kèm token.
- Nút **Import** mở Modal 3 bước: (1) tải file mẫu + chọn file (`Upload.Dragger`) và chọn chế độ trùng, (2) **Xem trước** (gọi `dryRun=true`): hiện tổng số dòng, số thêm/cập nhật/bỏ qua, bảng lỗi theo dòng, (3) Xác nhận nhập thật; xong làm mới bảng.
- Nút chỉ hiện khi có quyền `product.import` / `product.export`.

**Nghiệm thu**
- [ ] Round-trip: xuất 5 dòng `xlsx` → xóa 5 dòng → import lại → dữ liệu khớp
- [ ] Bước xem trước hiển thị lỗi theo số dòng của file người dùng (dòng 1 là tiêu đề)

### Step 4 – Hệ thống phím tắt
- `shortcuts.js`: **một** object cấu hình duy nhất ánh xạ `actionId → { code, alt, ctrl, shift, label, description }` theo bảng ở `docs/CONTRACTS.md` mục 8. Mọi nơi (tooltip, trợ giúp) đọc từ đây.
- `hooks/useHotkeys.js`: gắn `keydown` ở `document`, so khớp bằng `event.code` + các phím bổ trợ, gọi `event.preventDefault()` + `stopPropagation()` khi khớp, và **gỡ listener khi unmount**.
- Quy tắc ngữ cảnh: 
  - Khi đang gõ trong ô nhập (`input`, `textarea`, `contenteditable`): chỉ cho phép phím có Alt/Ctrl (đã vậy), vẫn không chặn gõ bình thường.
  - Khi modal đang mở: chỉ `Alt+S` (lưu) và `Esc` có tác dụng, các thao tác khác tạm khóa.
  - Chỉ kích hoạt hành động nếu user có quyền tương ứng (dùng `can`) và điều kiện thỏa (ví dụ `Alt+E`/`Alt+V` cần đúng 1 dòng được chọn; `Alt+Delete`/`Alt+C` cần ≥ 1 dòng được chọn).
- Hiển thị gợi ý phím trên nút (`Tooltip`: "Thêm mới (Alt+N)") và modal trợ giúp mở bằng `Alt+/` liệt kê toàn bộ phím.
- Mô phỏng "dòng hiện tại": cho phép dùng `↑/↓` để di chuyển dòng đang tô sáng và `Space` để chọn/bỏ chọn checkbox (tùy chọn nâng cao).
- Kiểm tra va chạm với trình duyệt (Chrome/Edge/Firefox, Windows) và ghi kết quả vào `docs` của bạn; tổ hợp nào bị chiếm thì đổi trong `shortcuts.js` và cập nhật CONTRACTS qua PR.

**Nghiệm thu**
- [ ] `Alt+N` mở form thêm, `Alt+S` lưu, `Esc` đóng
- [ ] Chọn 1 dòng + `Alt+E` mở sửa; chọn 3 dòng + `Alt+Delete` mở xác nhận xóa 3
- [ ] Gõ chữ trong ô tìm kiếm không kích hoạt nhầm phím tắt; không có listener rò rỉ khi chuyển trang (kiểm tra bằng cách vào/ra trang nhiều lần)

### Step 5 – Tích hợp tìm kiếm thông minh (chờ Thành xong file 02 của Thành)
- Thêm công tắc "Tìm kiếm thông minh" trên thanh tìm kiếm. Khi bật: gọi `GET /api/search/products?q=...&page=&pageSize=&type=&minPrice=&maxPrice=` thay cho `GET /api/products`; hiển thị đoạn khớp được tô sáng từ `_highlight` (render bằng thành phần an toàn: chỉ cho phép thẻ `<mark>`, không dùng `dangerouslySetInnerHTML` với dữ liệu thô).
- Khi API tìm kiếm lỗi/không bật → tự quay về tìm kiếm LIKE và báo nhẹ nhàng.
- Dữ liệu trả về có cùng cấu trúc cột nên bảng, xóa, sao chép... vẫn hoạt động.

**Nghiệm thu**
- [ ] Bật công tắc, gõ "but bi" (không dấu) vẫn ra "Bút bi xanh Thiên Long"
- [ ] Tắt Meilisearch → ứng dụng không sập, quay về LIKE

### Step 6 – Nghiệm thu đủ 11 chức năng & chuẩn bị demo
Tự chạy và tick:
- [ ] 1. Bảng phân trang 10–15 dòng/trang
- [ ] 2. Thêm mới
- [ ] 3. Cập nhật
- [ ] 4. Xem chi tiết
- [ ] 5. Xóa 1 bản ghi và xóa nhiều bản ghi chọn từ checkbox
- [ ] 6. Tìm kiếm theo tên, mô tả, mã, loại
- [ ] 7. Sao chép 1 bản ghi
- [ ] 8. Sao chép nhiều bản ghi
- [ ] 9. Import và Export (xlsx, csv, json, xml)
- [ ] 10. Cấu hình ẩn/hiện cột (lưu theo user)
- [ ] 11. Phím tắt CRUD (+ bảng trợ giúp)
- [ ] Phân quyền: nút/route đúng theo từng role
- [ ] Không có lỗi đỏ trong console, không cảnh báo React key
- [ ] Viết kịch bản demo 5 phút (`tasks/dung/DEMO.md`): thứ tự thao tác để giảng viên thấy đủ 11 chức năng

## 5. Cách tự test
```bash
curl -OJ "localhost:5000/api/products/export?format=xlsx&ids=1,2,3" -H "Authorization: Bearer $TOKEN"
curl -X POST "localhost:5000/api/products/import" -H "Authorization: Bearer $TOKEN" \
  -F "file=@products.xlsx" -F "mode=skip" -F "dryRun=true"
```

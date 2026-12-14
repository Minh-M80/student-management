# DŨNG – 02: Product Frontend (bảng, form, chi tiết, ẩn/hiện cột)

## 1. Mục tiêu
Màn hình quản lý sản phẩm hoàn chỉnh: bảng phân trang 10–15 dòng, chọn nhiều bằng checkbox, tìm kiếm, thêm/sửa/xem/xóa/sao chép (1 và nhiều), cấu hình ẩn hiện cột.

## 2. Phạm vi file
**ĐƯỢC sửa:** `frontend/src/modules/product/**`.
**KHÔNG sửa:** `frontend/src/core/**`, `App.jsx` (module tự được nạp nhờ `routes.jsx` + `menu.js`).

## 3. Điều kiện tiên quyết
- `scaffold-v1` của Minh + `usePermission`/`<Can>` (Minh làm trong 02-auth-rbac, Step 5). Trong lúc chờ, bọc tạm bằng hàm `can = () => true` đặt trong `modules/product/utils/temp.js` rồi **thay bằng hook thật khi Minh xong**.
- Dũng xong `01-product-backend.md` Step 2 trở lên.

Cấu trúc:
```
modules/product/
├── routes.jsx     [{ path:'/products', element:<ProductPage/>, permission:'product.read' }]
├── menu.js        [{ key:'products', label:'Sản phẩm', icon:'ShoppingOutlined', path:'/products', permission:'product.read', order:30 }]
├── api.js         (axios từ core/api/client)
├── shortcuts.js   (file 03)
├── pages/ProductPage.jsx
├── components/    ProductTable, ProductToolbar, ProductFormModal, ProductDetailDrawer,
│                  ColumnSettings, ImageUpload, ...
└── hooks/         useProducts, useColumnVisibility, useHotkeys (file 03)
```

## 4. Các Step

### Step 1 – API client & hook dữ liệu
- `api.js`: `list(params)`, `get(id)`, `create(formData)`, `update(id, formData)`, `remove(id)`, `bulkRemove(ids)`, `duplicate(id)`, `bulkDuplicate(ids)`, `types()`.
- `hooks/useProducts.js` bằng React Query: key theo `{page, pageSize, sort, q, field, filters}`, `keepPreviousData` để chuyển trang không nháy; mutation sau thành công `invalidateQueries`.

**Nghiệm thu**
- [ ] Bảng chuyển trang không bị trắng giữa các lần tải

### Step 2 – Bảng chính
- Ant Design `Table` với phân trang **phía server**: `pageSize` mặc định 10, tùy chọn `[10, 15]`, hiển thị tổng số bản ghi.
- Cột: Mã (`ProductID`, hiển thị dạng `SP000012`), Ảnh (thumbnail, ảnh lỗi → ảnh thay thế), Tên, Loại, Số lượng, Đơn vị, Giá (định dạng `vi-VN` + "₫"), Mô tả (cắt `ellipsis` có tooltip), Ngày tạo, Ngày cập nhật (định dạng `DD/MM/YYYY HH:mm`), cột Thao tác (Xem / Sửa / Sao chép / Xóa).
- `rowSelection` (checkbox) để chọn nhiều; **giữ lựa chọn khi chuyển trang** (lưu `selectedRowKeys` theo id trong state); hiển thị "Đã chọn N bản ghi" + nút "Bỏ chọn tất cả".
- Sắp xếp theo cột (server-side) cho các cột trong whitelist.
- Skeleton khi tải, `Empty` khi không có dữ liệu.
- Nút/cột thao tác ẩn bằng `<Can>` theo quyền tương ứng (`product.update`, `product.delete`, `product.duplicate`).

**Nghiệm thu**
- [ ] Hiển thị đúng 10 dòng/trang, đổi sang 15 dòng hoạt động
- [ ] Chọn 2 bản ghi ở trang 1, sang trang 2 chọn thêm 1 → thanh trạng thái báo đã chọn 3

### Step 3 – Thanh công cụ: tìm kiếm & lọc
- Ô tìm kiếm có `debounce 400ms`, kèm `Select` "Tìm theo": Tất cả / Tên / Mô tả / Mã / Loại.
- Bộ lọc: `Select` loại sản phẩm (lấy từ `types()`), khoảng giá (InputNumber từ–đến), nút "Xóa bộ lọc".
- Đồng bộ trạng thái bảng lên URL query (`?page=2&q=bút`) để F5 hoặc chia sẻ link không mất bộ lọc.
- Trong lúc tải, giữ nguyên dữ liệu cũ mờ đi (không nhảy layout).

**Nghiệm thu**
- [ ] Gõ "bút" → bảng lọc đúng, quay về trang 1
- [ ] F5 giữ nguyên trang/tìm kiếm/sắp xếp

### Step 4 – Thêm mới, Cập nhật, Xem chi tiết
- `ProductFormModal`: dùng `Form` của Ant Design, dùng chung cho thêm và sửa. Trường: Tên, Loại (Select cho phép nhập mới — `mode="tags"` giới hạn 1 giá trị), Số lượng, Đơn vị, Giá, Mô tả (TextArea), Ảnh.
- `ImageUpload`: chọn file, xem trước, giới hạn kích thước/định dạng ở client (khớp server), nút xóa ảnh.
- Validate client giống zod ở backend; lỗi trả từ server (`errors[]`) đổ vào đúng ô nhập.
- Gửi `FormData`; sau khi lưu: đóng modal, thông báo, làm mới bảng, giữ trang hiện tại.
- `ProductDetailDrawer`: hiển thị toàn bộ trường (ảnh lớn, mô tả đầy đủ, ngày tạo/cập nhật), có nút Sửa nhanh.
- Bấm đúp vào dòng = mở chi tiết.

**Nghiệm thu**
- [ ] Thêm sản phẩm không ảnh và có ảnh đều thành công
- [ ] Nhập giá âm hiển thị lỗi tiếng Việt ngay ở ô Giá, chưa gửi request
- [ ] Sửa sản phẩm, đóng mở lại thấy dữ liệu mới

### Step 5 – Xóa & sao chép (1 và nhiều)
- Xóa 1: `Popconfirm`. Xóa nhiều: nút "Xóa đã chọn (N)" mở `Modal.confirm` nêu số lượng và vài tên đầu; sau khi xóa, bỏ chọn và nếu trang hiện tại rỗng thì lùi về trang trước.
- Sao chép 1: nút trên dòng. Sao chép nhiều: nút "Sao chép đã chọn (N)". Sau khi xong thông báo "Đã tạo N bản sao" và làm mới bảng.
- Khi API trả `notFound` (một số id không còn tồn tại) hiển thị cảnh báo thay vì báo thành công hoàn toàn.
- Các nút "đã chọn" chỉ bật khi có chọn.

**Nghiệm thu**
- [ ] Xóa 3 bản ghi đã chọn thành công, danh sách và tổng số cập nhật đúng
- [ ] Xóa hết bản ghi ở trang cuối → tự lùi trang, không hiện trang trống

### Step 6 – Cấu hình ẩn/hiện cột
- `ColumnSettings`: nút "Cột" mở `Popover`/`Drawer` chứa danh sách `Checkbox` cho từng cột (trừ cột checkbox và Thao tác luôn hiện), nút "Chọn tất cả", "Mặc định".
- `hooks/useColumnVisibility.js`: lưu cấu hình vào `localStorage` với khóa `product.columns.v1.<userId>` (mỗi user một cấu hình), có `try/catch` khi đọc/ghi; cột mới thêm sau này mặc định hiện.
- Không cho ẩn hết cột dữ liệu (tối thiểu 1 cột, ví dụ Tên).
- (Nâng cao, tùy chọn) kéo thả đổi thứ tự cột.

**Nghiệm thu**
- [ ] Ẩn "Mô tả" và "Ngày cập nhật" → F5 vẫn giữ nguyên; đăng nhập user khác có cấu hình riêng
- [ ] Nút "Mặc định" đưa về trạng thái ban đầu

## 5. Cách tự test (thủ công)
Đăng nhập lần lượt `admin` (thấy đủ nút), `gv_an` (thấy xuất, không có xóa), `sv_minh` / `guest01` (chỉ xem). Chạy qua toàn bộ 11 chức năng theo checklist ở file 03.

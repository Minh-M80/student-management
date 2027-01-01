# Step chuyển mục Sản phẩm thành Tin tức

## Mục tiêu

Đổi trải nghiệm của module Product thành **Quản lý tin tức** trong dự án quản lý sinh viên, đồng thời hạn chế tác động đến code của các thành viên khác.

Quy ước dữ liệu dùng trong giao diện tin tức:

| Trường hiện tại | Ý nghĩa khi dùng làm tin tức |
| --- | --- |
| `ProductName` | Tiêu đề tin |
| `ProductType` | Danh mục tin |
| `Description` | Nội dung tin |
| `PathImage` | Ảnh đại diện |
| `CreateDate` | Ngày đăng |
| `UpdateDate` | Ngày cập nhật |
| `Price`, `Quantity`, `Unit` | Trường cũ, không dùng trong nghiệp vụ tin tức |

## Nguyên tắc giữ tương thích

- Giữ bảng `products`, model `Product` và các cột hiện có.
- Giữ route `/products` và API `/api/products` trong đợt chuyển đổi này. Chỉ đổi nhãn giao diện thành Tin tức.
- Không yêu cầu Admin nhập Giá, Số lượng hoặc Đơn vị. Nếu backend hiện vẫn bắt buộc các trường này, bổ sung giá trị mặc định ở validator/service trong module Product và giữ nguyên khả năng nhận payload cũ.
- Không xóa bảng `carts`, `orders`, `order_items` hoặc module backend tương ứng trong đợt đầu. Gỡ trải nghiệm mua hàng và quyền sử dụng của Sinh viên, sau đó chỉ dọn backend/database nếu đã rà soát tham chiếu và được nhóm thống nhất.
- Search, Chatbot và Dashboard cũng đọc dữ liệu Product. Giữ hợp đồng nội bộ trong lượt chuyển đổi này để giảm ảnh hưởng đến phần dùng chung. Nhãn “sản phẩm” và mã `SP...` ở Search/Chatbot nằm ngoài phạm vi hiện tại và cần task riêng nếu muốn đổi đồng bộ toàn ứng dụng.

## Các bước thực hiện

### Step 1 — Rà soát phạm vi và hợp đồng hiện tại

- Kiểm tra Product API, validator, model, import/export và các test đang phụ thuộc vào `Price`, `Quantity`, `Unit`.
- Kiểm tra nơi đăng ký route/menu, quyền của Admin, Giáo viên và Sinh viên.
- Tìm toàn repo các tham chiếu tới `ProductShop`, `api.shop`, cart, orders và các permission `cart.*` / `order.*`.
- Ghi lại các hành vi cũ cần giữ tương thích: CRUD, tìm kiếm, lọc, phân trang, ảnh, import/export và phân quyền.

**File cần xem:**

- `backend/src/modules/product/models/Product.js`
- `backend/src/modules/product/validators.js`
- `backend/src/modules/product/service.js`
- `backend/src/modules/product/importExport/index.js`
- `backend/src/modules/product/routes.js`
- `frontend/src/modules/product/routes.jsx`
- `frontend/src/modules/product/menu.js`
- `frontend/src/modules/product/pages/ProductPage.jsx`
- `frontend/src/modules/product/components/ProductShop.jsx`
- `frontend/src/modules/product/api.shop.js`
- Các file seed/migration RBAC trong `database/`

### Step 2 — Đổi giao diện quản lý thành Tin tức

- Đổi tiêu đề trang, menu, nút và thông báo từ “Sản phẩm” sang “Tin tức”.
- Đổi nhãn cột và form:
  - Tên sản phẩm → Tiêu đề
  - Loại sản phẩm → Danh mục
  - Mô tả → Nội dung
  - Ảnh sản phẩm → Ảnh đại diện
- Giữ nguyên field nội bộ trong request/response để không phải đổi schema database và tránh làm hỏng consumer hiện tại.
- Bỏ ô Giá, Số lượng, Đơn vị khỏi form, bảng, bộ lọc và chi tiết tin.
- Kiểm tra backend validator/service. Tin mới phải tạo được mà Admin không nhập các trường thương mại. Nếu cần, đặt mặc định trung tính ở backend, giữ việc nhận payload Product cũ và không đổi tên cột.
- Giữ chức năng CRUD, tìm kiếm, lọc danh mục, phân trang, sắp xếp, chọn cột và ảnh đại diện.

**File dự kiến sửa:**

- `frontend/src/modules/product/pages/ProductPage.jsx`
- `frontend/src/modules/product/menu.js`
- `frontend/src/modules/product/components/` liên quan form, chi tiết và cột
- `backend/src/modules/product/validators.js`
- `backend/src/modules/product/service.js`

### Step 3 — Chuyển Import/Export sang dữ liệu tin tức

- Đổi nhãn cột/template sang Tiêu đề, Danh mục, Nội dung, Ảnh đại diện và ngày đăng/cập nhật.
- Không đưa Giá, Số lượng, Đơn vị vào giao diện hoặc file export mặc định của Tin tức.
- Cho phép import nhận tên cột tiếng Việt mới và các tên field Product cũ. Cả hai loại header đều ánh xạ về field nội bộ hiện tại.
- Giữ `ProductID` nếu cần để import lại file đã export và hỗ trợ skip/update.
- Bổ sung mặc định cho các cột thương mại khi import tin tức nếu database hoặc validator vẫn yêu cầu chúng.
- Giữ các biện pháp bảo mật và kiểm tra đang có: giới hạn dòng, validate từng dòng, dry-run, skip/update, CSV Injection và XXE.

**File dự kiến sửa:**

- `backend/src/modules/product/importExport/index.js`
- `backend/src/modules/product/validators.js`
- `frontend/src/modules/product/components/ImportExportModal.jsx`
- `frontend/src/modules/product/api.importExport.js`
- Test import/export hiện có trong module Product

### Step 4 — Gỡ luồng Cửa hàng, Giỏ hàng và Đơn hàng khỏi giao diện

- Sinh viên chỉ xem danh sách/chi tiết tin tức, không thấy nút Thêm vào giỏ, giỏ hàng, thanh toán hoặc đơn hàng.
- Admin tiếp tục có các thao tác quản lý tin tức theo permission hiện hành.
- Giáo viên chỉ thấy chức năng được RBAC cho phép. Không cấp quyền quản lý nếu yêu cầu của nhóm là chỉ xem.
- Gỡ nhánh render `ProductShop` và lời gọi `api.shop` khỏi trang Product sau khi kiểm tra không còn consumer nào.
- Thu hồi quyền Sinh viên `cart.*` và `order.create` trong migration RBAC có thể chạy an toàn nhiều lần. Giữ module API và bảng cart/order tạm thời cho đến khi rà soát phụ thuộc và thống nhất dọn riêng.
- Sau khi chạy migration, quyền có thể còn trong Redis cache tối đa 5 phút. Chờ hết TTL hoặc xóa riêng key cache của role Sinh viên trước khi nghiệm thu việc chặn API cart/order.

**File dự kiến sửa:**

- `frontend/src/modules/product/pages/ProductPage.jsx`
- `frontend/src/modules/product/components/ProductShop.jsx` và `frontend/src/modules/product/api.shop.js` nếu không còn consumer
- Migration RBAC mới trong `database/migrations/`
- Seed quyền trong `database/student_management.sql` nếu cần đồng bộ môi trường mới

### Step 5 — Giữ model và database ổn định

- Giữ `Product.js` ánh xạ bảng `products` và giữ tên cột hiện tại.
- Không xóa `Price`, `Quantity`, `Unit` trong migration này. Chúng bị ẩn khỏi form, bảng và export tin tức.
- Không xóa hoặc đổi cấu trúc bảng `products`.
- Không chạy `DROP TABLE` cho cart/order trong đợt đầu.
- Chỉ thêm migration nếu cần cập nhật permission hoặc giá trị mặc định. Migration phải tránh xóa dữ liệu.

### Step 6 — Cập nhật test và xác minh tương thích

- Backend test: CRUD tin tức không cần client gửi `Price`, `Quantity`, `Unit`; tìm kiếm/lọc/phân trang; upload ảnh; import/export header tiếng Việt và header cũ; quyền truy cập.
- Regression test: payload Product cũ vẫn được API xử lý theo hợp đồng hiện có nếu còn consumer.
- Frontend test thủ công: Admin tạo/sửa/xóa tin; Sinh viên xem tin; role không có quyền không thấy hoặc gọi được thao tác quản lý.
- Xác minh không còn nút hoặc request giỏ hàng/checkout trên giao diện Tin tức.
- Chạy `npm test -- --runInBand` và `npm run lint` trong `backend`.
- Chạy `npm run lint` và `npm run build` trong `frontend`.

## Tiêu chí nghiệm thu

- `/products` được hiển thị với tên **Tin tức** và dùng cùng dữ liệu trong bảng `products`.
- Admin tạo tin chỉ cần nhập tiêu đề, danh mục, nội dung và ảnh tùy chọn.
- Tìm kiếm, lọc danh mục, phân trang, CRUD, ảnh và Import/Export vẫn hoạt động.
- Sinh viên xem tin được nhưng không thấy hoặc gọi được cart/checkout.
- Bảng `products` và các cột hiện có vẫn được giữ. Không làm thay đổi ngoài ý muốn các module khác.
- Test, lint và build đều đạt.

## Thứ tự triển khai đề xuất

1. Rà soát tham chiếu và hợp đồng API.
2. Đổi nhãn, form và bảng sang Tin tức.
3. Điều chỉnh mặc định backend để không yêu cầu trường thương mại.
4. Chuyển Import/Export sang header tin tức, giữ alias cũ.
5. Gỡ shop/cart/order khỏi giao diện và thu hồi permission mua hàng.
6. Chạy test, lint, build rồi demo theo từng role.

Đây là checklist triển khai. Chưa thay đổi code hoặc database khi chỉ tạo tài liệu này.

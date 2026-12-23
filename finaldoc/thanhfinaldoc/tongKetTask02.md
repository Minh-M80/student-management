# Tổng kết Task 02 – Tìm kiếm với Meilisearch

## 1. Nội dung task

Task 02 bổ sung tìm kiếm toàn văn cho hệ thống sinh viên. Meilisearch được dùng khi sẵn sàng; khi dịch vụ ngừng hoạt động, backend chuyển sang tìm kiếm MySQL. Chức năng gồm cấu hình index, nạp lại dữ liệu, đồng bộ thay đổi qua event bus, API tìm kiếm có phân quyền, giao diện Tìm nhanh và benchmark so sánh với `LIKE`/`FULLTEXT`.

Các index sản phẩm ban đầu được mở rộng theo các yêu cầu bổ sung của Thành:

| Index | Dữ liệu được tìm | Phạm vi hiển thị |
|---|---|---|
| `products` | Tên, loại, mô tả, mã sản phẩm `SP` + ID | Người có `search.use` |
| `students` | Mã SV, tên, email, lớp | Chỉ tài khoản có `student.read`; scope `own` chỉ được truy vấn chính mình ở API. Tìm nhanh ẩn nhóm sinh viên với phiên sinh viên. |
| `courses` | Mã, tên, mô tả, tên giảng viên | Người có `search.use` |
| `teachers` | Mã GV, tên, khoa, chuyên môn, học vị | Theo `teacher.read` và scope của quyền |
| `classes` | Mã lớp, tên lớp, năm học | Theo `class.read` và scope của quyền |
| `users` | Tên đăng nhập, tên, email, trạng thái | Theo `user.read` |

API tìm sản phẩm riêng giữ các tham số phân trang, loại và giá. Trang `/search` được mở rộng thành trang kết quả tổng hợp theo nhóm; theo yêu cầu bổ sung sau đó, các bộ lọc loại sản phẩm và khoảng giá đã được bỏ khỏi trang này. Các nhóm ở trang tổng hợp có phân trang riêng. Khi chọn một kết quả, ứng dụng chuyển tới trang chức năng tương ứng và điền mã/tên đăng nhập vào ô tìm kiếm.

## 2. Cấu trúc file và tác dụng

### 2.1 Cấu hình và phụ thuộc

| File | Tác dụng |
|---|---|
| `docker-compose.yml` | Khai báo container Meilisearch, cổng `7700`, volume lưu index, master key lấy từ biến môi trường và chính sách restart. |
| `backend/.env.example` | Cung cấp `MEILI_HOST` và `MEILI_MASTER_KEY` mẫu để backend kết nối Meilisearch. Không commit file `.env` chứa cấu hình máy cá nhân. |
| `backend/package.json` | Khai báo SDK `meilisearch` trong dependencies backend. Các script setup/reindex/benchmark hiện chạy trực tiếp bằng `node`, chưa khai báo npm script riêng. |

### 2.2 Backend – module Search

| File | Tác dụng |
|---|---|
| `backend/src/modules/search/index.js` | Đăng ký module ở `/api/search`, gắn models, đăng ký listener đồng bộ và kiểm tra health khi backend khởi động. Meilisearch tắt không làm backend dừng. |
| `backend/src/modules/search/meili/client.js` | Khởi tạo Meilisearch SDK từ `MEILI_HOST`/`MEILI_MASTER_KEY`; kiểm tra health với timeout ngắn. |
| `backend/src/modules/search/meili/indexes.js` | Khai báo primary key, searchable/filterable/sortable/displayed attributes, typo tolerance, synonyms, stop words và ranking rules cho sáu index; áp settings theo cách chạy lại được. |
| `backend/src/modules/search/setup.js` | Script áp dụng cấu hình index bằng `applySettings()`. |
| `backend/src/modules/search/sync/documents.js` | Đọc và chuẩn hóa document từ Product, Student, Course, Teacher, User và Class; bổ sung mã sản phẩm và thông tin liên quan như tên/lớp/giảng viên. |
| `backend/src/modules/search/sync/listener.js` | Nghe `entity.changed`, upsert hoặc xóa document, chia lô ID, thử lại lỗi tối đa ba lần và xóa cache liên quan. Listener hiện ánh xạ event của product/student/course/teacher/class. |
| `backend/src/modules/search/sync/reindex.js` | Đọc DB theo lô tối đa 1.000 dòng, nạp lại từng index, chờ Meilisearch task hoàn tất và in số document đã nạp. Có hỗ trợ products, students, courses, teachers, users, classes. |
| `backend/src/modules/search/fallback.js` | Tìm kiếm bằng MySQL khi Meilisearch không khỏe; hỗ trợ sản phẩm và các nhóm kết quả toàn cục, phân trang, đếm kết quả và tạo dữ liệu highlight. |
| `backend/src/modules/search/routes.js` | Khai báo endpoint sản phẩm, tìm toàn cục và suggest; yêu cầu đăng nhập, `search.use` và validate query. |
| `backend/src/modules/search/controller.js` | Chuyển query đã validate tới service và tạo response API chuẩn. |
| `backend/src/modules/search/service.js` | Điều phối Meilisearch/MySQL, phân quyền index và scope `own`, xây kết quả toàn cục, phân trang, highlight, facets và gợi ý; sử dụng Redis cache. |
| `backend/src/modules/search/validators.js` | Kiểm tra q, index, page/pageSize, lọc/giá/sắp xếp sản phẩm và suggest. Global search cho pageSize 8, 10 hoặc 15. |
| `backend/src/modules/search/bench.js` | Tạo dữ liệu benchmark riêng, đo LIKE/FULLTEXT/Meilisearch, tính trung bình/P95/hit rate, ghi báo cáo và dọn bảng/index tạm trong `finally`. |
| `backend/src/modules/search/search-benchmark.md` | Báo cáo benchmark được sinh bởi `bench.js`; gồm số liệu, cấu hình đo và ví dụ truy vấn. |

### 2.3 Frontend – Search và tích hợp điều hướng

| File | Tác dụng |
|---|---|
| `frontend/src/modules/search/routes.jsx` | Đăng ký route `/search`, bảo vệ bằng `search.use`. |
| `frontend/src/modules/search/menu.js` | Khai báo mục menu Tìm kiếm. |
| `frontend/src/modules/search/api.js` | Gọi API `/search/products` và `/search`; có hỗ trợ index/page/pageSize cho truy vấn toàn cục. |
| `frontend/src/modules/search/widget.jsx` | Tạo hộp Tìm nhanh: nút header/phím `/`, debounce 250 ms, nhóm kết quả, tô sáng, ↑/↓/Enter/Esc và link “Xem tất cả kết quả”. |
| `frontend/src/modules/search/pages/SearchPage.jsx` | Trang tìm kiếm tổng hợp theo nhóm, gọi API theo từng index để mỗi nhóm phân trang độc lập; kết quả được giới hạn bởi quyền người dùng. |
| `frontend/src/modules/search/components/HighlightedText.jsx` | Hiển thị nội dung và đoạn `<mark>` do backend tạo thành các node React. |
| `frontend/src/modules/search/search.css` | Kiểu dáng cho hộp tìm nhanh, kết quả theo nhóm và trang kết quả tổng hợp. |
| `frontend/src/modules/product/pages/ProductPage.jsx` | Nhận `q` từ điều hướng Tìm nhanh và cập nhật bộ lọc sản phẩm quản trị. |
| `frontend/src/modules/product/components/ProductShop.jsx` | Nhận mã sản phẩm trong URL và điền/tìm ở trang cửa hàng của người dùng. |
| `frontend/src/modules/students/pages/StudentPage.jsx` | Nhận mã sinh viên từ URL; giữ hành vi trang hồ sơ sinh viên theo quyền. |
| `frontend/src/modules/teachers/pages/TeacherPage.jsx` | Nhận mã giảng viên từ URL và lọc danh sách giảng viên. |
| `frontend/src/modules/classes/pages/ClassPage.jsx` | Nhận mã lớp từ URL và lọc danh sách lớp. |
| `frontend/src/modules/courses/pages/CoursePage.jsx` | Nhận mã môn học từ URL và lọc danh sách môn. |
| `frontend/src/modules/users/pages/UserPage.jsx` | Nhận tên đăng nhập từ URL và lọc danh sách người dùng. |

Các file trang ngoài `modules/search` được cập nhật theo yêu cầu điều hướng sau khi task Search đã triển khai. Khi bấm kết quả, URL mang `q` là mã cần tìm; trang đích theo dõi URL và cập nhật ô tìm kiếm mà không yêu cầu tải lại toàn bộ trang.

## 3. Quy trình chạy

### 3.1 Chuẩn bị môi trường và chạy Meilisearch

Tạo `backend/.env` từ `.env.example` nếu chưa có, rồi điền cấu hình MySQL, `MEILI_HOST` và `MEILI_MASTER_KEY`. Tại thư mục gốc dự án, chạy:

```powershell
docker compose --env-file backend/.env up -d meilisearch
curl.exe http://localhost:7700/health
```

Kết quả health mong đợi có trạng thái `available`. Nếu Meilisearch dừng, backend vẫn khởi động và API tìm kiếm chuyển sang MySQL.

### 3.2 Cài dependencies và chạy backend

Chạy từ thư mục `backend` (cài dependencies nếu chưa làm):

```powershell
npm install
npm run dev
```

Module loader nạp `src/modules/search/index.js`, gắn routes, models và event listener. Không chạy riêng `index.js`, `routes.js`, `controller.js` hay `service.js`; các file này được server gọi theo luồng request.

### 3.3 Tạo index và nạp dữ liệu

Sau khi Meilisearch và MySQL sẵn sàng, chạy lần lượt từ thư mục `backend`:

```powershell
node src/modules/search/setup.js
node src/modules/search/sync/reindex.js
```

`setup.js` tạo/cập nhật settings cho các index. `reindex.js` nạp dữ liệu hiện có theo lô. Chạy lại reindex để làm mới index sau khi cần; script không tạo document trùng vì document dùng primary key ổn định.

Trong quá trình chạy ứng dụng, `sync/listener.js` tiếp nhận event và cập nhật index cho entity được ánh xạ. User index được nạp khi reindex; nếu dữ liệu user thay đổi mà module users không phát event được listener nhận, chạy lại reindex để đồng bộ.

### 3.4 Chạy frontend

Mở PowerShell khác, từ thư mục `frontend` chạy:

```powershell
npm install
npm run dev
```

Đăng nhập bằng tài khoản có quyền `search.use`. Dùng nút **Tìm nhanh** hoặc phím `/`; gõ từ khóa, chọn một gợi ý để chuyển đến trang đích, hoặc chọn “Xem tất cả kết quả” để xem các nhóm và phân trang riêng.

### 3.5 Kiểm tra API và fallback

Sau khi lấy access token từ API login, ví dụ gọi từ PowerShell ở thư mục gốc:

```powershell
$headers = @{ Authorization = "Bearer $TOKEN" }
Invoke-RestMethod -Uri 'http://localhost:5000/api/search/products?q=but%20bi&page=1&pageSize=10' -Headers $headers
Invoke-RestMethod -Uri 'http://localhost:5000/api/search?q=gaio%20trinh&index=all' -Headers $headers
Invoke-RestMethod -Uri 'http://localhost:5000/api/search/suggest?q=gia' -Headers $headers
```

Xem `meta.engine`: `meilisearch` nghĩa là API đang dùng Meilisearch; `mysql` nghĩa là đang fallback. Để kiểm tra fallback, có thể dừng Meilisearch ở thư mục gốc, gọi lại API, rồi bật lại:

```powershell
docker compose --env-file backend/.env stop meilisearch
# Gọi API tìm kiếm và xác nhận meta.engine là mysql
docker compose --env-file backend/.env start meilisearch
```

### 3.6 Chạy benchmark

Benchmark cần MySQL và Meilisearch đang hoạt động. Từ `backend` chạy:

```powershell
node src/modules/search/bench.js
```

Script tạo bảng MySQL và index Meilisearch tạm với tên riêng, chạy các phép đo, ghi `backend/src/modules/search/search-benchmark.md`, sau đó dọn tài nguyên tạm. Nó không ghi vào bảng `products` chính hay seed chính.

## 4. Thuật toán chính và vị trí

| Thuật toán / quy tắc | File | Mô tả |
|---|---|---|
| Xếp hạng tìm kiếm | `backend/src/modules/search/meili/indexes.js` | Index sản phẩm ưu tiên `words`, `typo`, `proximity`, `attributeRank`, `sort`, `wordPosition`, `exactness`. Thứ tự `searchableAttributes` cũng quyết định mức ưu tiên thuộc tính. |
| Chịu lỗi gõ và đồng nghĩa | `backend/src/modules/search/meili/indexes.js` | Bật typo tolerance: một lỗi từ độ dài 4 ký tự, hai lỗi từ 8 ký tự; khai báo synonyms cho từ như laptop/máy tính xách tay, bút/viết, bàn phím/keyboard. Stop words bỏ một số từ phổ biến tiếng Việt. |
| Tạo mã sản phẩm ảo | `backend/src/modules/search/sync/documents.js`, `backend/src/modules/search/fallback.js` | Sinh `ProductCode` theo dạng `SP` + ID đệm đủ sáu chữ số để index và tìm bằng mã. |
| Nạp lại theo lô và khóa chính | `backend/src/modules/search/sync/reindex.js` | Duyệt theo ID tăng dần, giới hạn 1.000 document/lô, chờ task Meilisearch hoàn tất rồi tiếp tục; primary key giúp upsert ổn định. |
| Đồng bộ event và retry | `backend/src/modules/search/sync/listener.js` | Event `created`/`updated` đọc lại dữ liệu từ DB rồi upsert; `deleted` xóa document. Lỗi thử tối đa ba lần với thời gian chờ tăng theo cấp số nhân, không làm hỏng request nghiệp vụ. |
| Chọn Meilisearch hay MySQL | `backend/src/modules/search/service.js` | Kiểm tra `isHealthy()`. Nếu Meilisearch sẵn sàng thì truy vấn index; nếu không hoặc lời gọi lỗi thì chạy fallback MySQL. API trả `meta.engine` cho biết engine sử dụng. |
| Tìm sản phẩm fallback | `backend/src/modules/search/fallback.js` | Tạo điều kiện `LIKE` theo token trên tên/loại/mô tả/mã và kết hợp `MATCH ... AGAINST` trên tên/mô tả; truy vấn có bind replacements, đếm tổng, phân trang, sắp xếp và tính facets. |
| Tìm toàn cục fallback | `backend/src/modules/search/fallback.js` | Tách query thành token; mỗi token phải xuất hiện ở một trong các cột tìm kiếm của entity. Dùng truy vấn tham số hóa, join tên/lớp/giảng viên khi cần, đếm và phân trang theo từng index. |
| Quyền và scope dữ liệu | `backend/src/modules/search/service.js`, `backend/src/modules/search/fallback.js` | Kiểm tra `student.read`, `teacher.read`, `class.read`, `user.read`; scope `own` thêm điều kiện ID người dùng cho entity tương ứng. API student không trả `userId` nội bộ trong document. |
| Tô sáng an toàn | `backend/src/modules/search/service.js`, `backend/src/modules/search/fallback.js`, `frontend/src/modules/search/components/HighlightedText.jsx` | Backend dùng marker ngẫu nhiên tạm để chỉ chuyển marker highlight thành `<mark>` và escape ký tự HTML còn lại. Fallback escape nội dung trước khi bọc match. Frontend tách `<mark>` thành React nodes, không render chuỗi HTML thô. |
| Cache và xóa cache | `backend/src/modules/search/service.js`, `backend/src/modules/search/sync/listener.js` | Cache ngắn hạn theo query/quyền ở Redis; event cập nhật entity invalidates namespace search liên quan. |
| Gợi ý và phím tắt | `frontend/src/modules/search/widget.jsx` | Debounce 250 ms, hủy request cũ bằng `AbortController`, điều hướng danh sách bằng ↑/↓/Enter, Esc đóng hộp tìm kiếm; `/` chỉ mở khi focus không ở ô nhập liệu. |
| Phân trang kết quả toàn cục | `backend/src/modules/search/service.js`, `backend/src/modules/search/fallback.js`, `frontend/src/modules/search/pages/SearchPage.jsx` | API nhận `page/pageSize`; mỗi nhóm UI giữ page riêng và hiển thị tổng số kết quả của nhóm. |
| Benchmark | `backend/src/modules/search/bench.js` | Đo 20 truy vấn × 5 vòng cho mỗi engine; tính average, nearest-rank P95 và hit@10 dựa trên ID mục tiêu đã biết. Bảng benchmark có FULLTEXT index độc lập. |

## 5. Kết quả benchmark đã ghi

Báo cáo hiện tại dùng 20.000 sản phẩm tổng hợp, 20 truy vấn, mỗi truy vấn chạy năm lần trên từng phương án (100 request/engine):

| Phương án | Trung bình | P95 | Hit@10 |
|---|---:|---:|---:|
| LIKE | 47.48 ms | 85.56 ms | 55.0% |
| FULLTEXT | 1.05 ms | 1.60 ms | 65.0% |
| Meilisearch | 6.20 ms | 8.34 ms | 70.0% |

Đây là kết quả của bộ dữ liệu và truy vấn tổng hợp trong báo cáo, không đại diện cho độ chính xác trên toàn bộ dữ liệu thực tế. FULLTEXT có thời gian trung bình thấp nhất trong lượt đo này; Meilisearch có hit@10 cao nhất trong bộ truy vấn đó.

## 6. Cách dữ liệu được nạp và thứ tự file chạy

### 6.1 Khi khởi động backend

Các file xử lý request không được chạy thủ công từng file. Server và module loader gọi chúng theo luồng sau:

1. `backend/src/server.js` nạp cấu hình, kết nối MySQL, rồi gọi `app.initialize()`.
2. `backend/src/app.js` gọi `loadModules(app)` từ `backend/src/core/loader.js`.
3. Loader đọc các thư mục module theo thứ tự tên, rồi đọc các file trong `models/` theo thứ tự tên. Loader khởi tạo model Sequelize cho toàn hệ thống trước khi gọi association của các model.
4. Sau associations, loader đọc từng `modules/<tên>/index.js`, mount router và gọi `init({ models, eventBus })`. Ở checkout hiện tại, `search` được nạp sau `rbac` và trước `students` theo thứ tự thư mục alphabet.
5. `backend/src/modules/search/index.js` nhận models/event bus, gọi `service.setModels(models)`, đăng ký `sync/listener.js`, rồi gọi `meili/client.js` để kiểm tra health. Nếu health không sẵn sàng, backend ghi cảnh báo và tiếp tục chạy.
6. Khi có HTTP request, luồng là `routes.js` → middleware authenticate/quyền/validate → `controller.js` → `service.js` → Meilisearch hoặc `fallback.js` → response trả về frontend.

### 6.2 Khi tạo/cập nhật index

Chạy `node src/modules/search/setup.js` từ thư mục `backend`. Thứ tự xử lý là:

1. `setup.js` đọc `backend/.env`.
2. `meili/indexes.js` gọi `meili/client.js` lấy client và đọc danh sách index hiện có.
3. Với từng index chưa tồn tại, tạo index bằng primary key tương ứng; nếu đã tồn tại thì xác nhận primary key.
4. Gửi settings cho index và chờ task Meilisearch hoàn tất trước khi chuyển sang index kế tiếp.

File settings được duyệt theo thứ tự khai báo: `products` → `students` → `courses` → `teachers` → `users` → `classes`. `setup.js` chỉ tạo index/settings, chưa nạp các document từ MySQL.

### 6.3 Khi nạp dữ liệu ban đầu hoặc reindex

Sau khi setup, chạy `node src/modules/search/sync/reindex.js` từ `backend`. Trình tự là:

1. `sync/reindex.js` đọc `.env`, kết nối DB và gọi `loadModules(express())` để lấy các model Sequelize đã khởi tạo cùng associations.
2. `reindexAll()` duyệt `indexDefinitions` theo thứ tự: `products` → `students` → `courses` → `teachers` → `users` → `classes`.
3. Mỗi index lấy entity tương ứng qua `sync/documents.js`. Truy vấn dùng ID tăng dần (`afterId`) và tối đa 1.000 document mỗi lô.
4. Lô document được gửi bằng `index.addDocuments()`; script chờ `waitTask()` thành công rồi mới đọc lô kế tiếp.
5. Khi hết dữ liệu, script in số document từng index và đóng kết nối Sequelize.

Ví dụ, document student được ghép thông tin cần tìm từ bảng students, users và classes. Document course lấy thêm tên giảng viên. Document product có mã ảo `ProductCode`; các document khác chỉ chọn trường được dùng để tìm/hiển thị.

### 6.4 Khi dữ liệu nghiệp vụ được thêm, sửa hoặc xóa

Sau khi module Search đã đăng ký listener lúc backend khởi động:

1. Module nghiệp vụ phát `entity.changed` gồm `entity`, `action` và ID bản ghi.
2. `sync/listener.js` xếp event vào hàng đợi, chuẩn hóa/chia ID theo lô tối đa 1.000.
3. Với `created`/`updated`, listener gọi `sync/documents.js` đọc lại bản ghi liên quan từ MySQL rồi upsert vào index. Với `deleted`, listener xóa document theo ID.
4. Nếu Meilisearch lỗi, listener thử lại tối đa ba lần với thời gian chờ tăng dần; lỗi được ghi log và không làm request nghiệp vụ thất bại.
5. Sau event, listener xóa cache tìm kiếm liên quan để API không tiếp tục trả dữ liệu cũ.

Listener hiện ánh xạ event cho product, student, course, teacher và class. `users` có trong cấu hình và reindex, nhưng chưa có mapping event user trong listener hiện tại; sau khi user thay đổi cần phát event tương ứng hoặc chạy lại reindex để dữ liệu user trong index được cập nhật.

### 6.5 Khi chạy frontend

Frontend được Vite nạp như ứng dụng React bình thường. `routes.jsx` đăng ký `/search`; layout nạp `widget.jsx` cho nút/phím tắt Tìm nhanh. Khi người dùng gõ, `widget.jsx` gọi `api.js` → `/api/search`. Khi mở trang kết quả, `SearchPage.jsx` gọi API từng index được phép và dùng `page_<index>` trên URL để phân trang nhóm đó. Chọn kết quả sẽ chuyển đến page sản phẩm/lớp/môn/sinh viên/giảng viên/người dùng; page đích đọc `q` trên URL và áp dụng vào trường tìm kiếm.

`setup.js`, `reindex.js` và `bench.js` là ba script CLI riêng. Các file `index.js`, `routes.js`, `controller.js`, `service.js`, `fallback.js`, `sync/documents.js` và `sync/listener.js` được backend loader/API/event bus sử dụng; không chạy chúng trực tiếp bằng Node.


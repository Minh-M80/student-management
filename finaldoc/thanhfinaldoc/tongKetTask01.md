# Tổng kết Task 01 – Học vụ: Lớp, Môn học, Đăng ký và Điểm

## 1. Nội dung task

Task 01 triển khai các chức năng học vụ cho lớp học, môn học, đăng ký học phần và điểm. Phạm vi gồm backend API, model và association; giao diện quản lý lớp/môn học; giao diện nhập điểm của giảng viên và xem điểm của sinh viên.

Các quy tắc nghiệp vụ chính:

- API sử dụng RBAC theo quyền `class.*`, `course.*`, `grade.read`, `grade.update` và scope `own`/`all`; backend kiểm tra quyền và dữ liệu thuộc sở hữu.
- Danh sách lớp, môn và điểm phân trang từ server. Lớp/môn tìm theo mã hoặc tên.
- Giảng viên có scope `own` chỉ cập nhật môn mình phụ trách. Sinh viên với `grade.read` scope `own` chỉ nhận điểm của tài khoản mình, kể cả khi gửi `studentId` khác.
- Điểm tổng kết được database tính theo công thức 40% giữa kỳ và 60% cuối kỳ. Backend không ghi vào generated column `total_score`.
- Khi đủ điểm giữa kỳ và cuối kỳ, hệ thống tự gán điểm chữ và nhận xét:

| Điểm tổng kết | Điểm chữ | Nhận xét |
|---:|:---:|---|
| Dưới 4 | F | Trượt môn |
| Từ 4 đến dưới 7 | C | Đồ án trung bình |
| Từ 7 đến dưới 8.5 | B | Đồ án khá |
| Từ 8.5 đến 10 | A | Đồ án giỏi |

Nếu chưa có đủ hai điểm thành phần, chưa có điểm chữ/nhận xét phân loại. Điểm chữ được suy ra từ tổng kết; nhận xét được lưu trong cột `note` sẵn có. Không cần thêm cột hay đổi schema DB.

## 2. Cấu trúc file và tác dụng

### 2.1 Backend: lớp học

| File | Tác dụng |
|---|---|
| `backend/src/modules/classes/index.js` | Khai báo module và đường dẫn mount `/api/classes` để module loader nạp tự động. |
| `backend/src/modules/classes/models/Class.js` | Ánh xạ model `Class` vào bảng `classes`; khai báo liên kết giáo viên chủ nhiệm và danh sách sinh viên. |
| `backend/src/modules/classes/routes.js` | Khai báo GET danh sách/chi tiết, POST, PUT, DELETE; áp dụng authenticate, quyền và validate. |
| `backend/src/modules/classes/controller.js` | Nhận request đã xác thực/validate, gọi service và chuẩn hóa response. |
| `backend/src/modules/classes/service.js` | Xử lý tìm kiếm, phân trang, đếm sinh viên, scope giáo viên, CRUD trong transaction và phát sự kiện `entity.changed`. |
| `backend/src/modules/classes/validators.js` | Định nghĩa Zod schemas cho query, ID, tạo và cập nhật lớp. |
| `backend/src/modules/classes/check-model-associations.js` | Script độc lập kiểm tra loader, association và dữ liệu lớp mẫu `CNTT01`. |

### 2.2 Backend: môn học

| File | Tác dụng |
|---|---|
| `backend/src/modules/courses/index.js` | Khai báo module và mount `/api/courses`. |
| `backend/src/modules/courses/models/Course.js` | Ánh xạ model `Course` vào bảng `courses`, liên kết giảng viên phụ trách. |
| `backend/src/modules/courses/routes.js` | Khai báo các endpoint đọc và CRUD, kèm middleware quyền và validation. |
| `backend/src/modules/courses/controller.js` | Chuyển request đã validate sang service và trả response chuẩn. |
| `backend/src/modules/courses/service.js` | Tìm kiếm, phân trang, trả tên giảng viên, cưỡng chế scope `own` khi sửa môn, CRUD và phát event. |
| `backend/src/modules/courses/validators.js` | Validate tham số tìm kiếm, ID, mã/tên môn, tín chỉ, giảng viên và mô tả. |

### 2.3 Backend: đăng ký và điểm

| File | Tác dụng |
|---|---|
| `backend/src/modules/grades/index.js` | Đăng ký router grades/enrollments với module loader. |
| `backend/src/modules/grades/models/Enrollment.js` | Ánh xạ đăng ký học phần và liên kết tới sinh viên, môn học. |
| `backend/src/modules/grades/models/Grade.js` | Ánh xạ bảng `grades`; khai báo `totalScore` là generated/virtual, không ghi cột này. |
| `backend/src/modules/grades/routes.js` | Khai báo API danh sách/tổng kết điểm, cập nhật điểm, tạo và xóa đăng ký. |
| `backend/src/modules/grades/controller.js` | Chuyển request đã validate vào service và trả response phân trang/chuẩn. |
| `backend/src/modules/grades/service.js` | Lọc điểm theo scope, quản lý enrollment/grade trong transaction, tính summary, tự tạo nhận xét/điểm chữ và phát event. |
| `backend/src/modules/grades/validators.js` | Validate ID, bộ lọc, học kỳ, điểm 0–10 với tối đa hai chữ số thập phân và nội dung cập nhật. |

### 2.4 Frontend

| File | Tác dụng |
|---|---|
| `frontend/src/modules/classes/routes.jsx` | Đăng ký route `/classes`, yêu cầu `class.read`. |
| `frontend/src/modules/classes/menu.js` | Khai báo mục menu Lớp học, thứ tự 40. |
| `frontend/src/modules/classes/api.js` | Gọi API danh sách, chi tiết và CRUD lớp qua Axios client dùng chung. |
| `frontend/src/modules/classes/pages/ClassPage.jsx` | Bảng lớp phân trang/tìm kiếm debounce, modal thêm/sửa/xem chi tiết và danh sách sinh viên; ẩn nút theo quyền. |
| `frontend/src/modules/courses/routes.jsx` | Đăng ký route `/courses`, yêu cầu `course.read`. |
| `frontend/src/modules/courses/menu.js` | Khai báo mục menu Môn học, thứ tự 50. |
| `frontend/src/modules/courses/api.js` | Gọi API danh sách, chi tiết và CRUD môn học. |
| `frontend/src/modules/courses/pages/CoursePage.jsx` | Bảng môn, giảng viên, tín chỉ; tìm kiếm debounce; modal CRUD/chi tiết; nút thao tác theo quyền. |
| `frontend/src/modules/grades/routes.jsx` | Đăng ký route `/grades`, yêu cầu `grade.read`. |
| `frontend/src/modules/grades/menu.js` | Khai báo mục menu Điểm học tập, thứ tự 60. |
| `frontend/src/modules/grades/api.js` | Gọi API grades/summary/enrollments và chứa hàm phân loại điểm tổng kết thành điểm chữ/nhận xét. |
| `frontend/src/modules/grades/pages/GradePage.jsx` | Chọn trang theo `scopeOf('grade.read')`: scope `own` mở trang điểm cá nhân, scope khác mở màn nhập điểm. |
| `frontend/src/modules/grades/pages/GradeEntryPage.jsx` | Chọn môn/học kỳ, nhập điểm giữa kỳ/cuối kỳ, xem tổng kết dự kiến/điểm chữ/nhận xét và lưu nhiều dòng. |
| `frontend/src/modules/grades/pages/MyGradesPage.jsx` | Hiển thị điểm cá nhân, điểm chữ, nhận xét, bộ lọc học kỳ và summary điểm trung bình có trọng số. |

Frontend được `App.jsx` nạp route/menu bằng `import.meta.glob`; các file trên không cần import thủ công vào `App.jsx`.

## 3. Quy trình chạy

### 3.1 Chuẩn bị database

Nếu database chưa được tạo, chạy từ thư mục gốc:

```powershell
mysql -u root -p < database/student_management.sql
```

File SQL khởi tạo có thể drop/tạo lại bảng và dữ liệu mẫu. Nếu database đã có dữ liệu đúng thì bỏ qua, không chạy lại để tránh mất dữ liệu.

### 3.2 Chạy backend

Mở PowerShell thứ nhất:

```powershell
Set-Location 'C:\New folder (3)\student-management\backend'
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Điền thông tin MySQL local trong backend/.env
npm install
npm run dev
```

Khi server sẵn sàng, backend lắng nghe tại `http://localhost:5000`. Module loader nạp model/association và các module có `index.js`, sau đó mount router theo `basePath` dưới `/api`.

### 3.3 Chạy frontend

Mở PowerShell thứ hai:

```powershell
Set-Location 'C:\New folder (3)\student-management\frontend'
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm install
npm run dev
```

Mở `http://localhost:5173`, đăng nhập bằng tài khoản có quyền phù hợp. Trang React nạp route/menu tự động, `ProtectedRoute` kiểm tra quyền đọc, từng page gọi API bằng module `api.js`.

### 3.4 Luồng xử lý một request

```text
Frontend page
  -> module api.js
  -> Axios client (gắn Bearer token)
  -> backend routes.js
  -> authenticate + requirePermission + validate
  -> controller.js
  -> service.js
  -> Sequelize model/database
  -> controller trả response chuẩn
  -> frontend cập nhật bảng hoặc thông báo
```

Các file model, route, controller, service và validator không được chạy từng file bằng Node riêng. Server và loader điều phối chúng. Ngoại lệ là script kiểm tra association.

### 3.5 Chạy script kiểm tra association lớp

Khi MySQL và backend `.env` đã cấu hình, từ thư mục `backend` chạy:

```powershell
node src/modules/classes/check-model-associations.js
```

Script kết nối DB, gọi module loader, tìm lớp mẫu `CNTT01` kèm homeroom teacher và students, in JSON rồi đóng Sequelize connection.

### 3.6 Luồng từng nhóm chức năng

- **Lớp:** `ClassPage.jsx` debounce tìm kiếm 300 ms rồi gọi `classesApi.list`; xem chi tiết gọi GET theo ID; thêm/sửa/xóa gọi POST/PUT/DELETE. Backend đi qua `classes/routes.js` → controller → service. Service kiểm tra scope, transaction, số sinh viên và phát event sau khi ghi thành công.
- **Môn học:** `CoursePage.jsx` hoạt động tương tự lớp. Service include thông tin giảng viên; với scope own, tra giảng viên qua `teachers.user_id` và chỉ cho cập nhật môn do người đó phụ trách.
- **Nhập điểm:** `GradePage.jsx` chọn `GradeEntryPage` khi quyền cho phép scope all. Trang tải môn và danh sách điểm theo course/semester. Điểm được sửa trong draft, tổng dự kiến dùng công thức 40/60; nút lưu gọi nhiều PUT `/api/grades/:enrollmentId`. Backend validate và cập nhật trong transaction, tự lưu `note`, phát event, rồi trả dữ liệu mới.
- **Điểm của tôi:** khi `grade.read` scope own, `GradePage.jsx` chọn `MyGradesPage`. Trang gọi GET `/api/grades` và `/api/grades/summary` theo token; backend tự lọc `student.user_id` theo người đăng nhập.

## 4. Endpoint và cách kiểm tra

| Chức năng | Endpoint |
|---|---|
| Danh sách lớp / chi tiết | `GET /api/classes?page=1&pageSize=10&q=CNTT`, `GET /api/classes/:id` |
| CRUD lớp | `POST /api/classes`, `PUT /api/classes/:id`, `DELETE /api/classes/:id` |
| Danh sách môn / chi tiết | `GET /api/courses?page=1&pageSize=10&q=WEB101`, `GET /api/courses/:id` |
| CRUD môn | `POST /api/courses`, `PUT /api/courses/:id`, `DELETE /api/courses/:id` |
| Đăng ký học phần | `POST /api/enrollments`, `DELETE /api/enrollments/:id` |
| Điểm và summary | `GET /api/grades`, `GET /api/grades/summary`, `PUT /api/grades/:enrollmentId` |

Ví dụ kiểm tra với PowerShell và tài khoản mẫu:

```powershell
$login = Invoke-RestMethod -Method Post `
  -Uri 'http://localhost:5000/api/auth/login' `
  -ContentType 'application/json' `
  -Body '{"username":"gv_an","password":"123456"}'
$headers = @{ Authorization = "Bearer $($login.data.accessToken)" }

Invoke-RestMethod -Uri 'http://localhost:5000/api/classes?page=1&pageSize=10&q=CNTT' -Headers $headers
Invoke-RestMethod -Uri 'http://localhost:5000/api/courses?page=1&pageSize=10&q=WEB101' -Headers $headers
Invoke-RestMethod -Uri 'http://localhost:5000/api/grades?page=1&pageSize=10&courseId=1&semester=2025-HK1' -Headers $headers
```

Kiểm tra lưu điểm và nhận xét tự động (PUT này thay đổi điểm của enrollment 1 trong DB phát triển):

```powershell
$body = @{ midtermScore = 8.5; finalScore = 9.0 } | ConvertTo-Json -Compress
Invoke-RestMethod -Method Put `
  -Uri 'http://localhost:5000/api/grades/1' `
  -Headers $headers `
  -ContentType 'application/json' `
  -Body $body
```

Kết quả tương ứng: tổng kết 8.80, điểm chữ A, nhận xét “Đồ án giỏi”. Có thể kiểm tra trực quan ở `/grades` bằng giảng viên và sau đó đăng nhập sinh viên để xem `/grades` của chính sinh viên.

## 5. Thuật toán chính và vị trí

| Thuật toán / quy tắc | File thực hiện | Mô tả |
|---|---|---|
| Tìm kiếm + phân trang lớp | `backend/src/modules/classes/service.js` | Dùng `Op.like` trên `classCode`/`className`, parse page/pageSize và COUNT sinh viên qua association. |
| Scope lớp của giảng viên | `backend/src/modules/classes/service.js` | Với scope own, tra `Teacher` theo user ID, lọc lớp theo `homeroomTeacherId`; thao tác bản ghi ngoài scope trả FORBIDDEN. |
| Tìm kiếm + phân trang môn | `backend/src/modules/courses/service.js` | `Op.like` theo mã/tên, `findAndCountAll`, include Teacher/User; scope own lọc theo `teacherId` của tài khoản. |
| Ngăn sửa môn người khác | `backend/src/modules/courses/service.js` | Trước update/delete, so sánh owner teacher ID với teacher ID truy ra từ `req.user.id`. |
| Scope điểm sinh viên | `backend/src/modules/grades/service.js` | `buildGradeFilters` buộc student user ID theo actor với scope own và bỏ qua `query.studentId` do client gửi. |
| Chống đăng ký trùng | `backend/src/modules/grades/service.js` | Trong transaction, khóa Enrollment và tìm cùng `{studentId, courseId, semester}`; nếu đã có thì trả `CONFLICT`. |
| Validate điểm | `backend/src/modules/grades/validators.js` | Điểm nằm trong 0–10, tối đa hai chữ số thập phân; cho phép null để biểu thị chưa có điểm. |
| Điểm tổng kết 40/60 | Database `grades.total_score`; preview tại `frontend/src/modules/grades/pages/GradeEntryPage.jsx` | Database generated column là nguồn dữ liệu chính; frontend tính bản xem trước. Cả hai dùng điểm giữa kỳ × 0.4 + cuối kỳ × 0.6 và làm tròn hai chữ số. |
| Điểm chữ và nhận xét | `backend/src/modules/grades/service.js`, `frontend/src/modules/grades/api.js` | Phân loại tổng kết: `<4` F, `<7` C, `<8.5` B, còn lại A. Khi update điểm, backend ghi nhận xét tương ứng vào `note`; frontend hiển thị trước kết quả. |
| Summary có trọng số tín chỉ | `backend/src/modules/grades/service.js` | Bỏ qua môn chưa đủ điểm; cộng `totalScore × credits`, chia tổng tín chỉ để ra `averageScore`. |
| Debounce tìm lớp/môn | `frontend/src/modules/classes/pages/ClassPage.jsx`, `frontend/src/modules/courses/pages/CoursePage.jsx` | Chờ 300 ms sau thao tác gõ mới gọi API để giảm request lặp. |
| Lưu nhiều dòng điểm | `frontend/src/modules/grades/pages/GradeEntryPage.jsx` | Gọi nhiều PUT song song với `Promise.allSettled`; dòng lỗi giữ lại để thử lưu lại. |

## 6. Ghi chú phạm vi

Task 01 dùng dữ liệu và association tới `Student`, `Teacher`, `User` do loader cung cấp, không sửa module của Minh. Phần điểm chữ/nhận xét dùng cột `note` và generated `total_score` hiện có, không thêm migration hoặc cột mới. Các file search/package đang làm cho task khác không thuộc tài liệu/phạm vi Task 01 này.

## 7. Cách dữ liệu được nạp và thứ tự file khi chạy

### 7.1 Nạp schema và dữ liệu mẫu vào MySQL

Việc nạp schema/seed là bước riêng, không chạy tự động mỗi lần khởi động server. Khi chạy `mysql -u root -p < database/student_management.sql`, SQL tạo bảng theo quan hệ khóa ngoại rồi thêm dữ liệu mẫu. Trình tự dữ liệu liên quan Task 01 là:

```text
roles / permissions / role_permissions
  -> users
  -> teachers
  -> classes
  -> students
  -> courses
  -> enrollments
  -> grades
```

Thứ tự này bảo đảm các khóa ngoại đã có bản ghi cha trước khi tạo dữ liệu liên quan: lớp tham chiếu giáo viên chủ nhiệm, sinh viên tham chiếu lớp và user, môn tham chiếu giáo viên, enrollment tham chiếu sinh viên/môn, grade tham chiếu enrollment. `total_score` do MySQL tự sinh từ điểm giữa kỳ/cuối kỳ; seed không chèn giá trị vào cột này. Nếu schema và dữ liệu đã được nạp thì không chạy lại file SQL vì file khởi tạo có thể xóa/tạo lại bảng.

### 7.2 Thứ tự khởi động backend

Khi chạy `npm run dev` trong `backend`, npm gọi nodemon rồi Node chạy `src/server.js`. Trình tự:

1. `backend/src/server.js` đọc config và import `connect` cùng `app`.
2. `server.js` gọi `connect()` để kiểm tra kết nối Sequelize/MySQL.
3. `server.js` gọi `app.initialize()`.
4. `backend/src/app.js` đã khai báo middleware Express; trong `initializeApp()` gọi `loadModules(app)`.
5. `backend/src/core/loader.js` quét các thư mục module theo tên đã sắp xếp. Trước hết loader tìm tất cả `models/*.js` trong các module; file model trong mỗi module cũng được sắp xếp theo tên. Với Task 01, các factory model được nạp là:

   ```text
   classes/models/Class.js
   courses/models/Course.js
   grades/models/Enrollment.js
   grades/models/Grade.js
   ```

   Loader cũng nạp model `Student`, `Teacher`, `User` từ module sở hữu của Minh. Ở giai đoạn này factory chỉ khai báo model và ánh xạ field/bảng.

6. Sau khi mọi model đã được đăng ký vào Sequelize, loader mới gọi `Model.associate(models)` cho từng model. Nhờ vậy `Class` có thể liên kết `Teacher`/`Student`, `Course` liên kết `Teacher`, `Enrollment` liên kết `Student`/`Course`, và `Grade` liên kết `Enrollment` mà không import trực tiếp file model của module khác.
7. Loader tiếp tục đọc các `modules/*/index.js` theo thứ tự tên thư mục. Với Task 01, lần lượt nạp `classes/index.js`, `courses/index.js`, `grades/index.js`. Mỗi file cung cấp `basePath` và router:

   - `classes/index.js` mount router tại `/api/classes`.
   - `courses/index.js` mount router tại `/api/courses`.
   - `grades/index.js` mount router tại `/api/`, vì router con chứa cả `/grades` và `/enrollments`.

8. Khi module loader hoàn tất, `app.js` gắn middleware NOT_FOUND và error handler. Cuối cùng `server.js` gọi `app.listen()` tại port cấu hình (mặc định 5000).

Trong lúc nạp `classes/index.js` hoặc `courses/index.js`, router import controller và validators; controller import service. Các file này chỉ khai báo route/hàm, chưa truy vấn dữ liệu cho đến khi có HTTP request.

### 7.3 Thứ tự xử lý request backend

Ví dụ request `GET /api/classes?page=1&pageSize=10&q=CNTT`:

```text
classes/routes.js
  -> authenticate (đọc access token)
  -> requirePermission('class.read') (đặt req.permission.scope)
  -> validate query bằng classes/validators.js
  -> classes/controller.js
  -> classes/service.js
  -> Sequelize Class + association Student/Teacher/User
  -> response chuẩn JSON
```

Request môn học đi qua các file tương ứng trong `courses/`. Request điểm đi qua `grades/routes.js`, `grades/validators.js`, `grades/controller.js`, rồi `grades/service.js`. Riêng PUT điểm, service mở transaction, đọc enrollment/student/grade, kiểm tra scope, ghi điểm thành phần và `note` tự sinh; MySQL tự tính `total_score`. Sau commit, service phát event `entity.changed` và trả dữ liệu điểm đã serialize.

### 7.4 Thứ tự khởi động và nạp frontend

Khi chạy `npm run dev` trong `frontend`, Vite phục vụ ứng dụng React. Trình duyệt nạp các file theo luồng:

1. `frontend/src/main.jsx` tạo React root, gắn `ConfigProvider`, `QueryClientProvider`, `AuthProvider`, `BrowserRouter`, rồi render `App`.
2. `frontend/src/App.jsx` dùng `import.meta.glob(..., { eager: true })` để nạp `routes.jsx`, `menu.js` và `widget.jsx` của các module. Ba module Task 01 được phát hiện tự động.
3. Mỗi `routes.jsx` import page tương ứng: `ClassPage`, `CoursePage`, `GradePage`. Các `menu.js` được gộp vào danh sách menu; `MainLayout` lọc mục theo quyền và sắp xếp theo `order` 40/50/60.
4. `ProtectedRoute` kiểm tra người dùng và quyền route. Khi URL khớp, page được render; file `api.js` của module gọi Axios client chung.
5. Axios client gắn access token vào request. Response API trở lại page để cập nhật state, bảng, tổng điểm và thông báo.
6. Với `/grades`, `GradePage.jsx` đọc `scopeOf('grade.read')`: scope `own` nạp `MyGradesPage.jsx`; scope khác nạp `GradeEntryPage.jsx`. Khi giảng viên lưu, page gọi nhiều PUT; sau khi lưu xong danh sách được tải lại. Khi sinh viên xem, page gọi list và summary theo token hiện tại.

### 7.5 Script association không nằm trong startup thường

`classes/check-model-associations.js` chỉ chạy khi gọi thủ công bằng Node. Script tự gọi `connect()`, tự gọi `loadModules(express())`, truy vấn lớp `CNTT01`, in giáo viên và sinh viên liên quan, rồi đóng Sequelize. `server.js` không tự chạy script này khi backend khởi động.

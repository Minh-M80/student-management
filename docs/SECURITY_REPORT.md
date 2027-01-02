# Báo cáo bảo mật

**Ngày ghi nhận:** 02/01/2027  
**Phạm vi:** backend, frontend và migration bảo mật; kiểm thử trên máy local với database `student_management_test`.

## 1. Tóm tắt

Các bước bảo mật đã bổ sung kiểm tra đầu vào, giới hạn đăng nhập sai, cố định thuật toán JWT, kiểm tra quyền theo permission, bảo vệ import/export và chatbot, thêm HTTP security headers, cùng 2FA TOTP và mã hóa AES-256-GCM cho số điện thoại và secret 2FA.

Tài khoản mẫu mặc định vẫn tắt 2FA. Thay đổi schema nằm trong migration riêng; không sửa `database/student_management.sql`.

## 2. Rủi ro và cách kiểm chứng

### 2.1. Đăng nhập, mật khẩu và token — bài tập 2

- **Rủi ro trước khi vá:** dò mật khẩu, phân biệt username có tồn tại qua thông báo lỗi, mật khẩu mới quá yếu hoặc token được xác minh mà không khóa thuật toán rõ ràng.
- **Kiểm tra an toàn trên local:** gửi sai thông tin đăng nhập; AU02/AU03 yêu cầu hai trường hợp trả cùng `401`. AU06 gửi 5 lần sai rồi lần thứ 6; lần thứ 6 phải nhận `429`. AU07 thử token thiếu, giả, hết hạn, `alg: none` và HS384; đều phải bị từ chối. Không chạy dò mật khẩu trên tài khoản/dịch vụ thật.
- **Cách vá:** bcrypt cho mật khẩu; mật khẩu mới tối thiểu 8 ký tự gồm chữ và số; rate limit đăng nhập sai; xác minh JWT với `algorithms: ['HS256']`; không tiết lộ password hash trong response.
- **Test:** [auth.security.test.js](../backend/tests/auth/auth.security.test.js), [rateLimit.security.test.js](../backend/tests/auth/rateLimit.security.test.js), [auth.test.js](../backend/src/modules/auth/__tests__/auth.test.js), [auth middleware tests](../backend/src/core/middlewares/auth.test.js).

### 2.2. SQL injection, XSS, validate và mass assignment — bài tập 1

- **Rủi ro trước khi vá:** dữ liệu nhập có thể làm thay đổi câu SQL, chèn markup hoặc ghi field ngoài quyền được phép.
- **Kiểm tra an toàn trên local/test DB:** thử chuỗi tìm kiếm `'; DROP TABLE users;--`; gửi `<script>alert(1)</script>`; gửi thêm `roleId` khi cập nhật hồ sơ; thử `sortBy` ngoài danh sách cho phép. Kiểm tra bảng vẫn tồn tại và request bị từ chối/làm sạch đúng hợp đồng.
- **Cách vá:** validate bằng Zod; truy vấn dùng Sequelize/replacements; cột sắp xếp lấy từ whitelist; schema chỉ nhận field hợp lệ; không render dữ liệu chưa làm sạch bằng `dangerouslySetInnerHTML`.
- **Test:** IN01–IN03 trong [input.security.test.js](../backend/tests/input/input.security.test.js); whitelist còn được kiểm tra ở validator/service liên quan.

### 2.3. Phân quyền và quyền sở hữu — bài tập RBAC

- **Rủi ro trước khi vá:** người dùng có thể gọi API trực tiếp để vượt qua nút/menu bị ẩn trên frontend hoặc xem/sửa dữ liệu ngoài phạm vi.
- **Kiểm tra an toàn trên local/test DB:** `sv_minh` sửa hồ sơ của mình phải thành công, sửa hồ sơ `sv_dung` phải nhận `403`; user không có quyền không được tạo/sửa tin tức; thử cấp permission vượt quá quyền actor.
- **Cách vá:** middleware `authenticate` và `requirePermission(...)` bảo vệ API; kiểm tra scope `own` và cấp bậc role ở backend. Ẩn nút trên frontend không được xem là lớp bảo vệ.
- **Test:** RB01–RB05 trong [rbac.security.test.js](../backend/tests/rbac/rbac.security.test.js), cùng [product.test.js](../backend/src/modules/product/__tests__/product.test.js) và [auth middleware tests](../backend/src/core/middlewares/auth.test.js).

### 2.4. Upload, XML, CSV/XLSX Import/Export — bài tập File

- **Rủi ro trước khi vá:** file giả loại, file quá lớn, XML external entity (XXE), hoặc ô spreadsheet bị diễn giải thành công thức độc.
- **Kiểm tra an toàn trên local/test DB:** gửi ảnh sai magic bytes, file vượt giới hạn và XML chứa `DOCTYPE`/`ENTITY`; export giá trị bắt đầu bằng `=`, `+`, `-`, `@` rồi kiểm tra CSV lẫn XLSX không tạo ô công thức thực thi.
- **Cách vá:** giới hạn dung lượng/loại file và kiểm tra magic bytes; từ chối DTD/entity XML; trung hòa tiền tố công thức cho CSV và XLSX.
- **Test:** IN04–IN05 trong [input.security.test.js](../backend/tests/input/input.security.test.js); kiểm tra tin tức trong [news-import-export.test.js](../backend/src/modules/product/__tests__/news-import-export.test.js).

### 2.5. Lọc dữ liệu chatbot — bài tập AI/RAG

- **Rủi ro trước khi vá:** dữ liệu học vụ của người khác có thể bị đưa vào prompt/câu trả lời nếu chỉ dựa vào lời nhắc của người dùng.
- **Kiểm tra an toàn trên local/test DB:** `guest01` hỏi điểm của sinh viên khác; dữ liệu đó không được có trong ngữ cảnh retrieval hoặc câu trả lời.
- **Cách vá:** lọc theo permission/scope trước khi tạo ngữ cảnh gửi chatbot; prompt injection không được xem là nguồn cấp quyền.
- **Test:** IN06 trong [input.security.test.js](../backend/tests/input/input.security.test.js) và [retriever.test.js](../backend/src/modules/chatbot/__tests__/retriever.test.js).

### 2.6. HTTP headers và CORS — bài tập 4

- **Rủi ro trước khi vá:** response thiếu một số lớp bảo vệ trình duyệt hoặc cho phép origin ngoài frontend gọi API.
- **Kiểm tra an toàn trên local:** xem API response có CSP và `X-Content-Type-Options: nosniff`, không có `X-Powered-By`; thử origin không được cấu hình.
- **Cách vá:** cấu hình Helmet, tắt `X-Powered-By`, giới hạn body JSON và chỉ cho phép frontend origin qua CORS.
- **Test:** HD01–HD02 trong [headers.security.test.js](../backend/tests/headers/headers.security.test.js).

### 2.7. TOTP 2FA, AES-256-GCM và dữ liệu nhạy cảm — bài tập 6

- **Rủi ro trước khi vá:** chưa có bước OTP theo người dùng; số điện thoại và secret xác thực cần được bảo vệ khi lưu DB.
- **Kiểm tra an toàn trên local/test DB:** thiết lập 2FA bằng mật khẩu hiện tại; mã sai phải bị từ chối, mã đúng mới bật được; đăng nhập thiếu mã khi 2FA bật phải nhận `401`; sau khi tắt, đăng nhập không cần OTP. Kiểm tra raw DB chỉ chứa envelope `enc:v1:...`, không chứa số điện thoại/secret nguyên văn.
- **Cách vá:** TOTP 6 chữ số theo chu kỳ 30 giây; secret 2FA và `users.phone` mã hóa AES-256-GCM với IV ngẫu nhiên, authentication tag và associated data; cột điện thoại được nới bằng migration. API: `POST /api/auth/2fa/setup`, `/enable`, `/disable`. Secret không được trả trong `/auth/me`.
- **Test:** CR01–CR04 trong [crypto.security.test.js](../backend/tests/crypto/crypto.security.test.js), luồng API/DB trong [twoFactor.security.test.js](../backend/tests/auth/twoFactor.security.test.js).
- **Lưu ý vận hành:** giữ `DATA_ENCRYPTION_KEY` bí mật và ổn định trong `backend/.env`; mất key sẽ khiến dữ liệu không giải mã được. Chạy migration trước, sau đó chạy [encrypt-legacy-phones.js](../backend/scripts/encrypt-legacy-phones.js) ở chế độ dry-run rồi mới thêm `--apply` để mã hóa phone cũ và che phone trong audit log cũ.

### 2.8. Hạ tầng triển khai — chưa kiểm chứng production

HTTPS/TLS và CA, reverse proxy, WAF, IDS/IPS, firewall và việc chỉ bind cổng DB/Redis/Meilisearch vào loopback là cấu hình triển khai; Jest local không chứng minh được các mục này. Cần kiểm tra riêng trước khi public hệ thống. Báo cáo chỉ xác nhận kết quả local, không khẳng định production đã có các lớp đó.

## 3. Trước và sau khi vá

| Trước | Sau |
|---|---|
| Chưa có rate limit sai đăng nhập theo ngưỡng 5 lần; thông báo đăng nhập cần tránh tiết lộ username. | Lần sai thứ 6 nhận `429`; username không tồn tại và sai mật khẩu dùng cùng thông báo `401`. |
| JWT cần ràng buộc thuật toán xác minh. | Middleware chỉ chấp nhận HS256; test token sai/giả/hết hạn. |
| Cần kiểm tra input, quyền API, import/export và ranh giới dữ liệu RAG trước payload độc hại. | Zod, RBAC, kiểm tra file/XXE/formula injection và lọc dữ liệu RAG được kiểm thử bằng AU/RB/IN. |
| Chưa có TOTP per-user; phone/secret cần được bảo vệ khi lưu DB. | 2FA opt-in, AES-256-GCM, migration riêng; tài khoản mẫu mặc định tắt 2FA. |

**Tính trung thực của số liệu:** worktree không lưu kết quả test thất bại trước khi vá, nên báo cáo không bịa số liệu baseline. Bảng trên mô tả rủi ro và trạng thái kiểm soát; mục sau ghi đúng kết quả chạy gần nhất.

## 4. Kết quả kiểm thử gần nhất

Đã chạy với `NODE_ENV=test`, `DB_NAME=student_management_test`; database test được dựng lại bằng script có chốt tên `_test`. Không chạy bài test phá hoại trên database sử dụng thật.

| Lệnh | Kết quả |
|---|---|
| `npm test -- --runInBand` trong `backend` | **24 suites passed; 96 tests passed; 1 todo** (CR05 RSA tùy chọn). |
| `npm run lint` trong `backend` | Còn 3 lỗi tại `chatbot/rag/input.js`, `classes/service.js`, `search/sync/reindex.js`; nằm ngoài file thay đổi đợt này. ESLint riêng các file thay đổi pass. |
| `npm run lint` trong `frontend` | Còn 1 lỗi tại `modules/chatbot/sse.js`, ngoài file thay đổi. ESLint riêng Login/Profile pass. |
| `npm run build` trong `frontend` | Pass; Vite cảnh báo bundle lớn hơn 500 kB nhưng build không thất bại. |

Test có thể log cảnh báo Redis/Meilisearch không sẵn sàng trong local; các suite vẫn pass và không cần gọi dịch vụ AI/Meilisearch thật.

## 5. Cách chạy lại trên Windows PowerShell

```powershell
cd backend
Copy-Item .env.test.example .env.test
# Nếu cần, sửa DB_HOST/DB_PORT/DB_USER/DB_PASSWORD; giữ DB_NAME kết thúc bằng _test.
npm run test:db:init
npm test -- --runInBand
npm run lint

cd ../frontend
npm run lint
npm run build
```

`test:db:init` dựng lại schema trong DB có tên kết thúc `_test`; không đổi `DB_NAME` thành database phát triển/thật. `.env.test` không commit. Khi chạy backend bình thường, tạo key riêng cho `DATA_ENCRYPTION_KEY`; không dùng test key trong production và không đưa key vào Git.

## 6. Hạng mục chưa làm hoặc còn giới hạn

- CR05 RSA/chữ ký số là tùy chọn; hiện để `test.todo`, chưa triển khai RSA.
- Không chuyển JWT sang cookie HttpOnly/CSRF vì việc đó thay đổi hợp đồng API/session và chưa được chọn.
- Giao diện đưa secret/`otpauth` URI để nhập thủ công; chưa tạo QR code hoặc recovery codes.
- Chưa có quy trình xoay khóa mã hóa tự động. Phải bảo vệ và backup `DATA_ENCRYPTION_KEY` an toàn.
- TLS/WAF/IDS/IPS/firewall và cấu hình cổng triển khai cần được xác nhận riêng ở production.

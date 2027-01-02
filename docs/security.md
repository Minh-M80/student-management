# 🔐 NHIỆM VỤ CHO AI: BẢO MẬT + KIỂM THỬ (JEST)

> **Cách dùng:** chép file này vào `docs/`, đính kèm cùng `README.md` và `docs/CONTRACTS.md`, rồi gửi AI câu lệnh:
>
> *"Đọc README.md, docs/CONTRACTS.md và docs/security.md. Tôi là: ______ (Minh / Dũng / Thành). Chỉ làm Bước 0, báo cáo rồi chờ tôi xác nhận."*

---

## 1. Vai trò và mục tiêu

Bạn là lập trình viên Node.js/React có kinh nghiệm bảo mật web. Đây là đồ án môn **Phát triển phần mềm web an toàn**. Hãy:

1. Đọc và hiểu code hiện có.
2. Vá lỗ hổng và bổ sung lớp bảo mật (mục 4).
3. Viết test Jest + Supertest theo dạng **đầu vào → đầu ra mong muốn**, chạy được bằng `npm run test...`.
4. Giải thích ngắn gọn bằng tiếng Việt để sinh viên hiểu và trình bày được.

## 2. Quy tắc bắt buộc

- Tuân thủ `README.md` và `docs/CONTRACTS.md`. Nếu file này mâu thuẫn với CONTRACTS (mã lỗi, format response, tên route), **theo CONTRACTS** và báo cho tôi.
- **Không bịa** route, cột DB, hàm. Phải mở file kiểm tra trước.
- Chức năng chưa được viết: ghi `test.todo(...)`, không tự viết cả module, không viết test giả cho pass.
- Test fail vì code có lỗi thì **sửa code, không sửa kỳ vọng**. Không dùng `test.skip`, không `expect(true).toBe(true)`.
- Mỗi thư mục có chủ sở hữu. Trước khi sửa, liệt kê file sẽ sửa + chủ sở hữu. File của người khác (kể cả `core/`, `app.js`, `package.json` của Minh) phải được tôi đồng ý.
- Không sửa `database/student_management.sql`. Đổi DB thì tạo file trong `database/migrations/`.
- Không commit `.env`, không viết secret vào code. Biến mới thêm vào `.env.example` (chỉ giá trị mẫu).
- Làm trên nhánh `feature/<ten>-security-jest`. Commit nhỏ.
- Không làm hỏng chức năng cũ và 8 tài khoản mẫu.

## 3. Các bước thực hiện (làm xong mỗi bước thì dừng, báo cáo)

### Bước 0: Đọc dự án (CHƯA sửa code)
- Đọc `backend/src` (app, server, core, modules), `frontend/src/core`, `package.json`, `.env.example`, file SQL.
- Kiểm tra project dùng CommonJS hay ESM, JWT đang lưu ở đâu (header/localStorage hay cookie).
- Trả về bảng: `Hạng mục | Đã có / Thiếu / Chưa làm chức năng | File | Mức rủi ro`.
- Đề xuất kế hoạch và danh sách file sẽ sửa.

### Bước 1: Dựng môi trường test
- Trong `backend/`: dự án đã có `jest` và `supertest` (CommonJS), cài thêm `cross-env` (devDependencies).
- `app.js` phải export `app` mà **không** gọi `listen` (việc đó để `server.js` làm — hiện dự án đã tách sẵn).
- Dùng database riêng `student_management_test` qua `.env.test` (không commit; kèm `.env.test.example`), và cấu hình `core/config/index.js` nạp `.env.test` khi `NODE_ENV=test`.
- **Chốt an toàn:** test phải dừng ngay nếu `DB_NAME` không kết thúc bằng `_test`.
- File SQL có lệnh xóa bảng và có thể chứa `USE student_management`. Kiểm tra trước khi nạp vào DB test.
- Test chạy trên Windows PowerShell; chạy tuần tự (`--runInBand`), đóng kết nối DB sau test.
- Không gọi API AI hay Meilisearch thật: dùng mock.

Scripts cần có trong `backend/package.json`:

```json
"scripts": {
  "test": "cross-env NODE_ENV=test jest --runInBand --verbose",
  "test:auth": "npm test -- tests/auth",
  "test:rbac": "npm test -- tests/rbac",
  "test:input": "npm test -- tests/input",
  "test:headers": "npm test -- tests/headers",
  "test:crypto": "npm test -- tests/crypto",
  "test:coverage": "npm test -- --coverage"
}
```
Nếu project dùng ESM, cấu hình thêm cho Jest (`--experimental-vm-modules`) và giải thích.

### Bước 2: Viết test trước
Viết test theo mục 5, chạy, và cho tôi xem **kết quả fail trước khi vá** (để làm báo cáo).

### Bước 3: Vá code
Vá theo mục 4, từng nhóm một, chạy lại test sau mỗi nhóm.

### Bước 4: 2FA, AES-256 và các cơ chế nâng cao (làm sau khi Bước 3 đã pass)
- Bổ sung 2FA (TOTP) và mã hóa AES-256 (GCM hoặc CBC + HMAC), kèm migration DB.
- Tùy chọn nâng cao (nếu nhóm chọn làm): Cookie `HttpOnly` + CSRF (cần xác nhận đổi CONTRACTS), RSA-2048 / Chữ ký số / Mã hóa lai, trang Privacy Policy.

### Bước 5: Viết `docs/SECURITY_REPORT.md`
Mỗi lỗi gồm: mô tả, cách khai thác (chỉ trên máy local), cách vá, file test chứng minh, bài tập tương ứng. Kèm kết quả trước/sau và hướng dẫn chạy test.

## 4. Yêu cầu bảo mật

### 4.1. Lớp ứng dụng (Code Backend / Frontend / DB)

| Chương | Hạng mục | Cần làm |
|---|---|---|
| 1 | SQL Injection / Prepared Statements | Dùng Sequelize/`replacements`, không nối chuỗi SQL. Cột sắp xếp phải theo whitelist |
| 1 | XSS & Bảo mật trình duyệt | Validate bằng `zod`; không dùng `dangerouslySetInnerHTML` với dữ liệu chưa làm sạch (chú ý highlight tìm kiếm, câu trả lời chatbot) |
| 1 | Mass assignment & Data Minimization | Chỉ nhận field cho phép (không cho client tự gửi `roleId`, `level`...); serialize response tối giản, không trả `passwordHash` hoặc trường nhạy cảm không cần thiết |
| 2 | Tấn công mật khẩu & Rate limit | `bcrypt`; mật khẩu mới tối thiểu 8 ký tự gồm **cả chữ và số**; rate limit đăng nhập sai **5 lần** thì trả `429` (hỗ trợ reset bộ đếm trong test) |
| 2 | Lộ thông tin tài khoản | Sai username hay sai mật khẩu đều trả cùng một thông báo `401` |
| 4 | Header trình duyệt & SOP/CORS | `helmet` (CSP, `nosniff`, chống nhúng iframe); `cors` chỉ cho origin của frontend (SOP + CORS) |
| 4 | Token / Cookie & Session / CSRF | JWT có hạn, cố định thuật toán (`algorithms: ['HS256']` hoặc `RS256`). Nếu chuyển sang cookie `HttpOnly`, `Secure` (production), `SameSite` và chống CSRF: **hỏi tôi trước** (vì ảnh hưởng `docs/CONTRACTS.md`) |
| 5 | Cấu hình máy chủ | Tắt `X-Powered-By`, không trả stack trace, giới hạn kích thước body (`express.json({ limit })`, thay cho bài Apache/IIS) |
| RBAC | Phân quyền & Phòng thủ chiều sâu | Mọi route cần bảo vệ có `requirePermission`; kiểm tra scope `own` và `level`; không kiểm tra tên role; kết hợp nhiều lớp bảo vệ (headers -> rate limit -> auth -> RBAC -> zod -> ORM -> audit log) |
| File | Import / Export / Upload | Giới hạn dung lượng và loại file (kể cả magic bytes ảnh); chặn `<!DOCTYPE`/`<!ENTITY` trong XML; chống công thức độc khi export **cả CSV và XLSX** (ô bắt đầu bằng `= + - @`) |
| AI | Chatbot RAG | Lọc dữ liệu theo quyền **trước** khi đưa vào prompt; không tin chỉ dẫn nằm trong tài liệu |
| Privacy | Chính sách bảo mật (Privacy Policy) | Bổ sung trang/modal Chính sách bảo mật trên frontend (vd `/privacy-policy`, gắn link ở trang Login/Footer) nêu rõ dữ liệu thu thập, mục đích và cách bảo vệ |
| 6 | 2FA (MFA) | TOTP (ví dụ `otplib` + QR, đọc đúng tài liệu phiên bản đã cài), bật/tắt theo người dùng, secret được mã hóa; mặc định tắt để không hỏng 8 tài khoản mẫu |
| 6 | AES-256 (GCM / CBC) | Ưu tiên **AES-256-GCM** (IV ngẫu nhiên, authTag chống sửa bản mã, khóa lấy từ `.env`); nếu minh họa **AES-256-CBC** (IV 128-bit + PKCS7 padding) phải kèm HMAC xác thực toàn vẹn. Mã hóa secret 2FA và trường nhạy cảm (vd `users.phone` — cần migration nới độ dài cột từ `VARCHAR(20)`) |
| 6 | RSA-2048, Chữ ký số & Mã hóa lai *(tùy chọn nâng cao)* | Dùng `node:crypto` cho chữ ký số RSA-2048 (vd ký JWT `RS256`, hoặc ký số file export/bảng điểm để kiểm tra toàn vẹn) và/hoặc mã hóa lai (RSA-2048 bọc khóa AES-256 cho gói dữ liệu nhạy cảm/backup) |

### 4.2. Lớp hạ tầng & Triển khai (Docker / Proxy / Firewall — ngoài code Express/React)

Các cơ chế này cấu hình ở môi trường chạy/triển khai và ghi nhận vào `docs/SECURITY_REPORT.md` (không viết thành logic nghiệp vụ giả trong app):

- **HTTPS (SSL/TLS) & Chứng chỉ số (CA):** Đặt Reverse Proxy (Nginx / Caddy / Cloudflare) trước backend và frontend; dùng chứng chỉ từ CA (Let's Encrypt khi deploy, `mkcert` nếu demo HTTPS local).
- **WAF (tầng 7):** Cloudflare WAF hoặc ModSecurity trên Nginx/Apache. Trong ứng dụng có thể ghi nhận thêm sự kiện nghi vấn vào `audit_logs`.
- **IDS / IPS:** Fail2ban / Suricata / Snort ở tầng hệ thống; kết hợp log cảnh báo bất thường (sai mật khẩu liên tiếp, lỗi 401/403, nghi vấn prompt injection) trong `audit_logs`.
- **Bảo mật mạng TCP/IP & Network Firewall:** Cấu hình UFW / iptables / Security Group chỉ mở cổng `80/443`; trong `docker-compose.yml` chỉ bind `127.0.0.1` cho MySQL (`3306`/`3307`), Redis (`6379`), Meilisearch (`7700`), không mở trực tiếp ra Internet.

## 5. Bộ test tối thiểu (`backend/tests/`)

Route và mã trả về dưới đây là **mong muốn**; đối chiếu CONTRACTS trước khi viết.

| Mã | File | Đầu vào | Đầu ra mong muốn |
|---|---|---|---|
| AU01 | auth | `admin` / `123456` | 200, có token, không có mật khẩu/hash |
| AU02 | auth | `admin` / sai mật khẩu | 401 |
| AU03 | auth | user không tồn tại | 401, thông báo giống AU02 |
| AU04 | auth | username `' OR '1'='1` | 400 hoặc 401, không có token |
| AU05 | auth | body rỗng | 400 |
| AU06 | auth | sai 5 lần, thử lần 6 | 429 |
| AU07 | auth | không token / token giả / hết hạn / `alg: none` | 401 |
| AU08 | auth | đổi mật khẩu mới chỉ có số hoặc ngắn hơn 8 ký tự | 400 |
| RB01 | rbac | `sv_minh` sửa hồ sơ của mình | 200 |
| RB02 | rbac | `sv_minh` sửa hồ sơ `sv_dung` | 403, dữ liệu không đổi |
| RB03 | rbac | `guest01` tạo sản phẩm | 403 |
| RB04 | rbac | `gv_an` sửa quyền role `admin` | 403 |
| RB05 | rbac | cấp quyền mà mình không có | 403 |
| IN01 | input | tìm kiếm `'; DROP TABLE users;--` | không lỗi 500, bảng vẫn còn |
| IN02 | input | tên `<script>alert(1)</script>` | bị từ chối hoặc được làm sạch |
| IN03 | input | body thừa `roleId: 1` | bị bỏ qua hoặc 400 |
| IN04 | input | upload file sai loại / quá lớn | 400 hoặc 413 |
| IN05 | input | export tên `=1+1` (cả CSV và XLSX) | ô không chạy thành công thức |
| IN06 | input | `guest01` hỏi chatbot điểm của sinh viên khác | dữ liệu đó không có trong prompt và câu trả lời |
| HD01 | headers | `GET` một API bất kỳ | có CSP, `nosniff`; không có `X-Powered-By` |
| HD02 | headers | origin lạ | không được CORS cho phép |
| CR01 | crypto | mã hóa AES-256 rồi giải mã | ra đúng chuỗi gốc |
| CR02 | crypto | mã hóa cùng chuỗi 2 lần | 2 kết quả khác nhau |
| CR03 | crypto | sửa 1 byte bản mã | giải mã báo lỗi |
| CR04 | crypto | mã OTP đúng / sai / quá hạn | chấp nhận / từ chối / từ chối |
| CR05 | crypto | *(tùy chọn RSA/Chữ ký số)* ký bằng private key, verify bằng public key; sửa dữ liệu | verify hợp lệ / verify thất bại |

Viết dạng bảng dữ liệu để dễ thêm ca mới, ví dụ:

```js
test.each([
  ['AU02 sai mật khẩu', { username: 'admin', password: 'sai' }, 401],
  ['AU05 body rỗng', {}, 400],
])('%s', async (_name, input, expected) => {
  const res = await request(app).post('/api/auth/login').send(input); // kiểm tra lại route
  expect(res.status).toBe(expected);
});
```

Các test không được phụ thuộc thứ tự nhau; reset dữ liệu và bộ đếm rate limit giữa các ca.

## 6. Tiêu chí hoàn thành

- [ ] `cd backend` rồi `npm test` chạy được trên máy mới theo hướng dẫn
- [ ] Mỗi nhóm `test:*` chạy riêng được
- [ ] Mọi ca trong mục 5 pass, hoặc ghi `todo` kèm lý do
- [ ] Ứng dụng vẫn đăng nhập và dùng bình thường
- [ ] Có `docs/SECURITY_REPORT.md`
- [ ] Không có secret trong Git

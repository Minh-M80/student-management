# 🤖 CÂU LỆNH DÙNG VỚI AI

Có 4 câu lệnh. Sao chép nguyên khối trong ô code, thay phần `<...>`.

---

## Lệnh A — Khởi động AI (dán đầu tiên mỗi phiên làm việc mới)

Đính kèm: `README.md`, `docs/CONTRACTS.md`, và file task của bạn.

```text
Bạn là kỹ sư phần mềm senior, đang giúp tôi (<Minh|Dũng|Thành>) code dự án "Student Management"
(Node.js + Express + Sequelize + MySQL, React + Vite + Ant Design).

Hãy đọc kỹ README.md và docs/CONTRACTS.md. Đây là luật bất biến:
1. Tôi CHỈ được sửa các thư mục thuộc quyền của tôi (README mục 2). Tuyệt đối không sửa file của người khác.
   Nếu cần thay đổi ở file của người khác, dừng lại và viết yêu cầu thay đổi cho tôi gửi họ.
2. Không bao giờ kiểm tra tên role trong code; chỉ dùng requirePermission('resource.action') và can('resource.action').
3. Tuân thủ format API, mã lỗi, event bus, cách nạp module trong CONTRACTS.md.
4. Làm TUẦN TỰ từng Step trong file task. Với mỗi Step: nêu kế hoạch ngắn, liệt kê file sẽ tạo/sửa,
   viết code đầy đủ chạy được (không để TODO bỏ lửng), rồi cho tôi lệnh để tự test và checklist nghiệm thu.
   Chỉ sang Step kế tiếp khi tôi nói "OK, tiếp".
5. Không tự thêm thư viện ngoài danh sách trong README mà không hỏi tôi.
6. Mật khẩu/khóa API chỉ đọc từ biến môi trường.

Xác nhận bạn đã hiểu bằng cách tóm tắt trong 5 dòng: phạm vi file của tôi, 3 hợp đồng quan trọng nhất,
và Step đầu tiên sẽ làm. Chưa viết code ở bước này.
```

---

## Lệnh B — Giao từng Step

```text
Đọc tasks/<minh|dung|thanh>/<tên-file>.md. Hãy thực hiện **Step <số>**.
Yêu cầu:
- Chỉ tạo/sửa file trong phạm vi được phép của task này.
- Xuất toàn bộ code từng file, ghi rõ đường dẫn file ở đầu mỗi khối code.
- Cuối cùng: (1) lệnh chạy/test, (2) checklist nghiệm thu của Step tích sẵn những gì đã làm,
  (3) liệt kê giả định bạn đã đặt ra, nếu có.
```

Khi cần sửa lỗi:

```text
Step <số> đang lỗi. Dưới đây là thông báo lỗi / hành vi sai:
<dán log hoặc mô tả>
Hãy tìm nguyên nhân gốc, chỉ sửa trong phạm vi file của tôi, và cho tôi diff những chỗ đã đổi.
```

---

## Lệnh C — Tự kiểm tra trước khi tạo Pull Request

```text
Tôi chuẩn bị tạo Pull Request cho <tên task>. Hãy review code vừa viết theo checklist:
1. Có file nào nằm ngoài phạm vi thư mục của tôi không? Liệt kê.
2. Có chỗ nào so sánh tên role thay vì quyền không?
3. API có đúng format phản hồi/mã lỗi trong CONTRACTS.md không?
4. Mọi input đã validate (zod)? Có SQL nối chuỗi không? Có lộ dữ liệu vượt quyền (scope own)?
5. Có hardcode khóa/mật khẩu không?
6. Còn TODO/console.log thừa không?
7. Các mục trong "Checklist nghiệm thu" của file task đã đạt chưa? Mục nào chưa chắc, ghi rõ cách kiểm tra.
Trả về danh sách vấn đề theo mức độ (Nghiêm trọng / Nên sửa / Gợi ý) và đề xuất sửa cụ thể.
```

---

## Lệnh D — Nhờ AI tự tạo lại bộ README chia việc (dùng khi đổi yêu cầu)

Đính kèm `README.md` + `docs/CONTRACTS.md`.

```text
Dựa vào README.md và CONTRACTS.md, hãy tạo bộ file hướng dẫn chia việc cho 3 người
(Minh, Dũng, Thành) trong thư mục tasks/<tên>/, mỗi người 3 file Markdown đánh số 01, 02, 03.

Mỗi file BẮT BUỘC có đúng các mục:
1. Mục tiêu (2–3 dòng)
2. Phạm vi file: danh sách đường dẫn "ĐƯỢC sửa" và "KHÔNG được sửa"
3. Điều kiện tiên quyết (cần ai làm xong gì trước)
4. Các Step đánh số. Mỗi Step gồm: việc phải làm theo gạch đầu dòng cụ thể (tên file, endpoint, quy tắc nghiệp vụ),
   và "Nghiệm thu" dạng checklist có thể kiểm tra được
5. Cách tự test (lệnh curl / thao tác giao diện)

Ràng buộc chia việc:
- Mỗi thư mục chỉ thuộc 1 người; không có file nào hai người cùng sửa.
- Công việc cân bằng về khối lượng; người làm nền tảng (Minh) phải xong Phase 0 trước.
- Giao tiếp chéo chỉ qua API, event bus `entity.changed` và cơ chế nạp module tự động trong CONTRACTS.md.
- Phân quyền động theo resource.action + scope own/all, không fix cứng role.
- Phải bao phủ: module Product đủ 11 chức năng; AI gồm Chatbot RAG và tìm kiếm tối ưu (Meilisearch).
Văn phong tiếng Việt, mệnh lệnh ngắn gọn để AI khác đọc và code theo.
```

---

## Mẹo làm việc hiệu quả với AI

- Mở **phiên chat mới cho mỗi file task** (Lệnh A trước, rồi Lệnh B từng Step). Phiên quá dài khiến AI quên luật.
- Sau mỗi Step: chạy thử, commit, rồi mới xin Step tiếp.
- Khi AI đề xuất sửa file ngoài phạm vi: đừng làm, nhắn người sở hữu file đó.
- Luôn tự đọc code AI sinh ra phần phân quyền và xử lý `scope`; đây là chỗ dễ sai nhất và dễ bị hỏi khi bảo vệ.

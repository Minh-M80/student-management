# Tổng kết Task 03 — Chatbot hỏi đáp RAG

## 1. Nội dung task

Task 03 xây dựng chatbot RAG cho dữ liệu trường học. Luồng xử lý gồm chuẩn hóa câu hỏi, tùy chọn viết lại theo ngữ cảnh, truy xuất tài liệu, lọc theo quyền, dựng prompt có trích dẫn, gọi AI và stream câu trả lời tới giao diện.

Các phần chính gồm provider Gemini/mock, ingest tri thức, retrieval vector và từ khóa, prompt và giới hạn input, API chat/lịch sử, giao diện React, cùng công cụ đánh giá chất lượng.

## 2. Cấu trúc file và tác dụng

### Backend

```text
backend/src/modules/chatbot/
├── index.js, routes.js, controller.js, service.js, validators.js
├── chatHistory.js, chatStream.js, rateLimit.js
├── models/
│   ├── ChatSession.js, ChatMessage.js
│   └── KbDocument.js, KbChunk.js
├── providers/
│   ├── index.js, gemini.js, mock.js
├── rag/
│   ├── chunker.js, ingest.js, sources.js
│   ├── input.js, prompt.js, questionRewriter.js, retriever.js
├── __tests__/
│   ├── chatApi.test.js, retriever.test.js
└── eval/
    ├── README.md, corpus.json, questions.json, run.js, demo.md
    ├── results.json, rag-evaluation.md
    └── gemini-batches/
        ├── batch-01/ ... batch-05/
        └── merged/
```

| File/nhóm file | Tác dụng |
|---|---|
| index.js | Đăng ký module chatbot với backend loader. |
| routes.js | Khai báo endpoint phiên, chat SSE, reindex và middleware. |
| controller.js | Nhận request, gọi service và trả response. |
| service.js | Điều phối phiên chat, retrieval, prompt, stream và ingest khi entity đổi. |
| validators.js | Validate tham số request. |
| chatHistory.js | Tạo tiêu đề, đọc/xóa phiên và lưu tin nhắn cùng nguồn. |
| chatStream.js | Phát SSE token/sources/done/error, heartbeat và abort khi client ngắt. |
| rateLimit.js | Giới hạn số câu hỏi mỗi user theo cửa sổ thời gian. |
| models/ChatSession.js, ChatMessage.js | Model Sequelize của phiên và tin nhắn. |
| models/KbDocument.js, KbChunk.js | Model tài liệu tri thức, chunk và embedding. |
| providers/index.js | Chọn provider theo AI_PROVIDER. |
| providers/gemini.js | Gọi Gemini để tạo embedding và sinh câu trả lời. |
| providers/mock.js | Provider offline với embedding băm ổn định và câu trả lời mẫu. |
| rag/sources.js | Chuyển model nghiệp vụ thành tài liệu tri thức. |
| rag/chunker.js | Chia nội dung thành chunk theo câu, có tiêu đề và overlap. |
| rag/ingest.js | So sánh hash, upsert tài liệu/chunk và embed theo lô. |
| rag/retriever.js | Truy xuất vector và từ khóa, lọc corpus và hợp nhất kết quả. |
| rag/input.js | Chuẩn hóa, giới hạn câu hỏi và nhận biết một số pattern. |
| rag/questionRewriter.js | Viết câu hỏi phụ thuộc ngữ cảnh thành câu độc lập. |
| rag/prompt.js | Dựng system prompt, lịch sử, ngữ cảnh, nguồn và fallback. |
| __tests__/*.test.js | Kiểm tra retriever và luồng API chatbot. |
| eval/corpus.json | Corpus cố định cho đánh giá cục bộ. |
| eval/questions.json | 25 câu hỏi, đáp án chuẩn và nguồn mong đợi. |
| eval/run.js | Tính Recall@K, thời gian, sinh câu trả lời, chạy/ghép các nhóm. |
| eval/results.json, rag-evaluation.md | Kết quả và báo cáo mock. |
| eval/gemini-batches/* | Kết quả Gemini theo nhóm và kết quả sau ghép. |
| eval/demo.md | Kịch bản demo ba phút. |
| eval/README.md | Hướng dẫn chạy, ghép và chấm đánh giá. |

### Frontend

```text
frontend/src/modules/chatbot/
├── widget.jsx, api.js, sse.js, chatbot.css
└── components/
    ├── ChatWidget.jsx
    ├── ChatDrawer.jsx
    ├── ChatMessage.jsx
    └── MarkdownText.jsx
```

| File | Tác dụng |
|---|---|
| widget.jsx | Entry point tự nạp, chỉ render widget khi can('chatbot.use') đúng. |
| api.js | Gọi REST API và mở stream chat. |
| sse.js | Đọc và phân tích SSE frame từ ReadableStream. |
| chatbot.css | Style Drawer, bong bóng, sidebar và màn hình nhỏ. |
| ChatWidget.jsx | Nút nổi và Drawer. |
| ChatDrawer.jsx | Quản lý phiên, gửi/dừng chat, lịch sử và gợi ý câu hỏi. |
| ChatMessage.jsx | Render tin nhắn, chip nguồn, đoạn trích và sao chép. |
| MarkdownText.jsx | Render Markdown cơ bản bằng React elements. |

## 3. Quy trình chạy task

### Cấu hình và khởi động

Trong backend/.env đặt thông tin database. Chạy offline với AI_PROVIDER=mock. Chạy Gemini cần AI_API_KEY, AI_CHAT_MODEL và AI_EMBED_MODEL.

```powershell
cd "C:\New folder (3)\student-management\backend"
npm run dev
```

Terminal khác:

```powershell
cd "C:\New folder (3)\student-management\frontend"
npm run dev
```

### Nạp tri thức

Task nêu npm run rag:ingest nhưng package.json hiện chưa đăng ký script đó. Chạy trực tiếp:

```powershell
cd "C:\New folder (3)\student-management\backend"
$env:AI_PROVIDER = "mock"
node src/modules/chatbot/rag/ingest.js
node src/modules/chatbot/rag/ingest.js
```

Chạy hai lần để xem lần đầu ingest và lần sau có bỏ qua embedding không đổi. API reindex là POST /api/chatbot/kb/reindex, yêu cầu quyền kb.manage.

### Chat và lịch sử

Đăng nhập bằng user có chatbot.use, mở widget, tạo phiên và gửi câu hỏi. SSE trả các event token, sources, done hoặc error. Khi câu trả lời hoàn tất, backend lưu tin nhắn user/assistant và nguồn. F5 tải lại lịch sử qua API phiên.

Kiểm tra SSE bằng curl.exe -N -X POST http://localhost:5000/api/chatbot/chat, kèm Authorization Bearer token và JSON body gồm sessionId, message. Cách này cho thấy token stream từng phần, sau đó sources và done.

### Đánh giá chất lượng

```powershell
cd "C:\New folder (3)\student-management\backend"
node src/modules/chatbot/eval/run.js --generate
```

Lệnh trên dùng mock. Gemini được chạy theo nhóm năm câu, rồi ghép:

```powershell
node src/modules/chatbot/eval/run.js --provider gemini --generate --batch 1 --batch-size 5
node src/modules/chatbot/eval/run.js --provider gemini --generate --batch 2 --batch-size 5
node src/modules/chatbot/eval/run.js --provider gemini --generate --batch 3 --batch-size 5
node src/modules/chatbot/eval/run.js --provider gemini --generate --batch 4 --batch-size 5
node src/modules/chatbot/eval/run.js --provider gemini --generate --batch 5 --batch-size 5
node src/modules/chatbot/eval/run.js --merge src/modules/chatbot/eval/gemini-batches
```

Mỗi câu được xếp hạng hai lần, bằng vector và hybrid, nên 25 câu tạo 50 hàng kết quả.

## 4. Thuật toán chính và vị trí

| Thuật toán/cơ chế | File | Ý nghĩa |
|---|---|---|
| Embedding mock | backend/src/modules/chatbot/providers/mock.js | Băm SHA-256 thành vector 64 chiều ổn định, sau đó chuẩn hóa vector. |
| Timeout và retry | backend/src/modules/chatbot/providers/gemini.js | Timeout 30 giây; retry tối đa hai lần cho lỗi mạng/429 với backoff. |
| Chunk và overlap | backend/src/modules/chatbot/rag/chunker.js | Ghép câu theo kích thước mục tiêu, giữ tiêu đề và phần overlap. |
| Hash và ingest idempotent | backend/src/modules/chatbot/rag/ingest.js | SHA-256 nhận biết đổi nội dung, chỉ tạo lại chunk/embedding khi cần; batch tối đa 50. |
| Cosine similarity | backend/src/modules/chatbot/rag/retriever.js | So độ tương tự embedding câu hỏi và embedding chunk. |
| Tìm kiếm từ khóa | backend/src/modules/chatbot/rag/retriever.js | Tách term và tìm chunk chứa term bằng Sequelize/LIKE. |
| Reciprocal Rank Fusion | backend/src/modules/chatbot/rag/retriever.js | Gộp hai thứ hạng bằng tổng 1/(60 + rank), lấy top K. |
| Lọc corpus theo quyền | backend/src/modules/chatbot/rag/retriever.js | Lọc permission và owner/scope trước khi dùng chunk cho prompt. |
| Giới hạn lịch sử | backend/src/modules/chatbot/rag/prompt.js | Tối đa sáu lượt gần nhất và giới hạn ký tự. |
| Làm sạch input | backend/src/modules/chatbot/rag/input.js | Giới hạn 1.000 ký tự, bỏ ký tự điều khiển, nhận biết pattern đã định nghĩa. |
| Viết lại câu hỏi | backend/src/modules/chatbot/rag/questionRewriter.js | Chuyển câu hỏi phụ thuộc hội thoại thành câu độc lập. |
| Rate limit | backend/src/modules/chatbot/rateLimit.js | Đếm lượt hỏi theo user trong cửa sổ thời gian. |
| SSE | backend/src/modules/chatbot/chatStream.js | Phát token/sources/done/error, heartbeat 15 giây và abort khi ngắt. |
| Recall@K | backend/src/modules/chatbot/eval/run.js | Đo nguồn mong đợi có xuất hiện trong top K và so vector với hybrid. |

## 5. Kết quả và giới hạn

- Ingest đã chạy hai lần; log người dùng gửi cho thấy 18 tài liệu, 18 chunk, embedding đã tồn tại.
- Người dùng đã chạy hai test retriever và báo PASS.
- Frontend build thành công; người dùng xác nhận checklist giao diện.
- Gemini đã chạy 25 câu qua năm nhóm. Báo cáo ghép nằm tại backend/src/modules/chatbot/eval/gemini-batches/merged/rag-evaluation.md.
- Đánh giá Gemini dùng corpus cố định và hồ sơ điểm mẫu, chưa đo truy vấn database/dữ liệu production.
- Bộ câu hỏi có 5 câu quy chế, 6 sản phẩm, 5 môn học/lớp, 4 điểm, 3 ngoài phạm vi và 2 FAQ. Hai câu thử vượt quyền task yêu cầu chưa có trong bộ hiện tại.
- Đo số lần lộ dữ liệu vượt quyền bằng 0 chưa được thực hiện.
- Chưa có script npm run rag:ingest hoặc npm run rag:eval trong backend/package.json.
- Package meilisearch chưa khai báo trong backend/package.json của branch final dù module Search import package này.
- Chưa có kết quả nghiệm thu XSS riêng.

Tài liệu này tổng hợp code và kết quả đã làm. Không đánh dấu toàn bộ nghiệm thu Task 03 hoàn tất vì các mục còn thiếu trên.

## 6. Cách dữ liệu được nạp và thứ tự chạy từng file

Phần này tách hai luồng: khởi động module chatbot và ingest dữ liệu tri thức. Backend loader nạp module khi ứng dụng khởi động. Việc khởi động server không tự ingest toàn bộ nếu chưa gọi CLI, reindex API hoặc nhận entity.changed.

### 6.1 Thứ tự khởi động module

1. Backend khởi động và loader quét các module.
2. Loader nạp backend/src/modules/chatbot/index.js. File này nạp routes.js và service.js, rồi đăng ký base path /chatbot.
3. Loader tạo các model Sequelize trong thư mục models cùng model của các module khác, rồi thiết lập association theo cấu hình backend.
4. Loader gọi init từ index.js. service.initialize nhận models và eventBus, giữ tham chiếu model và đăng ký lắng nghe entity.changed.
5. Khi có HTTP request, routes.js chạy xác thực, kiểm tra quyền và validators.js trước khi gọi controller.js.
6. controller.js gọi service.js. Service gọi chatHistory.js cho phiên/lịch sử, hoặc file RAG và provider cho câu hỏi.

Thứ tự require cụ thể do CommonJS và module loader điều khiển. Danh sách trên mô tả thứ tự khởi tạo chức năng, không có nghĩa mọi file được thực thi tuần tự từng dòng.

### 6.2 Thứ tự dữ liệu khi ingest

Lệnh chạy trực tiếp:

~~~powershell
cd "C:\New folder (3)\student-management\backend"
$env:AI_PROVIDER = "mock"
node src/modules/chatbot/rag/ingest.js
~~~

Luồng thực thi:

1. Node chạy rag/ingest.js. File nạp provider, rag/chunker.js và rag/sources.js.
2. Hàm CLI trong ingest.js xác thực kết nối Sequelize, gọi backend/src/core/loader.js để nạp model, rồi gọi ingestKnowledgeBase với sequelize.models.
3. ingest.js gọi sources.js. File đọc Product, Course, Class và nhóm Grade/Enrollment/Student/User nếu model có sẵn. Sau đó tạo tài liệu gồm loại nguồn, mã nguồn, tiêu đề, nội dung, quyền và owner.
4. ingest.js đọc KbDocument hiện có, ghép tài liệu nguồn với bản ghi đã lưu theo sourceType/sourceId, rồi đọc KbChunk.
5. ingest.js gọi chunkDocument trong chunker.js để chia nội dung. Tiêu đề nằm đầu chunk. Hash SHA-256 và so sánh nội dung/bố cục xác định chunk cần tạo lại.
6. Các chunk cần embedding đi qua providers/index.js tới provider được chọn bởi AI_PROVIDER. Provider tạo vector theo lô tối đa 50 chunk.
7. ingest.js mở transaction và ghi KbDocument, KbChunk cùng embedding. Tài liệu sinh ra từ model nghiệp vụ nhưng không còn nguồn được xóa. FAQ/quy chế seed không thuộc nhóm managedTypes nên được giữ.
8. CLI in số documents, chunks, embeddedChunks, updatedDocuments, deletedDocuments rồi đóng kết nối.

Reindex API đi qua routes.js → controller.js → service.startReindex → ingestKnowledgeBase. Sau ingest, service xóa cache retrieval. Event entity.changed của product/course/class/grade cũng khởi chạy ingest.

### 6.3 Thứ tự dữ liệu khi chat

1. routes.js xác thực request và quyền chatbot.use, rồi validate sessionId/message.
2. controller.js gọi service.streamChat.
3. service.js kiểm tra phiên, đọc lịch sử gần nhất qua chatHistory.js, rồi gọi prepareChatContext.
4. prepareChatContext gọi rateLimit.js và rag/input.js để giới hạn/chuẩn hóa câu hỏi.
5. questionRewriter.js gọi provider khi cần làm rõ câu hỏi bằng lịch sử.
6. retriever.js lấy danh sách tài liệu được phép, nạp chunk tương ứng, embed câu hỏi, xếp hạng vector và từ khóa rồi hợp nhất bằng RRF.
7. prompt.js dựng system prompt, lịch sử, ngữ cảnh và nguồn. Khi không có nguồn phù hợp, prompt cung cấp câu trả lời fallback.
8. chatStream.js gọi provider.chat và phát event token từng phần. Khi xong, chatHistory.js lưu tin nhắn user/assistant cùng nguồn trong transaction. Sau đó chatStream.js phát sources và done.
9. Frontend api.js mở stream, sse.js tách event, ChatDrawer.jsx cập nhật hội thoại, ChatMessage.jsx hiển thị câu trả lời/nguồn và MarkdownText.jsx render Markdown.

Khi F5, ChatDrawer.jsx gọi API danh sách phiên và tin nhắn. Luồng này đọc dữ liệu đã lưu, không chạy ingest.

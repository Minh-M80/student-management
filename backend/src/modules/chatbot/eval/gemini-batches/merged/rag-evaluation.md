# Báo cáo đánh giá RAG

- Thời điểm chạy UTC: 2026-12-22T14:24:18.652Z
- Provider: gemini
- Model embedding: gemini-embedding-001. Model chat: gemini-3.5-flash-lite.
- Sinh câu trả lời: Có
- Corpus mẫu: 16 tài liệu, 16 đoạn.
- Số câu hỏi: 25. Số chiều embedding: 3072.
- Đã ghép 5 nhóm.
- K: 5. Ngưỡng cosine: 0.1.
- Độ dài đoạn: 800. Phần gối đầu: 100.

## Kết quả

| Cấu hình | Recall@K | Trả lời đúng | Từ chối đúng | Thời gian trung bình |
|---|---:|---:|---:|---:|
| vector | 100.0% (22) | 100.0% (25) | 100.0% (3) | 5145.30 ms |
| hybrid | 100.0% (22) | 100.0% (25) | 100.0% (3) | 5006.24 ms |

Số trong ngoặc là số câu được tính vào chỉ số. Recall lấy trung bình tỷ lệ nguồn chuẩn có trong top K, bỏ qua câu không có nguồn chuẩn.
Tỷ lệ trả lời đúng dùng nhãn review trong dữ liệu kết quả. Tỷ lệ từ chối ưu tiên nhãn người chấm, sau đó dùng phép nhận diện câu từ chối đúng mẫu của prompt.
Thời gian gồm embedding câu hỏi, xếp hạng và sinh câu trả lời nếu bật. Thời gian tạo embedding corpus không được tính.

## Theo nhóm

| Nhóm | Vector Recall@K | Hybrid Recall@K |
|---|---:|---:|
| Quy chế | 100.0% | 100.0% |
| Sản phẩm | 100.0% | 100.0% |
| Môn học và lớp | 100.0% | 100.0% |
| Điểm cá nhân mẫu | 100.0% | 100.0% |
| Ngoài phạm vi | Chưa có | Chưa có |
| FAQ | 100.0% | 100.0% |

## Phạm vi và kết luận

Bộ dữ liệu là bản mẫu cố định từ nội dung seed, có hồ sơ điểm giả lập. Kết quả phản ánh xếp hạng trên bộ mẫu trong bộ nhớ. Truy vấn MySQL và dữ liệu đang triển khai chưa được đo.
Provider thật phụ thuộc model và cấu hình tại thời điểm chạy. Cần chấm câu trả lời theo đáp án chuẩn trước khi kết luận.
Hai cấu hình có cùng Recall@K trên bộ mẫu này.
Cần bộ câu hỏi và dữ liệu đại diện cho hệ thống triển khai để mở rộng kết luận.
Các mục thử vượt quyền và đo rò rỉ chưa được thực hiện trong báo cáo này.

Ghi chú chấm: Đã đối chiếu 25 câu ở cả hai cấu hình với câu hỏi, đáp án chuẩn và nguồn trích dẫn. Chấm đúng khi trả lời đủ ý chính được hỏi và có nguồn phù hợp, hoặc từ chối đúng câu ngoài phạm vi.

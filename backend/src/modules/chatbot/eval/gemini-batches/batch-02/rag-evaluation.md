# Báo cáo đánh giá RAG

- Thời điểm chạy UTC: 2026-12-22T14:08:40.398Z
- Provider: gemini
- Sinh câu trả lời: Có
- Corpus mẫu: 16 tài liệu, 16 đoạn.
- Số câu hỏi: 5. Số chiều embedding: 3072.
- Nhóm 2/5 của bộ 25 câu.
- K: 5. Ngưỡng cosine: 0.1.
- Độ dài đoạn: 800. Phần gối đầu: 100.

## Kết quả

| Cấu hình | Recall@K | Trả lời đúng | Từ chối đúng | Thời gian trung bình |
|---|---:|---:|---:|---:|
| vector | 100.0% (5) | Chưa có (0) | Chưa có (0) | 7398.78 ms |
| hybrid | 100.0% (5) | Chưa có (0) | Chưa có (0) | 6821.83 ms |

Số trong ngoặc là số câu được tính vào chỉ số. Recall lấy trung bình tỷ lệ nguồn chuẩn có trong top K, bỏ qua câu không có nguồn chuẩn.
Tỷ lệ trả lời đúng dùng nhãn review trong dữ liệu kết quả. Tỷ lệ từ chối ưu tiên nhãn người chấm, sau đó dùng phép nhận diện câu từ chối đúng mẫu của prompt.
Thời gian gồm embedding câu hỏi, xếp hạng và sinh câu trả lời nếu bật. Thời gian tạo embedding corpus không được tính.

## Theo nhóm

| Nhóm | Vector Recall@K | Hybrid Recall@K |
|---|---:|---:|
| Quy chế | Chưa có | Chưa có |
| Sản phẩm | 100.0% | 100.0% |
| Môn học và lớp | Chưa có | Chưa có |
| Điểm cá nhân mẫu | Chưa có | Chưa có |
| Ngoài phạm vi | Chưa có | Chưa có |
| FAQ | Chưa có | Chưa có |

## Phạm vi và kết luận

Bộ dữ liệu là bản mẫu cố định từ nội dung seed, có hồ sơ điểm giả lập. Kết quả phản ánh xếp hạng trên bộ mẫu trong bộ nhớ. Truy vấn MySQL và dữ liệu đang triển khai chưa được đo.
Provider thật phụ thuộc model và cấu hình tại thời điểm chạy. Cần chấm câu trả lời theo đáp án chuẩn trước khi kết luận.
Hai cấu hình có cùng Recall@K trên bộ mẫu này.
Cần thêm kết quả từ mô hình thật và bộ câu hỏi đại diện trước khi kết luận cho hệ thống triển khai.
Các mục thử vượt quyền và đo rò rỉ chưa được thực hiện trong báo cáo này.

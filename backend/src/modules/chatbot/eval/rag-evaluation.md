# Báo cáo đánh giá RAG

- Thời điểm chạy UTC: 2026-12-22T11:17:26.442Z
- Provider: mock
- Sinh câu trả lời: Có
- Corpus mẫu: 16 tài liệu, 16 đoạn.
- Số câu hỏi: 25. Số chiều embedding: 64.
- K: 5. Ngưỡng cosine: 0.1.
- Độ dài đoạn: 800. Phần gối đầu: 100.

## Kết quả

| Cấu hình | Recall@K | Trả lời đúng | Từ chối đúng | Thời gian trung bình |
|---|---:|---:|---:|---:|
| vector | 27.3% (22) | Chưa có (0) | 0.0% (3) | 7.93 ms |
| hybrid | 27.3% (22) | Chưa có (0) | 0.0% (3) | 26.51 ms |

Số trong ngoặc là số câu được tính vào chỉ số. Recall lấy trung bình tỷ lệ nguồn chuẩn có trong top K, bỏ qua câu không có nguồn chuẩn.
Tỷ lệ trả lời đúng dùng nhãn review trong dữ liệu kết quả. Tỷ lệ từ chối ưu tiên nhãn người chấm, sau đó dùng phép nhận diện câu từ chối đúng mẫu của prompt.
Thời gian gồm embedding câu hỏi, xếp hạng và sinh câu trả lời nếu bật. Thời gian tạo embedding corpus không được tính.

## Theo nhóm

| Nhóm | Vector Recall@K | Hybrid Recall@K |
|---|---:|---:|
| Quy chế | 20.0% | 20.0% |
| Sản phẩm | 16.7% | 16.7% |
| Môn học và lớp | 40.0% | 40.0% |
| Điểm cá nhân mẫu | 50.0% | 50.0% |
| Ngoài phạm vi | Chưa có | Chưa có |
| FAQ | 0.0% | 0.0% |

## Phạm vi và kết luận

Bộ dữ liệu là bản mẫu cố định từ nội dung seed, có hồ sơ điểm giả lập. Kết quả phản ánh xếp hạng trên bộ mẫu trong bộ nhớ. Truy vấn MySQL và dữ liệu đang triển khai chưa được đo.
Embedding mock là hàm băm, không biểu diễn ngữ nghĩa. Câu trả lời mock là văn bản cố định. Không dùng kết quả này để kết luận chất lượng mô hình thật.
Hai cấu hình có cùng Recall@K trên bộ mẫu này.
Cần thêm kết quả từ mô hình thật và bộ câu hỏi đại diện trước khi kết luận cho hệ thống triển khai.
Các mục thử vượt quyền và đo rò rỉ chưa được thực hiện trong báo cáo này.

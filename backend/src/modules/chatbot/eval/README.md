# Đánh giá RAG

Chạy từ thư mục backend.

~~~powershell
node src/modules/chatbot/eval/run.js --generate
~~~

Mặc định dùng provider mock và corpus cố định. Kết quả được ghi vào thư mục eval gồm results.json và rag-evaluation.md. Lệnh chạy lại sẽ ghi đè hai file này. Có thể dùng --output-dir để chọn thư mục kết quả khác.

## So sánh

Script dùng chung embedding cho từng câu hỏi ở hai cấu hình. Vector xếp theo cosine. Hybrid kết hợp thứ hạng vector và từ khóa bằng RRF theo các hàm trong retriever. Tập dữ liệu được cắt đoạn trong bộ nhớ với kích thước 800 và phần gối đầu 100 ký tự.

Recall@K tính trên các câu có nguồn chuẩn. Điểm cá nhân dùng hồ sơ giả lập. Kết quả này chưa đo truy vấn MySQL hoặc dữ liệu triển khai.

Để tạo embedding và câu trả lời bằng Gemini, cấu hình backend/.env rồi chủ động chạy lệnh dưới đây. Lệnh gửi dữ liệu mẫu tới nhà cung cấp và có thể phát sinh chi phí.

~~~powershell
node src/modules/chatbot/eval/run.js --provider gemini --generate --output-dir src/modules/chatbot/eval/gemini-run
~~~

## Chạy Gemini theo nhóm

Chạy mỗi nhóm riêng để có thể dừng và tiếp tục ở nhóm chưa xong. Với 25 câu và nhóm 5 câu, có 5 nhóm. Chạy lần lượt từ thư mục backend.

~~~powershell
node src/modules/chatbot/eval/run.js --provider gemini --generate --batch 1 --batch-size 5
node src/modules/chatbot/eval/run.js --provider gemini --generate --batch 2 --batch-size 5
node src/modules/chatbot/eval/run.js --provider gemini --generate --batch 3 --batch-size 5
node src/modules/chatbot/eval/run.js --provider gemini --generate --batch 4 --batch-size 5
node src/modules/chatbot/eval/run.js --provider gemini --generate --batch 5 --batch-size 5
~~~

Kết quả từng nhóm nằm trong eval/gemini-batches/batch-01 đến batch-05. Nếu nhóm lỗi, chạy lại nhóm đó sau khi hạn mức cho phép. Nhóm chỉ được ghi khi hoàn tất nên chạy lại nhóm sẽ lặp các câu trong nhóm. Dùng --batch-size 1 nếu muốn mỗi lượt chỉ có một câu. Nhóm có kích thước khác 5 được lưu vào thư mục riêng, ví dụ gemini-batches-size-1. Khi ghép, truyền đúng thư mục này cho --merge.

Mỗi nhóm vẫn tạo embedding cho corpus mẫu và câu hỏi, rồi có thể sinh hai câu trả lời cho mỗi câu hỏi. Chia nhóm giúp giảm khối lượng mỗi lượt, không làm tăng hạn mức Gemini.

Sau khi đủ các nhóm cùng cấu hình, ghép kết quả mà không gọi Gemini.

~~~powershell
node src/modules/chatbot/eval/run.js --merge src/modules/chatbot/eval/gemini-batches
~~~

Báo cáo và kết quả ghép nằm trong eval/gemini-batches/merged. Khi ghép, script kiểm tra nhóm thiếu, trùng và cấu hình khác nhau. Chấm các câu trả lời trong bản sao của results.json đã ghép theo hướng dẫn bên dưới.

Có thể thay đổi K và ngưỡng cosine bằng --top-k và --min-similarity. Dùng --help để xem tùy chọn.

## Chấm câu trả lời

Sao chép results.json thành một file riêng. Trong từng phần tử rows, điền review.correct bằng true hoặc false sau khi đối chiếu answer với expectedAnswer và nguồn trích dẫn. Với câu ngoài phạm vi, điền review.refused theo kết quả từ chối thực tế. Giữ nguyên dữ liệu của lần chạy.

Tạo lại báo cáo từ file đã chấm mà không gọi mô hình.

~~~powershell
node src/modules/chatbot/eval/run.js --report-from reviewed-results.json --output-dir src/modules/chatbot/eval/reviewed
~~~

Tỷ lệ trả lời đúng chỉ tính trên các hàng đã chấm. Tỷ lệ từ chối ưu tiên nhãn người chấm. Khi chưa có nhãn, script chỉ nhận diện cụm từ từ chối theo mẫu. Provider mock trả câu cố định nên không phù hợp để kết luận chất lượng sinh văn bản.

## Tích hợp

Script chạy trực tiếp bằng Node. Để có lệnh npm run rag:eval, người sở hữu backend/package.json có thể đăng ký lệnh node src/modules/chatbot/eval/run.js trong mục scripts. Báo cáo tại thư mục eval có thể được người sở hữu docs đưa vào docs/rag-evaluation.md.

Các mục thử vượt quyền và đo rò rỉ cần được người phụ trách thực hiện riêng.

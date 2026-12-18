# Benchmark tìm kiếm sản phẩm

Đo lúc: 2026-12-18T03:56:36.063Z

## Cấu hình

- Dữ liệu: 20.000 sản phẩm tổng hợp, được tạo riêng cho benchmark và xóa sau khi chạy.
- Bộ truy vấn: 20 truy vấn, mỗi truy vấn chạy 5 lần trên mỗi phương án.
- P95: phân vị 95 của thời gian từng request, theo nearest-rank.
- Tỉ lệ tìm thấy mục tiêu: số lượt có tài liệu mục tiêu đã biết trong top 10, chia cho tổng lượt đo. Đây là hit rate trên bộ dữ liệu tổng hợp, không phải đánh giá precision của dữ liệu thực tế.
- Bảng MySQL benchmark có FULLTEXT index riêng trên ProductName và Description. Meilisearch dùng settings hiện có của index products trên một index tạm riêng.

## Kết quả

| Phương án | Số lần đo | Trung bình (ms) | P95 (ms) | Tỉ lệ tìm thấy mục tiêu trong top 10 |
|---|---:|---:|---:|---:|
| LIKE | 100 | 47.48 | 85.56 | 55.0% |
| FULLTEXT | 100 | 1.05 | 1.60 | 65.0% |
| Meilisearch | 100 | 6.20 | 8.34 | 70.0% |

## Ví dụ Meilisearch có hit rate cao hơn LIKE trong bộ đo này

1. Truy vấn `gaio trinh` cần tìm “Giáo trình Lập trình Web”: Meilisearch hit@10 100%, LIKE 0%.
2. Truy vấn `laptop` cần tìm “Máy tính xách tay Lenovo IdeaPad”: Meilisearch hit@10 100%, LIKE 0%.
3. Truy vấn `so ghi chu` cần tìm “Sổ tay ghi chú”: Meilisearch hit@10 100%, LIKE 0%.

## Nội dung cho một slide

- **Inverted index:** lưu từ khóa cùng danh sách tài liệu chứa từ khóa để thu hẹp tập ứng viên nhanh.
- **Typo tolerance:** cho phép một số khác biệt ký tự để truy vấn gõ sai vẫn khớp.
- **Ranking rules:** xếp hạng theo số từ khớp, typo, khoảng cách từ, thứ tự thuộc tính và vị trí từ.
- **LIKE '%x%':** wildcard ở đầu chuỗi thường không cho B-tree tìm theo tiền tố, nên MySQL phải kiểm tra nhiều dòng; FULLTEXT có chỉ mục từ riêng nhưng không xử lý typo/synonyms như cấu hình Meilisearch.

## Cách tái tạo

Chạy từ thư mục backend bằng lệnh node src/modules/search/bench.js. Script tạo rồi dọn bảng MySQL và index Meilisearch riêng; không ghi vào bảng products hoặc seed chính.

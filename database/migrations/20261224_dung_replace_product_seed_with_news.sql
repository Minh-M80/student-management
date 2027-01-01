-- Replace the 15 sample product rows with sample school news.
-- This migration intentionally removes existing product rows. Cart rows cascade away.
-- Historical order_items keep their snapshots and get product_id = NULL through the FK.
START TRANSACTION;

DELETE FROM products;

INSERT INTO products (ProductID, ProductName, PathImage, ProductType, Quantity, Unit, Price, Description) VALUES
(1, 'Thông báo đăng ký học phần học kỳ mới', NULL, 'Đào tạo', 0, 'tin', 0, 'Sinh viên theo dõi cổng thông tin đào tạo để xem kế hoạch đăng ký học phần, điều kiện tiên quyết và hướng dẫn hoàn tất đăng ký.'),
(2, 'Lịch thi cuối kỳ đã được cập nhật', NULL, 'Lịch thi', 0, 'tin', 0, 'Nhà trường đã cập nhật lịch thi cuối kỳ. Sinh viên kiểm tra môn thi, phòng thi và thời gian trên tài khoản cá nhân trước ngày thi.'),
(3, 'Hướng dẫn xác nhận thông tin sinh viên', NULL, 'Thông báo', 0, 'tin', 0, 'Sinh viên vui lòng rà soát thông tin cá nhân, lớp và chương trình đào tạo. Liên hệ phòng công tác sinh viên nếu phát hiện dữ liệu chưa chính xác.'),
(4, 'Chương trình học bổng khuyến khích học tập', NULL, 'Học bổng', 0, 'tin', 0, 'Nhà trường thông báo tiếp nhận hồ sơ học bổng khuyến khích học tập. Điều kiện xét và danh sách giấy tờ được công bố tại phòng công tác sinh viên.'),
(5, 'Ngày hội việc làm và kết nối doanh nghiệp', NULL, 'Sự kiện', 0, 'tin', 0, 'Sinh viên có cơ hội gặp gỡ doanh nghiệp, tìm hiểu vị trí thực tập và tham gia hoạt động tư vấn nghề nghiệp tại ngày hội việc làm của trường.'),
(6, 'Mở đăng ký tham gia nghiên cứu khoa học', NULL, 'Nghiên cứu', 0, 'tin', 0, 'Sinh viên quan tâm đến nghiên cứu khoa học có thể đăng ký đề tài cùng giảng viên hướng dẫn. Khoa sẽ phổ biến quy trình và tiêu chí xét chọn.'),
(7, 'Hội thảo kỹ năng viết CV và phỏng vấn', NULL, 'Hoạt động sinh viên', 0, 'tin', 0, 'Buổi hội thảo chia sẻ cách chuẩn bị CV, giới thiệu bản thân và trả lời câu hỏi phỏng vấn dành cho sinh viên đang tìm nơi thực tập.'),
(8, 'Thông báo bảo trì cổng thông tin đào tạo', NULL, 'Hệ thống', 0, 'tin', 0, 'Cổng thông tin đào tạo có thể tạm gián đoạn trong thời gian bảo trì. Sinh viên nên lưu lại nội dung đang nhập và thử truy cập lại sau.'),
(9, 'Lịch tư vấn học tập trong học kỳ', NULL, 'Đào tạo', 0, 'tin', 0, 'Cố vấn học tập tổ chức các buổi tư vấn về kế hoạch học tập, đăng ký môn và điều kiện tốt nghiệp. Sinh viên xem lịch của lớp để tham gia.'),
(10, 'Cuộc thi ý tưởng khởi nghiệp sinh viên', NULL, 'Cuộc thi', 0, 'tin', 0, 'Cuộc thi dành cho sinh viên có ý tưởng đổi mới sáng tạo. Các đội đăng ký theo nhóm và trình bày giải pháp trước hội đồng chuyên môn.'),
(11, 'Hướng dẫn sử dụng thư viện số', NULL, 'Hướng dẫn', 0, 'tin', 0, 'Sinh viên có thể sử dụng tài khoản trường để truy cập tài liệu điện tử, tra cứu học liệu và xem hướng dẫn sử dụng thư viện số.'),
(12, 'Chương trình tình nguyện dành cho sinh viên', NULL, 'Hoạt động sinh viên', 0, 'tin', 0, 'Đoàn trường mở đăng ký tình nguyện viên cho các hoạt động cộng đồng. Sinh viên xem nội dung công việc và lịch sinh hoạt trước khi đăng ký.'),
(13, 'Thông báo đăng ký ký túc xá', NULL, 'Sinh viên', 0, 'tin', 0, 'Sinh viên có nhu cầu ở ký túc xá theo dõi thông báo về hồ sơ, quy trình đăng ký và hướng dẫn liên hệ ban quản lý ký túc xá.'),
(14, 'Seminar công nghệ dành cho sinh viên', NULL, 'Sự kiện', 0, 'tin', 0, 'Khoa tổ chức seminar chia sẻ xu hướng công nghệ và kinh nghiệm thực tế. Chương trình phù hợp với sinh viên quan tâm đến nghiên cứu và phát triển phần mềm.'),
(15, 'Kế hoạch sinh hoạt đầu khóa', NULL, 'Thông báo', 0, 'tin', 0, 'Sinh viên đầu khóa theo dõi kế hoạch sinh hoạt, nội dung cần chuẩn bị và các hướng dẫn làm quen với hệ thống học tập của nhà trường.');

COMMIT;
ALTER TABLE products AUTO_INCREMENT = 16;

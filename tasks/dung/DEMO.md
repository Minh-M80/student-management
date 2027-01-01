# Kịch bản demo Product (5 phút)

1. Đăng nhập bằng tài khoản có quyền `product.read`, mở **Sản phẩm**, đổi trang 10/15 dòng và chọn nhiều dòng.
2. Dùng tìm kiếm theo tên/mô tả/mã/loại; bật công tắc Smart để kiểm tra fallback khi search service không sẵn sàng.
3. Chọn **Thêm sản phẩm**, nhập dữ liệu hợp lệ, lưu bằng nút hoặc `Alt+S`; mở một dòng để xem chi tiết và sửa bằng `Alt+E`.
4. Chọn một dòng để nhân bản bằng `Alt+C`, chọn nhiều dòng để nhân bản hoặc xóa hàng loạt bằng toolbar.
5. Mở cấu hình cột bằng `Alt+H`, đổi thứ tự hiển thị/lưu lại; thử `Alt+/` để xem bảng trợ giúp shortcut.
6. Export các định dạng XLSX, CSV, JSON, XML; thử export các dòng được chọn và theo bộ lọc hiện tại.
7. Mở Import, tải template, chọn file, xem trước `dryRun`, kiểm tra lỗi theo số dòng rồi xác nhận nhập.
8. Kiểm tra quyền: tài khoản chỉ đọc không thấy nút thêm/sửa/xóa/import/export; tài khoản có quyền thấy đúng thao tác tương ứng.

## Checklist nghiệm thu

- [ ] Bảng phân trang 10/15 dòng.
- [ ] Thêm, sửa, xem chi tiết.
- [ ] Xóa một/nhiều dòng.
- [ ] Tìm kiếm thường và Smart fallback.
- [ ] Sao chép một/nhiều dòng.
- [ ] Import/export XLSX, CSV, JSON, XML.
- [ ] Cấu hình cột được lưu.
- [ ] Shortcut CRUD và bảng trợ giúp hoạt động.
- [ ] Không có lỗi console hoặc React key warning.

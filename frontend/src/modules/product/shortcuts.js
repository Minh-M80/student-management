export const PRODUCT_SHORTCUTS = {
  create: { code: 'KeyN', alt: true, label: 'Alt+N', description: 'Thêm mới' },
  edit: { code: 'KeyE', alt: true, label: 'Alt+E', description: 'Sửa bản ghi đang chọn' },
  view: { code: 'KeyV', alt: true, label: 'Alt+V', description: 'Xem chi tiết' },
  save: { code: 'KeyS', alt: true, label: 'Alt+S', description: 'Lưu biểu mẫu' },
  delete: { code: 'Delete', alt: true, label: 'Alt+Delete', description: 'Xóa bản ghi đã chọn' },
  duplicate: { code: 'KeyC', alt: true, label: 'Alt+C', description: 'Sao chép bản ghi đã chọn' },
  focusSearch: { code: 'KeyF', alt: true, label: 'Alt+F', description: 'Focus ô tìm kiếm' },
  columns: { code: 'KeyH', alt: true, label: 'Alt+H', description: 'Cấu hình cột' },
  import: { code: 'KeyI', alt: true, label: 'Alt+I', description: 'Import' },
  export: { code: 'KeyO', alt: true, label: 'Alt+O', description: 'Export' },
  reload: { code: 'KeyR', alt: true, label: 'Alt+R', description: 'Tải lại' },
  help: { code: 'Slash', alt: true, label: 'Alt+/', description: 'Trợ giúp phím tắt' },
  close: { code: 'Escape', alt: false, label: 'Esc', description: 'Đóng modal / drawer' },
};

export const shortcutList = Object.values(PRODUCT_SHORTCUTS);


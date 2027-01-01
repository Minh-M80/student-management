-- Disable student shopping permissions while keeping cart/order data and APIs intact.
-- Re-running this migration is safe because the operation only removes matching grants.
UPDATE permissions
SET description = CASE code
  WHEN 'product.read' THEN 'Xem tin tức'
  WHEN 'product.create' THEN 'Đăng tin tức'
  WHEN 'product.update' THEN 'Sửa tin tức'
  WHEN 'product.delete' THEN 'Xóa tin tức (1 hoặc nhiều)'
  WHEN 'product.duplicate' THEN 'Sao chép tin tức (1 hoặc nhiều)'
  WHEN 'product.import' THEN 'Nhập dữ liệu tin tức'
  WHEN 'product.export' THEN 'Xuất dữ liệu tin tức'
  ELSE description
END
WHERE code IN (
  'product.read', 'product.create', 'product.update', 'product.delete',
  'product.duplicate', 'product.import', 'product.export'
);

DELETE rp
FROM role_permissions rp
JOIN roles r ON r.id = rp.role_id
JOIN permissions p ON p.id = rp.permission_id
WHERE r.code = 'student'
  AND p.code IN (
    'cart.read',
    'cart.create',
    'cart.update',
    'cart.delete',
    'order.create',
    'order.read'
  );

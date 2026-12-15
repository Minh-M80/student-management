const { productCreateSchema, productUpdateSchema, listQuerySchema } = require('../validators');

describe('Product validators', () => {
  const validProduct = {
    ProductName: 'Bút bi xanh', ProductType: 'Văn phòng phẩm', Quantity: '10', Unit: 'Cái', Price: '5000.25',
  };

  test('chấp nhận multipart dạng chuỗi và coerce số', () => {
    const result = productCreateSchema.safeParse(validProduct);
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ Quantity: 10, Price: 5000.25 });
  });

  test('từ chối giá âm', () => {
    const result = productCreateSchema.safeParse({ ...validProduct, Price: '-1' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toContain('>= 0');
  });

  test('từ chối số lượng thập phân', () => {
    const result = productCreateSchema.safeParse({ ...validProduct, Quantity: '1.5' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toContain('số nguyên');
  });

  test('từ chối tên rỗng bằng thông báo tiếng Việt', () => {
    const result = productCreateSchema.safeParse({ ...validProduct, ProductName: '   ' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toBe('Tên sản phẩm không được để trống');
  });

  test('từ chối giá có quá hai chữ số thập phân', () => {
    const result = productCreateSchema.safeParse({ ...validProduct, Price: '10.123' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toContain('2 chữ số thập phân');
  });

  test('coerce và áp dụng mặc định cho query danh sách', () => {
    const result = listQuerySchema.parse({ page: '2', pageSize: '15' });
    expect(result).toMatchObject({ page: 2, pageSize: 15, sortBy: 'CreateDate', sortOrder: 'desc', field: 'all' });
  });

  test('từ chối sortBy ngoài whitelist', () => {
    const result = listQuerySchema.safeParse({ sortBy: 'DROP TABLE' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toBe('sortBy không hợp lệ');
  });

  test('update phải có ít nhất một trường', () => {
    expect(productUpdateSchema.safeParse({}).success).toBe(false);
  });
});

const { productCreateSchema, productUpdateSchema, listQuerySchema } = require('../validators');

describe('Product validators', () => {
  const validProduct = {
    ProductName: 'BÃºt bi xanh', ProductType: 'VÄƒn phÃ²ng pháº©m', Quantity: '10', Unit: 'CÃ¡i', Price: '5000.25',
  };

  test('cháº¥p nháº­n multipart dáº¡ng chuá»—i vÃ  coerce sá»‘', () => {
    const result = productCreateSchema.safeParse(validProduct);
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ Quantity: 10, Price: 5000.25 });
  });

  test('tin tức không cần client nhập giá, số lượng hoặc đơn vị', () => {
    const result = productCreateSchema.parse({ ProductName: 'Lịch thi', ProductType: 'Thông báo' });
    expect(result).toMatchObject({ Quantity: 0, Price: 0, Unit: 'tin' });
  });

  test('tá»« chá»‘i giÃ¡ Ã¢m', () => {
    const result = productCreateSchema.safeParse({ ...validProduct, Price: '-1' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toContain('>= 0');
  });

  test('tá»« chá»‘i sá»‘ lÆ°á»£ng tháº­p phÃ¢n', () => {
    const result = productCreateSchema.safeParse({ ...validProduct, Quantity: '1.5' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toContain('số nguyên');
  });

  test('tá»« chá»‘i tÃªn rá»—ng báº±ng thÃ´ng bÃ¡o tiáº¿ng Viá»‡t', () => {
    const result = productCreateSchema.safeParse({ ...validProduct, ProductName: '   ' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toBe('Tiêu đề tin không được để trống');
  });

  test('tá»« chá»‘i giÃ¡ cÃ³ quÃ¡ hai chá»¯ sá»‘ tháº­p phÃ¢n', () => {
    const result = productCreateSchema.safeParse({ ...validProduct, Price: '10.123' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toContain('2 chữ số thập phân');
  });

  test('coerce vÃ  Ã¡p dá»¥ng máº·c Ä‘á»‹nh cho query danh sÃ¡ch', () => {
    const result = listQuerySchema.parse({ page: '2', pageSize: '15' });
    expect(result).toMatchObject({ page: 2, pageSize: 15, sortBy: 'CreateDate', sortOrder: 'desc', field: 'all' });
  });

  test('query vẫn nhận field cũ trong URL đã lưu', () => {
    expect(listQuerySchema.parse({ field: 'ProductName' }).field).toBe('name');
  });

  test('tá»« chá»‘i sortBy ngoÃ i whitelist', () => {
    const result = listQuerySchema.safeParse({ sortBy: 'DROP TABLE' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toBe('sortBy không hợp lệ');
  });

  test('update pháº£i cÃ³ Ã­t nháº¥t má»™t trÆ°á»ng', () => {
    expect(productUpdateSchema.safeParse({}).success).toBe(false);
  });
});

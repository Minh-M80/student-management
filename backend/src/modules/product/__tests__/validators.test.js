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

  test('tá»« chá»‘i giÃ¡ Ã¢m', () => {
    const result = productCreateSchema.safeParse({ ...validProduct, Price: '-1' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toContain('>= 0');
  });

  test('tá»« chá»‘i sá»‘ lÆ°á»£ng tháº­p phÃ¢n', () => {
    const result = productCreateSchema.safeParse({ ...validProduct, Quantity: '1.5' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toContain('sá»‘ nguyÃªn');
  });

  test('tá»« chá»‘i tÃªn rá»—ng báº±ng thÃ´ng bÃ¡o tiáº¿ng Viá»‡t', () => {
    const result = productCreateSchema.safeParse({ ...validProduct, ProductName: '   ' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toBe('TÃªn sáº£n pháº©m khÃ´ng Ä‘Æ°á»£c Ä‘á»ƒ trá»‘ng');
  });

  test('tá»« chá»‘i giÃ¡ cÃ³ quÃ¡ hai chá»¯ sá»‘ tháº­p phÃ¢n', () => {
    const result = productCreateSchema.safeParse({ ...validProduct, Price: '10.123' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toContain('2 chá»¯ sá»‘ tháº­p phÃ¢n');
  });

  test('coerce vÃ  Ã¡p dá»¥ng máº·c Ä‘á»‹nh cho query danh sÃ¡ch', () => {
    const result = listQuerySchema.parse({ page: '2', pageSize: '15' });
    expect(result).toMatchObject({ page: 2, pageSize: 15, sortBy: 'CreateDate', sortOrder: 'desc', field: 'all' });
  });

  test('tá»« chá»‘i sortBy ngoÃ i whitelist', () => {
    const result = listQuerySchema.safeParse({ sortBy: 'DROP TABLE' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toBe('sortBy khÃ´ng há»£p lá»‡');
  });

  test('update pháº£i cÃ³ Ã­t nháº¥t má»™t trÆ°á»ng', () => {
    expect(productUpdateSchema.safeParse({}).success).toBe(false);
  });
});

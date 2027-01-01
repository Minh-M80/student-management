const { validateRows, NEWS_COLUMNS, LABELS, safeCsvValue } = require('../importExport');

describe('news import/export compatibility', () => {
  test('uses news fields by default and exports news labels', () => {
    expect(NEWS_COLUMNS).toEqual([
      'ProductID', 'ProductName', 'PathImage', 'ProductType', 'Description', 'CreateDate', 'UpdateDate',
    ]);
    expect(LABELS).toMatchObject({
      ProductName: 'Tiêu đề',
      ProductType: 'Danh mục',
      Description: 'Nội dung',
      PathImage: 'Ảnh đại diện',
    });
  });

  test('escapes CSV formula prefixes while preserving numeric values', () => {
    expect(safeCsvValue('=HYPERLINK("x")')).toBe("'=HYPERLINK(\"x\")");
    expect(safeCsvValue('+1+1')).toBe("'+1+1");
    expect(safeCsvValue(1250)).toBe(1250);
  });

  test('imports Vietnamese news headers without commercial fields', () => {
    const report = validateRows([{
      'Mã tin': '',
      'Tiêu đề': 'Lịch thi học kỳ',
      'Danh mục': 'Lịch thi',
      'Nội dung': 'Lịch thi được cập nhật',
      'Ảnh đại diện': '/uploads/products/exam.png',
    }]);

    expect(report.errors).toHaveLength(0);
    expect(report.valid[0]).toMatchObject({
      ProductName: 'Lịch thi học kỳ',
      ProductType: 'Lịch thi',
      Description: 'Lịch thi được cập nhật',
      PathImage: '/uploads/products/exam.png',
      Quantity: 0,
      Price: 0,
      Unit: 'tin',
    });
  });

  test('reimports legacy exported headers and ignores database timestamps', () => {
    const report = validateRows([{
      'Mã sản phẩm': 12,
      'Tên sản phẩm': 'Thông báo cũ',
      'Loại sản phẩm': 'Thông báo',
      'Mô tả': 'Nội dung cũ',
      'Ngày tạo': '2026-12-20T10:00:00.000Z',
      'Ngày cập nhật': '2026-12-21T10:00:00.000Z',
    }]);

    expect(report.errors).toHaveLength(0);
    expect(report.valid[0]).toMatchObject({
      ProductID: 12,
      ProductName: 'Thông báo cũ',
      ProductType: 'Thông báo',
      Description: 'Nội dung cũ',
    });
    expect(report.valid[0]).not.toHaveProperty('CreateDate');
    expect(report.valid[0]).not.toHaveProperty('UpdateDate');
  });
});

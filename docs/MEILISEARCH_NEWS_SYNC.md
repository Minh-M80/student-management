# Đồng bộ tin tức từ MySQL sang Meilisearch

Tin tức sử dụng bảng `products` và index Meilisearch `products`. Khi import SQL hoặc sửa trực tiếp MySQL, backend không nhận sự kiện thay đổi. Dùng lệnh dưới đây để làm mới riêng index này.

## Chuẩn bị

- Cài Node.js và dependencies của backend (`npm.cmd install` trong thư mục `backend`).
- Cấu hình `backend/.env` trỏ đến đúng MySQL và Meilisearch. Bật cả hai dịch vụ.
- Dừng backend và tạm ngừng ghi vào bảng `products` trong lúc đồng bộ.
- Kiểm tra dữ liệu MySQL trước khi chạy. Lệnh sẽ xóa toàn bộ tài liệu trong index `products` rồi nạp lại từ MySQL. MySQL và các index khác được giữ nguyên.

## Chạy trên PowerShell

Từ thư mục gốc dự án, chuyển vào `backend`.

```powershell
Set-Location backend
```

Chạy toàn bộ khối lệnh sau.

```powershell
@'
require('./src/core/config');
const { connect, sequelize } = require('./src/core/db');
const { loadModules } = require('./src/core/loader');
const { getMeiliClient } = require('./src/modules/search/meili/client');
const { fetchDocuments } = require('./src/modules/search/sync/documents');

async function syncNews() {
  try {
    await connect();
    const { models } = await loadModules(require('express')());
    const client = await getMeiliClient();
    const index = client.index('products');
    const documents = [];
    let afterId = 0;

    while (true) {
      const batch = await fetchDocuments('product', models, { afterId, limit: 1000 });
      if (!batch.length) break;
      documents.push(...batch);
      afterId = batch[batch.length - 1].ProductID;
      if (batch.length < 1000) break;
    }

    if (!documents.length) throw new Error('MySQL contains no news. Sync cancelled.');

    async function check(promise) {
      const task = await promise.waitTask();
      if (task.status !== 'succeeded') {
        throw new Error(task.error?.message || task.status);
      }
    }

    await check(index.deleteAllDocuments());
    for (let i = 0; i < documents.length; i += 1000) {
      await check(index.addDocuments(documents.slice(i, i + 1000)));
    }
    console.log(`SUCCESS: ${documents.length} news indexed.`);
  } catch (error) {
    console.error('Sync failed:', error.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

syncNews();
'@ | node
```

Khi thành công sẽ hiện `SUCCESS: 15 news indexed.` nếu có 15 tin. Nếu lỗi sau bước xóa, index có thể trống hoặc thiếu tài liệu. Kiểm tra kết nối và lỗi task trong Meilisearch rồi chạy lại khối lệnh.

## Khởi động lại backend

```powershell
npm.cmd run dev
```

Khi thêm, sửa hoặc xóa tin qua website, backend sẽ phát sự kiện để đồng bộ tự động. Chỉ cần làm mới toàn bộ index khi dữ liệu được thay đổi ngoài luồng này hoặc cần khôi phục index.

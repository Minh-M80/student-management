const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { QueryTypes } = require('sequelize');

// Loading the shared DB module loads backend/.env through core/config first.
const { sequelize } = require('../../core/db');
const { getMeiliClient, isHealthy } = require('./meili/client');
const { indexDefinitions } = require('./meili/indexes');

const DATASET_SIZE = 20000;
const TOP_K = 10;
const INSERT_BATCH_SIZE = 500;
const DEFAULT_ROUNDS = 5;
const REPORT_PATH = path.join(__dirname, 'search-benchmark.md');
let stopRequested = false;

process.once('SIGINT', () => {
  stopRequested = true;
  console.warn('[search:bench] Ctrl+C received; finishing the current operation and cleaning up.');
});

function throwIfInterrupted() {
  if (!stopRequested) return;
  const error = new Error('Benchmark interrupted by the user.');
  error.code = 'SIGINT';
  throw error;
}

const targetProducts = [
  { ProductID: 1, ProductName: 'Bút bi xanh Thiên Long', Description: 'Bút bi mực xanh, ngòi 0.5mm, viết êm.' },
  { ProductID: 2, ProductName: 'Giáo trình Lập trình Web', Description: 'Tài liệu học tập HTML CSS JavaScript cho sinh viên.' },
  { ProductID: 3, ProductName: 'Giáo trình Cơ sở dữ liệu', Description: 'Sách học SQL nâng cao và thiết kế MySQL.' },
  { ProductID: 4, ProductName: 'Máy tính xách tay Lenovo IdeaPad', Description: 'Thiết bị phù hợp học tập và lập trình.' },
  { ProductID: 5, ProductName: 'USB flash drive 64GB', Description: 'Thiết bị lưu trữ di động dung lượng cao.' },
  { ProductID: 6, ProductName: 'Chuột không dây Logitech', Description: 'Chuột máy tính wireless mouse dùng cho laptop.' },
  { ProductID: 7, ProductName: 'Bàn phím cơ', Description: 'Thiết bị gõ văn bản cơ học kết nối USB.' },
  { ProductID: 8, ProductName: 'Tai nghe Bluetooth', Description: 'Thiết bị âm thanh không dây có micro và pin sạc.' },
  { ProductID: 9, ProductName: 'Vở kẻ ngang 200 trang', Description: 'Tập học sinh giấy trắng, dùng ghi bài.' },
  { ProductID: 10, ProductName: 'Sách học Toán cao cấp', Description: 'Giáo trình đại học dành cho sinh viên.' },
  { ProductID: 11, ProductName: 'Bút viết bi xanh', Description: 'Viết bi mực xanh để ghi chép.' },
  { ProductID: 12, ProductName: 'Sổ tay ghi chú', Description: 'Cuốn sổ nhỏ gọn để ghi việc cần làm.' },
  { ProductID: 13, ProductName: 'Áo đồng phục khoa CNTT', Description: 'Áo polo đồng phục sinh viên.' },
  { ProductID: 14, ProductName: 'Máy tính khoa học Casio', Description: 'Thiết bị cầm tay hỗ trợ tính toán trong học tập.' },
  { ProductID: 15, ProductName: 'Ba lô laptop chống nước', Description: 'Ba lô đựng máy tính xách tay và sách.' },
  { ProductID: 16, ProductName: 'Máy chiếu lớp học', Description: 'Thiết bị trình chiếu bài giảng trong lớp học.' },
  { ProductID: 17, ProductName: 'Bút lông bảng', Description: 'Bút viết bảng trắng, có thể xóa.' },
  { ProductID: 18, ProductName: 'Ổ cứng USB lưu trữ 128GB', Description: 'USB flash drive dung lượng cao.' },
  { ProductID: 19, ProductName: 'Laptop Dell Inspiron', Description: 'Thiết bị phục vụ học tập và công việc văn phòng.' },
  { ProductID: 20, ProductName: 'Tai nghe Sony chụp tai', Description: 'Headphone có dây, âm thanh stereo.' },
];

const searchCases = [
  { query: 'but bi', expectedProductId: 1 },
  { query: 'büt bì', expectedProductId: 1 },
  { query: 'gaio trinh', expectedProductId: 2 },
  { query: 'laptop', expectedProductId: 4 },
  { query: 'laptob', expectedProductId: 4 },
  { query: 'may tinh xach tay', expectedProductId: 4 },
  { query: 'usb', expectedProductId: 5 },
  { query: 'o cung usb', expectedProductId: 18 },
  { query: 'chuot may tinh', expectedProductId: 6 },
  { query: 'ban phim', expectedProductId: 7 },
  { query: 'keyboard', expectedProductId: 7 },
  { query: 'tai nghe bluetooth', expectedProductId: 8 },
  { query: 'headphone', expectedProductId: 8 },
  { query: 'notebook', expectedProductId: 19 },
  { query: 'projector', expectedProductId: 16 },
  { query: 'calculator', expectedProductId: 14 },
  { query: 'vo ke ngang', expectedProductId: 9 },
  { query: 'tap hoc', expectedProductId: 9 },
  { query: 'sach hoc toan', expectedProductId: 10 },
  { query: 'so ghi chu', expectedProductId: 12 },
];

function positiveIntegerFromEnv(name, fallback) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return value;
}

function makeDataset() {
  const products = targetProducts.map((product) => ({
    ...product,
    ProductType: 'Benchmark',
    ProductCode: `SP${String(product.ProductID).padStart(6, '0')}`,
    Quantity: 10,
    Unit: 'Cái',
    Price: 10000,
  }));

  for (let id = products.length + 1; id <= DATASET_SIZE; id += 1) {
    const paddedId = String(id).padStart(6, '0');
    products.push({
      ProductID: id,
      ProductName: `Benchmark inventory item ${paddedId}`,
      Description: `Synthetic catalog record ${paddedId} for deterministic performance measurement.`,
      ProductType: 'Benchmark',
      ProductCode: `SP${paddedId}`,
      Quantity: 10,
      Unit: 'Cái',
      Price: 10000,
    });
  }

  return products;
}

function quoteIdentifier(identifier) {
  return `\`${identifier.replace(/`/g, '``')}\``;
}

async function waitForTask(taskPromise, operation) {
  const task = await taskPromise.waitTask();
  if (task?.status === 'succeeded') return;
  const reason = task?.error?.message || task?.error?.code || task?.status || 'unknown task status';
  throw new Error(`Meilisearch failed to ${operation}: ${reason}`);
}

async function insertRows(tableName, products) {
  for (let start = 0; start < products.length; start += INSERT_BATCH_SIZE) {
    throwIfInterrupted();
    const batch = products.slice(start, start + INSERT_BATCH_SIZE);
    const replacements = {};
    const values = batch.map((product, index) => {
      replacements[`id${index}`] = product.ProductID;
      replacements[`name${index}`] = product.ProductName;
      replacements[`description${index}`] = product.Description;
      return `(:id${index}, :name${index}, :description${index})`;
    });

    await sequelize.query(
      `INSERT INTO ${quoteIdentifier(tableName)} (ProductID, ProductName, Description) VALUES ${values.join(', ')}`,
      { replacements },
    );
  }
}

async function searchWithLike(tableName, query) {
  const rows = await sequelize.query(
    `SELECT ProductID FROM ${quoteIdentifier(tableName)}
     WHERE ProductName LIKE :pattern OR Description LIKE :pattern
     ORDER BY ProductID ASC LIMIT :limit`,
    {
      replacements: { pattern: `%${query}%`, limit: TOP_K },
      type: QueryTypes.SELECT,
    },
  );
  return rows.map((row) => Number(row.ProductID));
}

async function searchWithFullText(tableName, query) {
  const rows = await sequelize.query(
    `SELECT ProductID,
       MATCH(ProductName, Description) AGAINST (:query IN NATURAL LANGUAGE MODE) AS relevance
     FROM ${quoteIdentifier(tableName)}
     WHERE MATCH(ProductName, Description) AGAINST (:query IN NATURAL LANGUAGE MODE) > 0
     ORDER BY relevance DESC, ProductID ASC LIMIT :limit`,
    {
      replacements: { query, limit: TOP_K },
      type: QueryTypes.SELECT,
    },
  );
  return rows.map((row) => Number(row.ProductID));
}

function percentile95(values) {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] || 0;
}

async function measureEngine(search, rounds) {
  const samples = [];
  let successfulQueries = 0;
  const hitsByQuery = {};

  for (let round = 0; round < rounds; round += 1) {
    for (const testCase of searchCases) {
      throwIfInterrupted();
      const startedAt = performance.now();
      const ids = await search(testCase.query);
      samples.push(performance.now() - startedAt);
      const hit = ids.includes(testCase.expectedProductId);
      if (hit) successfulQueries += 1;
      hitsByQuery[testCase.query] = (hitsByQuery[testCase.query] || 0) + Number(hit);
    }
  }

  return {
    sampleCount: samples.length,
    averageMs: samples.reduce((sum, value) => sum + value, 0) / samples.length,
    p95Ms: percentile95(samples),
    hitRate: successfulQueries / samples.length,
    hitsByQuery,
  };
}

function renderReport({ measuredAt, rounds, metrics }) {
  const rows = [
    ['LIKE', metrics.like],
    ['FULLTEXT', metrics.fullText],
    ['Meilisearch', metrics.meili],
  ];
  const table = [
    '| Phương án | Số lần đo | Trung bình (ms) | P95 (ms) | Tỉ lệ tìm thấy mục tiêu trong top 10 |',
    '|---|---:|---:|---:|---:|',
    ...rows.map(([name, result]) =>
      `| ${name} | ${result.sampleCount} | ${result.averageMs.toFixed(2)} | ${result.p95Ms.toFixed(2)} | ${(result.hitRate * 100).toFixed(1)}% |`,
    ),
  ].join('\n');
  const measuredWins = searchCases
    .map((testCase) => ({
      ...testCase,
      meiliRate: metrics.meili.hitsByQuery[testCase.query] / rounds,
      likeRate: metrics.like.hitsByQuery[testCase.query] / rounds,
    }))
    .filter((testCase) => testCase.meiliRate > testCase.likeRate)
    .sort((left, right) => (right.meiliRate - right.likeRate) - (left.meiliRate - left.likeRate))
    .slice(0, 5);
  const realWorldExamples = measuredWins.length
    ? measuredWins.map((testCase, index) => {
      const expected = targetProducts.find((product) => product.ProductID === testCase.expectedProductId);
      return `${index + 1}. Truy vấn \`${testCase.query}\` cần tìm “${expected.ProductName}”: Meilisearch hit@10 ${(testCase.meiliRate * 100).toFixed(0)}%, LIKE ${(testCase.likeRate * 100).toFixed(0)}%.`;
    }).join('\n')
    : 'Bộ truy vấn lần này không ghi nhận trường hợp Meilisearch có hit rate cao hơn LIKE. Không nên kết luận Meilisearch thắng LIKE trên dữ liệu đo này; hãy kiểm tra settings hoặc bổ sung truy vấn phù hợp với dữ liệu thực tế.';

  return `# Benchmark tìm kiếm sản phẩm

Đo lúc: ${measuredAt}

## Cấu hình

- Dữ liệu: ${DATASET_SIZE.toLocaleString('vi-VN')} sản phẩm tổng hợp, được tạo riêng cho benchmark và xóa sau khi chạy.
- Bộ truy vấn: ${searchCases.length} truy vấn, mỗi truy vấn chạy ${rounds} lần trên mỗi phương án.
- P95: phân vị 95 của thời gian từng request, theo nearest-rank.
- Tỉ lệ tìm thấy mục tiêu: số lượt có tài liệu mục tiêu đã biết trong top ${TOP_K}, chia cho tổng lượt đo. Đây là hit rate trên bộ dữ liệu tổng hợp, không phải đánh giá precision của dữ liệu thực tế.
- Bảng MySQL benchmark có FULLTEXT index riêng trên ProductName và Description. Meilisearch dùng settings hiện có của index products trên một index tạm riêng.

## Kết quả

${table}

## Ví dụ Meilisearch có hit rate cao hơn LIKE trong bộ đo này

${realWorldExamples}

## Nội dung cho một slide

- **Inverted index:** lưu từ khóa cùng danh sách tài liệu chứa từ khóa để thu hẹp tập ứng viên nhanh.
- **Typo tolerance:** cho phép một số khác biệt ký tự để truy vấn gõ sai vẫn khớp.
- **Ranking rules:** xếp hạng theo số từ khớp, typo, khoảng cách từ, thứ tự thuộc tính và vị trí từ.
- **LIKE '%x%':** wildcard ở đầu chuỗi thường không cho B-tree tìm theo tiền tố, nên MySQL phải kiểm tra nhiều dòng; FULLTEXT có chỉ mục từ riêng nhưng không xử lý typo/synonyms như cấu hình Meilisearch.

## Cách tái tạo

Chạy từ thư mục backend bằng lệnh node src/modules/search/bench.js. Script tạo rồi dọn bảng MySQL và index Meilisearch riêng; không ghi vào bảng products hoặc seed chính.
`;
}

async function runBenchmark() {
  const rounds = positiveIntegerFromEnv('SEARCH_BENCH_ROUNDS', DEFAULT_ROUNDS);
  const suffix = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const tableName = `search_bench_${suffix}`;
  const indexUid = `bench_products_${suffix}`;
  const products = makeDataset();
  if (!(await isHealthy())) {
    throw new Error('Meilisearch is not available. Start it before running the benchmark.');
  }
  const client = await getMeiliClient();
  throwIfInterrupted();

  const originalLogging = sequelize.options.logging;
  sequelize.options.logging = false;
  let tableCreated = false;
  let indexMayExist = false;

  try {
    await sequelize.authenticate();
    await sequelize.query(
      `CREATE TABLE ${quoteIdentifier(tableName)} (
        ProductID INT UNSIGNED NOT NULL,
        ProductName VARCHAR(255) NOT NULL,
        Description TEXT NULL,
        PRIMARY KEY (ProductID),
        FULLTEXT KEY ft_search_benchmark (ProductName, Description)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    );
    tableCreated = true;

    const createTask = client.createIndex(indexUid, { primaryKey: 'ProductID' });
    indexMayExist = true;
    await waitForTask(createTask, `create temporary index ${indexUid}`);

    const benchmarkIndex = client.index(indexUid);
    const productSettings = JSON.parse(JSON.stringify(indexDefinitions.products.settings));
    await waitForTask(benchmarkIndex.updateSettings(productSettings), 'configure benchmark index');
    await insertRows(tableName, products);
    await waitForTask(benchmarkIndex.addDocuments(products), 'index synthetic products');

    const like = await measureEngine((query) => searchWithLike(tableName, query), rounds);
    const fullText = await measureEngine((query) => searchWithFullText(tableName, query), rounds);
    const meili = await measureEngine(async (query) => {
      const result = await benchmarkIndex.search(query, {
        limit: TOP_K,
        attributesToRetrieve: ['ProductID'],
      });
      return result.hits.map((hit) => Number(hit.ProductID));
    }, rounds);

    const report = renderReport({
      measuredAt: new Date().toISOString(),
      rounds,
      metrics: { like, fullText, meili },
    });
    await fs.writeFile(REPORT_PATH, report, 'utf8');
    console.log(report);
    console.log(`\nReport saved to ${REPORT_PATH}`);
  } finally {
    if (indexMayExist) {
      try {
        await waitForTask(client.deleteIndex(indexUid), `delete temporary index ${indexUid}`);
      } catch (error) {
        console.error(`[search:bench] Could not remove temporary Meilisearch index ${indexUid}: ${error.message}`);
      }
    }
    if (tableCreated) {
      try {
        await sequelize.query(`DROP TABLE IF EXISTS ${quoteIdentifier(tableName)}`);
      } catch (error) {
        console.error(`[search:bench] Could not remove temporary MySQL table ${tableName}: ${error.message}`);
      }
    }
    sequelize.options.logging = originalLogging;
    await sequelize.close();
  }
}

runBenchmark().catch((error) => {
  console.error(`[search:bench] Benchmark failed: ${error.message}`);
  process.exitCode = error.code === 'SIGINT' ? 130 : 1;
});


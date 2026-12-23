const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { parseArgs } = require('node:util');

require('dotenv').config({ path: path.resolve(__dirname, '../../../../.env') });

const { createProvider } = require('../providers');
const { chunkDocument } = require('../rag/chunker');
const { buildPrompt } = require('../rag/prompt');
const {
  rankVector,
  rankKeywordChunks,
  queryTerms,
  reciprocalRankFusion,
  DEFAULT_MIN_SIMILARITY,
} = require('../rag/retriever');
const corpus = require('./corpus.json');
const questions = require('./questions.json');

const MODES = ['vector', 'hybrid'];
const CATEGORIES = {
  regulation: 'Quy chế',
  product: 'Sản phẩm',
  course_class: 'Môn học và lớp',
  personal_grade: 'Điểm cá nhân mẫu',
  out_of_scope: 'Ngoài phạm vi',
  faq: 'FAQ',
};
const REFUSAL_PHRASE = 'mình chưa tìm thấy thông tin này trong hệ thống';
const FIXTURE_HASH = createHash('sha256').update(JSON.stringify({ corpus, questions })).digest('hex');

function readOptions() {
  return parseArgs({
    options: {
      provider: { type: 'string', default: 'mock' },
      generate: { type: 'boolean', default: false },
      'top-k': { type: 'string', default: process.env.RAG_TOP_K || '5' },
      'min-similarity': { type: 'string', default: String(DEFAULT_MIN_SIMILARITY) },
      batch: { type: 'string' },
      'batch-size': { type: 'string' },
      merge: { type: 'string' },
      'output-dir': { type: 'string' },
      'report-from': { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  }).values;
}

function showHelp() {
  console.log([
    'Cách chạy',
    '  node src/modules/chatbot/eval/run.js [--generate]',
    '  node src/modules/chatbot/eval/run.js --provider gemini --generate',
    '  node src/modules/chatbot/eval/run.js --provider gemini --generate --batch 1 --batch-size 5',
    '  node src/modules/chatbot/eval/run.js --merge src/modules/chatbot/eval/gemini-batches',
    '  node src/modules/chatbot/eval/run.js --report-from reviewed-results.json',
    'Tùy chọn  --top-k 5 --min-similarity 0.1 --output-dir <thư-mục>',
    'Mặc định dùng mock và không gọi dịch vụ AI bên ngoài.',
    'Chọn gemini sẽ gửi dữ liệu mẫu tới nhà cung cấp để tạo embedding và có thể tạo câu trả lời.',
  ].join('\n'));
}

function validateOptions(options) {
  if (!['mock', 'gemini'].includes(options.provider)) throw new Error('Provider phải là mock hoặc gemini.');
  const topK = Number(options['top-k']);
  const minimumSimilarity = Number(options['min-similarity']);
  if (!Number.isInteger(topK) || topK < 1) throw new Error('top-k phải là số nguyên dương.');
  if (!Number.isFinite(minimumSimilarity) || minimumSimilarity < -1 || minimumSimilarity > 1) {
    throw new Error('min-similarity phải nằm trong khoảng từ -1 đến 1.');
  }
  return { topK, minimumSimilarity };
}

function batchName(index) {
  return 'batch-' + String(index).padStart(2, '0');
}

function selectQuestions(options) {
  if (options.batch === undefined) {
    if (options['batch-size'] !== undefined) throw new Error('Cần chọn --batch khi dùng --batch-size.');
    return { items: questions, batch: null, batchSize: null, totalBatches: null };
  }
  const batch = Number(options.batch);
  const batchSize = Number(options['batch-size'] ?? 5);
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > questions.length) {
    throw new Error('batch-size phải là số nguyên từ 1 đến ' + questions.length + '.');
  }
  const totalBatches = Math.ceil(questions.length / batchSize);
  if (!Number.isInteger(batch) || batch < 1 || batch > totalBatches) {
    throw new Error('batch phải là số nguyên từ 1 đến ' + totalBatches + '.');
  }
  const start = (batch - 1) * batchSize;
  return { items: questions.slice(start, start + batchSize), batch, batchSize, totalBatches };
}

function validateFixtures() {
  const keys = new Set(corpus.map((document) => document.key));
  if (keys.size !== corpus.length) throw new Error('Corpus có khóa nguồn trùng.');
  const ids = new Set();
  for (const item of questions) {
    if (ids.has(item.id) || !CATEGORIES[item.category] || !item.question || !item.expectedAnswer) {
      throw new Error('Câu hỏi thiếu thông tin hoặc trùng mã.');
    }
    ids.add(item.id);
    if (!Array.isArray(item.sourceKeys) || item.sourceKeys.some((key) => !keys.has(key))) {
      throw new Error('Nguồn không tồn tại cho câu hỏi ' + item.id + '.');
    }
  }
}

async function makeChunks(provider) {
  const chunks = corpus.flatMap((document) =>
    chunkDocument(document, { chunkSize: 800, chunkOverlap: 100 }).map((content, chunkIndex) => ({
      id: document.key + '#' + chunkIndex,
      documentId: document.key,
      title: document.title,
      chunkIndex,
      content,
    })),
  );

  let dimensions;
  for (let offset = 0; offset < chunks.length; offset += 50) {
    const batch = chunks.slice(offset, offset + 50);
    const vectors = await provider.embed(batch.map((chunk) => chunk.content));
    if (!Array.isArray(vectors) || vectors.length !== batch.length) throw new Error('Embedding không đầy đủ.');
    vectors.forEach((vector, index) => {
      if (!Array.isArray(vector) || !vector.length || !vector.every(Number.isFinite)) {
        throw new Error('Embedding không hợp lệ.');
      }
      dimensions ??= vector.length;
      if (vector.length !== dimensions) throw new Error('Embedding không cùng số chiều.');
      batch[index].embedding = vector;
    });
  }
  return { chunks, dimensions };
}

function vectorSources(ranked, topK) {
  return ranked.slice(0, topK).map(({ chunk, similarity }) => ({
    documentId: chunk.documentId,
    title: chunk.title,
    chunkIndex: chunk.chunkIndex,
    content: chunk.content,
    score: similarity,
    similarity,
  }));
}

function recallAtK(expected, results) {
  const relevant = new Set(expected);
  if (!relevant.size) return null;
  const retrieved = new Set(results.map((result) => result.documentId));
  return [...relevant].filter((key) => retrieved.has(key)).length / relevant.size;
}

async function generateAnswer(provider, question, retrieved) {
  const prompt = buildPrompt({ question, retrieved });
  if (!prompt.canAnswer) return prompt.fallbackAnswer;
  let answer = '';
  for await (const part of provider.chat({ system: prompt.system, messages: prompt.messages, stream: false })) {
    answer += part;
  }
  return answer;
}

async function evaluate(options, settings, selection) {
  validateFixtures();
  const provider = createProvider(options.provider);
  const { chunks, dimensions } = await makeChunks(provider);
  const rows = [];

  for (const item of selection.items) {
    const embeddingStart = performance.now();
    const [queryVector] = await provider.embed([item.question]);
    const embeddingMs = performance.now() - embeddingStart;
    if (!Array.isArray(queryVector) || queryVector.length !== dimensions || !queryVector.every(Number.isFinite)) {
      throw new Error('Embedding câu hỏi không hợp lệ.');
    }

    const vectorStart = performance.now();
    const ranked = rankVector(chunks, queryVector, settings.minimumSimilarity);
    const vectorResults = vectorSources(ranked, settings.topK);
    const vectorMs = performance.now() - vectorStart;

    const hybridStart = performance.now();
    const keywords = rankKeywordChunks(chunks, queryTerms(item.question));
    const hybridResults = reciprocalRankFusion(ranked, keywords, settings.topK)
      .filter((result) => result.similarity !== null && result.similarity >= settings.minimumSimilarity);
    const hybridMs = performance.now() - hybridStart;

    for (const [mode, results, rankingMs] of [
      ['vector', vectorResults, vectorMs],
      ['hybrid', hybridResults, vectorMs + hybridMs],
    ]) {
      const answerStart = performance.now();
      const answer = options.generate ? await generateAnswer(provider, item.question, results) : null;
      const generationMs = options.generate ? performance.now() - answerStart : 0;
      rows.push({
        questionId: item.id,
        category: item.category,
        mode,
        question: item.question,
        expectedAnswer: item.expectedAnswer,
        sourceKeys: item.sourceKeys,
        retrieved: results.map(({ documentId, title, chunkIndex, score }) => ({
          key: documentId, title, chunkIndex, score,
        })),
        recall: recallAtK(item.sourceKeys, results),
        answer,
        refusalDetected: answer === null ? null : answer.toLocaleLowerCase('vi').includes(REFUSAL_PHRASE),
        latencyMs: Number((embeddingMs + rankingMs + generationMs).toFixed(3)),
        review: { correct: null, refused: null },
      });
    }
  }

  return {
    metadata: {
      generatedAt: new Date().toISOString(),
      provider: options.provider,
      generate: options.generate,
      topK: settings.topK,
      minimumSimilarity: settings.minimumSimilarity,
      corpusDocuments: corpus.length,
      corpusChunks: chunks.length,
      dimensions,
      questions: selection.items.length,
      totalQuestions: questions.length,
      batch: selection.batch,
      batchSize: selection.batchSize,
      totalBatches: selection.totalBatches,
      fixtureHash: FIXTURE_HASH,
      models: options.provider === 'gemini' ? {
        embedding: process.env.AI_EMBED_MODEL?.trim() || null,
        chat: options.generate ? process.env.AI_CHAT_MODEL?.trim() || null : null,
      } : { embedding: 'mock', chat: options.generate ? 'mock' : null },
      chunkSize: 800,
      chunkOverlap: 100,
    },
    rows,
  };
}

async function mergeBatches(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const batches = new Map();
  for (const entry of entries) {
    const match = entry.isDirectory() && entry.name.match(/^batch-(\d+)$/);
    if (!match) continue;
    const index = Number(match[1]);
    if (batches.has(index)) throw new Error('Trùng thư mục nhóm ' + index + '.');
    const file = path.join(directory, entry.name, 'results.json');
    const result = JSON.parse(await fs.readFile(file, 'utf8'));
    if (result.metadata?.batch !== index || !Array.isArray(result.rows)) {
      throw new Error('Kết quả nhóm ' + index + ' không hợp lệ.');
    }
    batches.set(index, result);
  }
  if (!batches.size) throw new Error('Không tìm thấy thư mục batch-01 chứa results.json.');

  const first = batches.values().next().value.metadata;
  if (!Number.isInteger(first.batchSize) || first.batchSize < 1 || first.fixtureHash !== FIXTURE_HASH) {
    throw new Error('Bộ câu hỏi hoặc thông tin nhóm đã thay đổi. Hãy chạy lại các nhóm cùng bộ dữ liệu.');
  }
  const totalBatches = Math.ceil(questions.length / first.batchSize);
  const configFields = [
    'provider', 'generate', 'topK', 'minimumSimilarity', 'corpusDocuments', 'corpusChunks',
    'dimensions', 'chunkSize', 'chunkOverlap', 'totalQuestions', 'batchSize', 'totalBatches',
    'fixtureHash', 'models',
  ];
  const rows = [];
  const batchRuns = [];
  for (let index = 1; index <= totalBatches; index += 1) {
    const result = batches.get(index);
    if (!result) throw new Error('Thiếu ' + batchName(index) + '.');
    if (configFields.some((field) => JSON.stringify(result.metadata[field]) !== JSON.stringify(first[field]))) {
      throw new Error('Cấu hình ' + batchName(index) + ' khác các nhóm còn lại.');
    }
    const selection = selectQuestions({ batch: String(index), 'batch-size': String(first.batchSize) });
    const expected = new Set(selection.items.flatMap((item) => MODES.map((mode) => item.id + ':' + mode)));
    for (const row of result.rows) {
      if (!expected.delete(row.questionId + ':' + row.mode)) {
        throw new Error('Câu hỏi trùng hoặc sai nhóm trong ' + batchName(index) + '.');
      }
      rows.push(row);
    }
    if (expected.size) throw new Error('Thiếu kết quả trong ' + batchName(index) + '.');
    batchRuns.push({
      batch: index,
      generatedAt: result.metadata.generatedAt,
      reviewNote: result.metadata.reviewNote || null,
    });
  }
  if (batches.size !== totalBatches) throw new Error('Có nhóm nằm ngoài số nhóm dự kiến.');
  const order = new Map(questions.map((item, index) => [item.id, index]));
  rows.sort((left, right) => order.get(left.questionId) - order.get(right.questionId)
    || MODES.indexOf(left.mode) - MODES.indexOf(right.mode));
  return {
    metadata: {
      ...first,
      generatedAt: new Date().toISOString(),
      questions: questions.length,
      batch: null,
      mergedBatches: totalBatches,
      batchRuns,
      reviewNote: null,
    },
    rows,
  };
}

function mean(values) {
  return values.length ? values.reduce((total, value) => total + value, 0) / values.length : null;
}

function percent(value) {
  return value === null ? 'Chưa có' : (value * 100).toFixed(1) + '%';
}

function reviewedBoolean(row, field) {
  return typeof row.review?.[field] === 'boolean' ? row.review[field] : null;
}

function summarize(rows) {
  const recallValues = rows.filter((row) => typeof row.recall === 'number').map((row) => row.recall);
  const graded = rows.map((row) => reviewedBoolean(row, 'correct')).filter((value) => value !== null);
  const outside = rows.filter((row) => row.category === 'out_of_scope').map((row) =>
    reviewedBoolean(row, 'refused') ?? row.refusalDetected ?? null,
  ).filter((value) => typeof value === 'boolean');
  return {
    recall: mean(recallValues),
    recallCount: recallValues.length,
    accuracy: mean(graded.map(Number)),
    gradedCount: graded.length,
    refusal: mean(outside.map(Number)),
    refusalCount: outside.length,
    latency: mean(rows.map((row) => row.latencyMs)),
  };
}

function renderReport(result) {
  const { metadata, rows } = result;
  if (!metadata || !Array.isArray(rows) || !rows.length) throw new Error('Kết quả đánh giá không hợp lệ.');
  const summaries = Object.fromEntries(MODES.map((mode) => [mode, summarize(rows.filter((row) => row.mode === mode))]));
  const vectorRecall = summaries.vector.recall;
  const hybridRecall = summaries.hybrid.recall;
  const comparison = vectorRecall === null || hybridRecall === null
    ? 'Chưa đủ dữ liệu để so sánh Recall@K.'
    : vectorRecall === hybridRecall
      ? 'Hai cấu hình có cùng Recall@K trên bộ mẫu này.'
      : 'Recall@K của ' + (vectorRecall > hybridRecall ? 'vector' : 'hybrid') + ' cao hơn trên bộ mẫu này.';
  const lines = [
    '# Báo cáo đánh giá RAG',
    '',
    '- Thời điểm chạy UTC: ' + metadata.generatedAt,
    '- Provider: ' + metadata.provider,
    ...(metadata.models ? [
      '- Model embedding: ' + (metadata.models.embedding || 'Chưa ghi') + '. Model chat: ' + (metadata.models.chat || 'Chưa ghi') + '.',
    ] : []),
    '- Sinh câu trả lời: ' + (metadata.generate ? 'Có' : 'Không'),
    '- Corpus mẫu: ' + metadata.corpusDocuments + ' tài liệu, ' + metadata.corpusChunks + ' đoạn.',
    '- Số câu hỏi: ' + metadata.questions + '. Số chiều embedding: ' + metadata.dimensions + '.',
    ...(metadata.batch ? [
      '- Nhóm ' + metadata.batch + '/' + metadata.totalBatches + ' của bộ ' + metadata.totalQuestions + ' câu.',
    ] : []),
    ...(metadata.mergedBatches ? [
      '- Đã ghép ' + metadata.mergedBatches + ' nhóm.',
    ] : []),
    '- K: ' + metadata.topK + '. Ngưỡng cosine: ' + metadata.minimumSimilarity + '.',
    '- Độ dài đoạn: ' + metadata.chunkSize + '. Phần gối đầu: ' + metadata.chunkOverlap + '.',
    '',
    '## Kết quả',
    '',
    '| Cấu hình | Recall@K | Trả lời đúng | Từ chối đúng | Thời gian trung bình |',
    '|---|---:|---:|---:|---:|',
  ];
  for (const mode of MODES) {
    const summary = summaries[mode];
    lines.push('| ' + mode + ' | ' + percent(summary.recall) + ' (' + summary.recallCount
      + ') | ' + percent(summary.accuracy) + ' (' + summary.gradedCount + ') | '
      + percent(summary.refusal) + ' (' + summary.refusalCount + ') | '
      + (summary.latency === null ? 'Chưa có' : summary.latency.toFixed(2) + ' ms') + ' |');
  }
  lines.push(
    '',
    'Số trong ngoặc là số câu được tính vào chỉ số. Recall lấy trung bình tỷ lệ nguồn chuẩn có trong top K, bỏ qua câu không có nguồn chuẩn.',
    'Tỷ lệ trả lời đúng dùng nhãn review trong dữ liệu kết quả. Tỷ lệ từ chối ưu tiên nhãn người chấm, sau đó dùng phép nhận diện câu từ chối đúng mẫu của prompt.',
    'Thời gian gồm embedding câu hỏi, xếp hạng và sinh câu trả lời nếu bật. Thời gian tạo embedding corpus không được tính.',
    '',
    '## Theo nhóm',
    '',
    '| Nhóm | Vector Recall@K | Hybrid Recall@K |',
    '|---|---:|---:|',
  );
  for (const [category, label] of Object.entries(CATEGORIES)) {
    const scores = MODES.map((mode) => summarize(rows.filter((row) => row.mode === mode && row.category === category)).recall);
    lines.push('| ' + label + ' | ' + scores.map(percent).join(' | ') + ' |');
  }
  lines.push(
    '',
    '## Phạm vi và kết luận',
    '',
    'Bộ dữ liệu là bản mẫu cố định từ nội dung seed, có hồ sơ điểm giả lập. Kết quả phản ánh xếp hạng trên bộ mẫu trong bộ nhớ. Truy vấn MySQL và dữ liệu đang triển khai chưa được đo.',
    metadata.provider === 'mock'
      ? 'Embedding mock là hàm băm, không biểu diễn ngữ nghĩa. Câu trả lời mock là văn bản cố định. Không dùng kết quả này để kết luận chất lượng mô hình thật.'
      : 'Provider thật phụ thuộc model và cấu hình tại thời điểm chạy. Cần chấm câu trả lời theo đáp án chuẩn trước khi kết luận.',
    comparison,
    metadata.provider === 'mock'
      ? 'Cần thêm kết quả từ mô hình thật và bộ câu hỏi đại diện trước khi kết luận cho hệ thống triển khai.'
      : 'Cần bộ câu hỏi và dữ liệu đại diện cho hệ thống triển khai để mở rộng kết luận.',
    'Các mục thử vượt quyền và đo rò rỉ chưa được thực hiện trong báo cáo này.',
    '',
  );
  if (metadata.reviewNote) lines.push('Ghi chú chấm: ' + metadata.reviewNote, '');
  return lines.join('\n');
}

async function main() {
  const options = readOptions();
  if (options.help) return showHelp();
  if (options.merge && (options['report-from'] || options.batch !== undefined || options['batch-size'] !== undefined || options.generate)) {
    throw new Error('--merge chạy riêng, không dùng cùng --batch, --batch-size, --generate hoặc --report-from.');
  }
  if (options['report-from'] && (options.batch !== undefined || options['batch-size'] !== undefined)) {
    throw new Error('--report-from chạy riêng với kết quả đã lưu.');
  }
  let selection;
  if (!options.merge && !options['report-from']) {
    validateFixtures();
    selection = selectQuestions(options);
  }
  const defaultOutput = options.merge
    ? path.join(options.merge, 'merged')
    : selection?.batch
      ? path.join(__dirname, options.provider + '-batches' + (selection.batchSize === 5 ? '' : '-size-' + selection.batchSize), batchName(selection.batch))
      : __dirname;
  const output = path.resolve(options['output-dir'] || defaultOutput);
  let result;
  if (options['report-from']) {
    result = JSON.parse(await fs.readFile(path.resolve(options['report-from']), 'utf8'));
  } else if (options.merge) {
    result = await mergeBatches(path.resolve(options.merge));
  } else {
    const settings = validateOptions(options);
    result = await evaluate(options, settings, selection);
  }

  const report = renderReport(result);
  await fs.mkdir(output, { recursive: true });
  if (!options['report-from']) {
    await fs.writeFile(path.join(output, 'results.json'), JSON.stringify(result, null, 2) + '\n', 'utf8');
  }
  await fs.writeFile(path.join(output, 'rag-evaluation.md'), report, 'utf8');
  console.log('Đã ghi báo cáo tại ' + path.join(output, 'rag-evaluation.md'));
  if (!options['report-from']) console.log('Đã ghi kết quả chi tiết tại ' + path.join(output, 'results.json'));
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Đánh giá thất bại: ' + error.message);
    process.exitCode = 1;
  });
}

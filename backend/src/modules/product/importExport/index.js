const fs = require('node:fs/promises');
const path = require('node:path');
const ExcelJS = require('exceljs');
const Papa = require('papaparse');
const { XMLBuilder, XMLParser } = require('fast-xml-parser');
const { Op } = require('sequelize');
const { sequelize } = require('../../../core/db');
const { emitChanged } = require('../../../core/events');
const { buildWhere } = require('../service');
const { productCreateSchema } = require('../validators');
const AppError = require('../../../core/utils/AppError');

const MAX_EXPORT_ROWS = 50000;
const MAX_IMPORT_ROWS = 20000;
const NEWS_COLUMNS = ['ProductID', 'ProductName', 'PathImage', 'ProductType', 'Description', 'CreateDate', 'UpdateDate'];
const COLUMNS = [...NEWS_COLUMNS, 'Quantity', 'Unit', 'Price'];
const LABELS = {
  ProductID: 'Mã tin', ProductName: 'Tiêu đề', PathImage: 'Ảnh đại diện', ProductType: 'Danh mục',
  Description: 'Nội dung', CreateDate: 'Ngày đăng', UpdateDate: 'Ngày cập nhật',
  Quantity: 'Số lượng', Unit: 'Đơn vị', Price: 'Giá',
};
const aliases = Object.fromEntries(Object.entries({
  ProductID: ['productid', 'mã sản phẩm', 'ma san pham', 'mã tin', 'ma tin', 'id'],
  ProductName: ['productname', 'tên sản phẩm', 'ten san pham', 'tiêu đề', 'tieu de', 'title', 'name'],
  ProductType: ['producttype', 'loại sản phẩm', 'loai san pham', 'danh mục', 'danh muc', 'category', 'type'],
  PathImage: ['pathimage', 'ảnh', 'anh', 'ảnh đại diện', 'anh dai dien', 'thumbnail', 'image', 'imageurl'],
  Description: ['description', 'mô tả', 'mo ta', 'nội dung', 'noi dung', 'content'],
  CreateDate: ['createdate', 'ngày tạo', 'ngay tao', 'ngày đăng', 'ngay dang', 'publishedat'],
  UpdateDate: ['updatedate', 'ngày cập nhật', 'ngay cap nhat'],
  Quantity: ['quantity', 'số lượng', 'so luong'],
  Unit: ['unit', 'đơn vị', 'don vi'],
  Price: ['price', 'giá', 'gia'],
}).map(([key, values]) => [key, new Set([key.toLowerCase(), ...values])]));

function getModel() { return sequelize.models.Product; }
function formatValue(value) { return value instanceof Date ? value.toISOString() : value; }
function safeCsvValue(value) {
  return typeof value === 'string' && /^[\t\r\n ]*[=+\-@]/.test(value) ? `'${value}` : value;
}
function normalizedKey(value) { return String(value || '').trim().toLowerCase().replace(/[_\s]+/g, ' '); }
function normalizeRecord(record) {
  const result = {};
  Object.entries(record).forEach(([key, value]) => {
    const normalized = normalizedKey(key);
    const target = Object.keys(aliases).find((field) => aliases[field].has(normalized));
    if (target) result[target] = value;
  });
  return result;
}
function assertFormat(format) { if (!['xlsx', 'csv', 'json', 'xml'].includes(format)) throw new AppError('VALIDATION_ERROR', 'format phải là xlsx, csv, json hoặc xml.', 400); }
function filename(format) { const now = new Date(); const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, '').replace('T', '_').slice(0, 13); return `news_${stamp}.${format}`; }
function setDownload(res, format) { const types = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv; charset=utf-8', json: 'application/json; charset=utf-8', xml: 'application/xml; charset=utf-8' }; res.setHeader('Content-Type', types[format]); res.setHeader('Content-Disposition', `attachment; filename="${filename(format)}"`); }
async function rowsFor(query = {}) {
  const Product = getModel();
  const where = query.ids?.length ? { ProductID: { [Op.in]: query.ids } } : buildWhere(query);
  const rows = await Product.findAll({ where, order: [['ProductID', 'ASC']], limit: MAX_EXPORT_ROWS + 1 });
  if (rows.length > MAX_EXPORT_ROWS) throw new AppError('EXPORT_LIMIT', 'Kết quả vượt quá 50.000 dòng, hãy thêm bộ lọc.', 400);
  return rows.map((row) => row.get ? row.get({ plain: true }) : row);
}
async function exportFile(res, query) {
  const format = query.format || 'xlsx'; assertFormat(format);
  const rows = await rowsFor(query);
  const columns = (query.columns ? query.columns.split(',') : NEWS_COLUMNS).filter((column) => COLUMNS.includes(column));
  if (!columns.length) throw new AppError('VALIDATION_ERROR', 'columns không hợp lệ.', 400);
  setDownload(res, format);
  const values = rows.map((row) => Object.fromEntries(columns.map((column) => [column, formatValue(row[column])])))
    .map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [LABELS[key] || key, value])));
  if (format === 'json') return res.end(JSON.stringify(values));
  if (format === 'csv') {
    const safeValues = values.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, safeCsvValue(value)])));
    return res.end(`\ufeff${Papa.unparse(safeValues)}`);
  }
  if (format === 'xml') return res.end(new XMLBuilder({ format: true, ignoreAttributes: false }).build({ Products: { Product: values.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key.replace(/[^A-Za-z0-9_]/g, '_'), value ?? '']))) } }));
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: res });
  const sheet = workbook.addWorksheet('News');
  sheet.columns = columns.map((column) => ({ header: LABELS[column] || column, key: column, width: Math.max(14, Math.min(36, (LABELS[column] || column).length + 8)) }));
  sheet.getRow(1).font = { bold: true }; sheet.autoFilter = { from: 'A1', to: `${String.fromCharCode(64 + columns.length)}1` };
  rows.forEach((row) => {
    const safeValues = Object.fromEntries(
      columns.map((column) => [column, safeCsvValue(formatValue(row[column]))]),
    );
    sheet.addRow(safeValues).commit();
  });
  sheet.commit(); return workbook.commit();
}
async function parseFile(file) {
  const ext = path.extname(file.originalname || file.path).toLowerCase();
  const buffer = await fs.readFile(file.path);
  if (ext === '.xlsx') {
    const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(buffer); const sheet = workbook.worksheets[0];
    const headers = sheet.getRow(1).values.slice(1); return sheet.getRows(2, sheet.rowCount - 1).map((row) => Object.fromEntries(headers.map((header, index) => [header, row.values[index + 1]])));
  }
  if (ext === '.csv') return Papa.parse(buffer.toString('utf8').replace(/^\ufeff/, ''), { header: true, skipEmptyLines: true }).data;
  if (ext === '.json') { const data = JSON.parse(buffer.toString('utf8')); if (!Array.isArray(data)) throw new Error('JSON phải là một mảng bản ghi.'); return data; }
  if (ext === '.xml') {
    const text = buffer.toString('utf8'); if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new AppError('VALIDATION_ERROR', 'XML chứa DOCTYPE/ENTITY không được phép.', 400);
    const parsed = new XMLParser({ isArray: (name) => name === 'Product' }).parse(text); return parsed.Products?.Product || [];
  }
  throw new AppError('VALIDATION_ERROR', 'Chỉ hỗ trợ xlsx, csv, json và xml.', 400);
}
function validateRows(records) {
  const errors = []; const valid = [];
  records.slice(0, MAX_IMPORT_ROWS).forEach((record, index) => {
    const normalized = normalizeRecord(record);
    const productId = normalized.ProductID;
    const fields = Object.fromEntries(Object.entries(normalized).filter(([key]) => !['ProductID', 'CreateDate', 'UpdateDate'].includes(key)));
    const result = productCreateSchema.safeParse(fields);
    if (!result.success) result.error.issues.forEach((issue) => errors.push({ row: index + 2, field: issue.path[0] || 'row', message: issue.message }));
    else valid.push({ ...result.data, ProductID: productId ? Number(productId) : undefined });
  });
  return { valid, errors, total: records.length };
}
async function importFile(file, options = {}, _actorId) {
  const records = await parseFile(file); if (records.length > MAX_IMPORT_ROWS) throw new AppError('IMPORT_LIMIT', 'File vượt quá 20.000 dòng.', 400);
  const report = validateRows(records); const Product = getModel(); let inserted = 0; let updated = 0; let skipped = 0;
  const changedIds = [];
  if (!options.dryRun && !report.errors.length) {
    const transaction = await sequelize.transaction();
    try {
      for (const row of report.valid) {
        if (row.ProductID) {
          const existing = await Product.findByPk(row.ProductID, { transaction });
          if (existing && options.mode === 'update') { const data = Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'ProductID')); await existing.update(data, { transaction }); changedIds.push(existing.ProductID); updated += 1; } else if (existing) skipped += 1; else { const data = Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'ProductID')); const created = await Product.create(data, { transaction }); changedIds.push(created.ProductID); inserted += 1; }
        } else { const created = await Product.create(row, { transaction }); changedIds.push(created.ProductID); inserted += 1; }
      }
      await transaction.commit();
      if (changedIds.length) emitChanged({ entity: 'product', action: 'updated', ids: changedIds, actorId: _actorId });
    } catch (error) { await transaction.rollback(); throw error; }
  }
  return { total: report.total, inserted, updated, skipped, errors: report.errors.slice(0, 100), errorCount: report.errors.length };
}
async function template(res, format) {
  assertFormat(format); const rows = [{ ProductID: '', ProductName: 'Lịch thi học kỳ', ProductType: 'Lịch thi', Description: 'Thông tin lịch thi mẫu', PathImage: '' }, { ProductID: '', ProductName: 'Thông báo nghỉ lễ', ProductType: 'Thông báo', Description: 'Nội dung thông báo mẫu', PathImage: '' }];
  if (format === 'json') { setDownload(res, format); return res.end(JSON.stringify(rows)); } if (format === 'csv') { setDownload(res, format); return res.end(`\ufeff${Papa.unparse(rows)}`); } if (format === 'xml') { setDownload(res, format); return res.end(new XMLBuilder({ format: true }).build({ Products: { Product: rows } })); }
  const workbook = new ExcelJS.Workbook(); const sheet = workbook.addWorksheet('News'); sheet.columns = Object.keys(rows[0]).map((key) => ({ header: LABELS[key] || key, key })); rows.forEach((row) => sheet.addRow(row)); setDownload(res, format); return workbook.xlsx.write(res);
}
module.exports = { exportFile, importFile, template, validateRows, NEWS_COLUMNS, LABELS, safeCsvValue };

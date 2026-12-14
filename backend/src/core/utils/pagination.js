const AppError = require('./AppError');

function readInteger(value, fallback, field, min, max = Number.MAX_SAFE_INTEGER) {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new AppError('VALIDATION_ERROR', `${field} không hợp lệ`, 400, [
      { field, message: `${field} phải là số nguyên từ ${min} đến ${max}.` },
    ]);
  }
  return parsed;
}

function parsePagination(query = {}) {
  const page = readInteger(query.page, 1, 'page', 1);
  const pageSize = readInteger(query.pageSize, 10, 'pageSize', 1, 100);
  const requestedSortOrder = query.sortOrder;
  let sortOrder = 'desc';
  if (requestedSortOrder !== undefined && requestedSortOrder !== '') {
    const normalized = String(requestedSortOrder).toLowerCase();
    if (normalized !== 'asc' && normalized !== 'desc') {
      throw new AppError('VALIDATION_ERROR', 'sortOrder không hợp lệ', 400, [
        { field: 'sortOrder', message: 'sortOrder chỉ nhận asc hoặc desc.' },
      ]);
    }
    sortOrder = normalized;
  }

  const sortBy = query.sortBy ? String(query.sortBy) : undefined;
  return {
    page,
    pageSize,
    offset: (page - 1) * pageSize,
    limit: pageSize,
    sortBy,
    sortOrder,
  };
}

module.exports = { parsePagination };

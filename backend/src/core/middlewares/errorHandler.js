const { ZodError } = require('zod');
const { MulterError } = require('multer');
const AppError = require('../utils/AppError');
const { fail } = require('../utils/response');

function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);

  if (error instanceof AppError) {
    return fail(res, error.code, error.message, error.status, error.errors);
  }

  if (error instanceof ZodError) {
    const errors = error.issues.map((issue) => ({
      field: issue.path.length ? issue.path.join('.') : 'body',
      message: issue.message,
    }));
    return fail(res, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', 400, errors);
  }

  if (error.name === 'SequelizeUniqueConstraintError' || error.original?.code === 'ER_DUP_ENTRY') {
    const errors = (error.errors || []).map((item) => ({
      field: item.path || 'field',
      message: 'Giá trị đã tồn tại.',
    }));
    return fail(res, 'CONFLICT', 'Dữ liệu đã tồn tại', 409, errors);
  }

  if (error instanceof MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'File vượt quá dung lượng cho phép.'
      : 'Không thể tải file lên.';
    return fail(res, 'VALIDATION_ERROR', message, 400, [
      { field: 'file', message },
    ]);
  }

  if (error.code === 'INVALID_FILE_TYPE') {
    return fail(res, 'VALIDATION_ERROR', error.message, 400, [
      { field: 'file', message: error.message },
    ]);
  }

  if (error.code === 'LIMIT_UNEXPECTED_FILE') {
    return fail(res, 'VALIDATION_ERROR', 'Trường file không hợp lệ', 400, [
      { field: 'file', message: error.message },
    ]);
  }

  if (process.env.NODE_ENV !== 'production') {
    console.error(error);
  }
  return fail(res, 'INTERNAL_ERROR', 'Đã xảy ra lỗi nội bộ', 500);
}

module.exports = errorHandler;

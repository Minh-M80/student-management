class AppError extends Error {
  constructor(code, message, status = 500, errors = []) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.errors = Array.isArray(errors) ? errors : [];
    Error.captureStackTrace?.(this, AppError);
  }
}

module.exports = AppError;

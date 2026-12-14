const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const config = require('../config');

function createUploader({ dir, maxMB = 5, allowedMimes = [] }) {
  if (!dir || typeof dir !== 'string') {
    throw new TypeError('createUploader requires a non-empty dir.');
  }
  if (!Number.isFinite(maxMB) || maxMB <= 0) {
    throw new TypeError('maxMB must be a positive number.');
  }
  if (!Array.isArray(allowedMimes) || allowedMimes.length === 0) {
    throw new TypeError('allowedMimes must be a non-empty array of MIME types.');
  }

  if (!/^[a-zA-Z0-9_-]+$/.test(dir)) {
    throw new TypeError('dir may contain only letters, numbers, underscores, and hyphens.');
  }
  const safeDir = dir;
  const destination = path.resolve(config.uploadDir, safeDir);
  fs.mkdirSync(destination, { recursive: true });

  const storage = multer.diskStorage({
    destination,
    filename(_req, file, callback) {
      const extension = path.extname(file.originalname).toLowerCase();
      callback(null, `${crypto.randomUUID()}${extension}`);
    },
  });

  return multer({
    storage,
    limits: { fileSize: Math.floor(maxMB * 1024 * 1024) },
    fileFilter(_req, file, callback) {
      if (!allowedMimes.includes(file.mimetype)) {
        const error = new Error('Định dạng file không được hỗ trợ.');
        error.code = 'INVALID_FILE_TYPE';
        error.status = 400;
        return callback(error);
      }
      return callback(null, true);
    },
  });
}

module.exports = { createUploader };

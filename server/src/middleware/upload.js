const multer = require('multer');
const path = require('path');
const env = require('../config/env');
const { badRequest } = require('../utils/httpError');

const ALLOWED_MIME = new Set([
  'text/csv',
  'application/csv',
  'text/plain',
  'application/vnd.ms-excel', // Windows reports .csv like this
  'application/octet-stream',
]);

// CSV uploads are kept in memory (they are small) and parsed straight away.
const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext !== '.csv' || !ALLOWED_MIME.has(file.mimetype)) {
      return cb(badRequest('Only .csv files are allowed. Save your sheet as CSV (UTF-8) and try again.'));
    }
    cb(null, true);
  },
});

module.exports = { csvUpload };

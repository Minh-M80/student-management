const express = require('express');

// The grades module owns both /api/grades and /api/enrollments. The shared
// loader supports one mount path per module, so mount this router at /api/.
const router = express.Router();
router.use(require('./routes'));

module.exports = { basePath: '/', router };

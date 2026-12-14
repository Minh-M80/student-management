const express = require('express');
const asyncHandler = require('../../core/utils/asyncHandler');
const { validate } = require('../../core/middlewares/validate');
const { authenticate, requirePermission } = require('../../core/middlewares/auth');
const controller = require('./controller');
const { listAuditQuerySchema } = require('./validators');

const router = express.Router();
router.get('/', authenticate, requirePermission('audit.read', { allowOwn: false }), validate({ query: listAuditQuerySchema }), asyncHandler(controller.list));
module.exports = router;

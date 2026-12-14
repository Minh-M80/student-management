const express = require('express');
const asyncHandler = require('../../core/utils/asyncHandler');
const { authenticate } = require('../../core/middlewares/auth');
const controller = require('./controller');

const router = express.Router();
router.get('/summary', authenticate, asyncHandler(controller.summary));
module.exports = router;

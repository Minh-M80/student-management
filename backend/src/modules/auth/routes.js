const express = require('express');
const asyncHandler = require('../../core/utils/asyncHandler');
const { validate } = require('../../core/middlewares/validate');
const controller = require('./controller');
const {
  loginSchema,
  refreshSchema,
  changePasswordSchema,
  updateProfileSchema,
} = require('./validators');
const { authenticateAccessToken } = require('./middleware');
const { loginRateLimit } = require('./loginRateLimit');

const router = express.Router();

router.post(
  '/login',
  loginRateLimit,
  validate({ body: loginSchema }),
  asyncHandler(controller.login),
);
router.post('/refresh', validate({ body: refreshSchema }), asyncHandler(controller.refresh));
router.post('/logout', validate({ body: refreshSchema }), asyncHandler(controller.logout));
router.get('/me', authenticateAccessToken, asyncHandler(controller.me));
router.put(
  '/me',
  authenticateAccessToken,
  validate({ body: updateProfileSchema }),
  asyncHandler(controller.updateMe),
);
router.put(
  '/change-password',
  authenticateAccessToken,
  validate({ body: changePasswordSchema }),
  asyncHandler(controller.changePassword),
);

module.exports = router;

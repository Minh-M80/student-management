const express = require('express');
const asyncHandler = require('../../core/utils/asyncHandler');
const { validate } = require('../../core/middlewares/validate');
const { authenticate, requirePermission } = require('../../core/middlewares/auth');
const controller = require('./controller');
const {
  idParamsSchema,
  listUsersQuerySchema,
  createUserSchema,
  updateUserSchema,
  updateStatusSchema,
  resetPasswordSchema,
} = require('./validators');

const router = express.Router();
const readUsers = [authenticate, requirePermission('user.read', { allowOwn: false })];
const createUsers = [authenticate, requirePermission('user.create', { allowOwn: false })];
const updateUsers = [authenticate, requirePermission('user.update', { allowOwn: false })];
const deleteUsers = [authenticate, requirePermission('user.delete', { allowOwn: false })];

router.get('/', ...readUsers, validate({ query: listUsersQuerySchema }), asyncHandler(controller.list));
router.get('/:id', ...readUsers, validate({ params: idParamsSchema }), asyncHandler(controller.get));
router.post('/', ...createUsers, validate({ body: createUserSchema }), asyncHandler(controller.create));
router.put(
  '/:id',
  ...updateUsers,
  validate({ params: idParamsSchema, body: updateUserSchema }),
  asyncHandler(controller.update),
);
router.delete('/:id', ...deleteUsers, validate({ params: idParamsSchema }), asyncHandler(controller.remove));
router.patch(
  '/:id/status',
  ...updateUsers,
  validate({ params: idParamsSchema, body: updateStatusSchema }),
  asyncHandler(controller.updateStatus),
);
router.post(
  '/:id/reset-password',
  ...updateUsers,
  validate({ params: idParamsSchema, body: resetPasswordSchema }),
  asyncHandler(controller.resetPassword),
);

module.exports = router;

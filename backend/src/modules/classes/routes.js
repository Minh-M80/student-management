const express = require('express');
const asyncHandler = require('../../core/utils/asyncHandler');
const { authenticate, requirePermission } = require('../../core/middlewares/auth');
const { validate } = require('../../core/middlewares/validate');
const controller = require('./controller');
const {
  createClassSchema,
  idParamsSchema,
  listClassesQuerySchema,
  updateClassSchema,
} = require('./validators');

const router = express.Router();

router.get(
  '/',
  authenticate,
  requirePermission('class.read'),
  validate({ query: listClassesQuerySchema }),
  asyncHandler(controller.list),
);
router.get(
  '/:id',
  authenticate,
  requirePermission('class.read'),
  validate({ params: idParamsSchema }),
  asyncHandler(controller.get),
);
router.post(
  '/',
  authenticate,
  requirePermission('class.create'),
  validate({ body: createClassSchema }),
  asyncHandler(controller.create),
);
router.put(
  '/:id',
  authenticate,
  requirePermission('class.update'),
  validate({ params: idParamsSchema, body: updateClassSchema }),
  asyncHandler(controller.update),
);
router.delete(
  '/:id',
  authenticate,
  requirePermission('class.delete'),
  validate({ params: idParamsSchema }),
  asyncHandler(controller.remove),
);

module.exports = router;

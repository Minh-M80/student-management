const express = require('express');
const asyncHandler = require('../../core/utils/asyncHandler');
const { authenticate, requirePermission } = require('../../core/middlewares/auth');
const { validate } = require('../../core/middlewares/validate');
const controller = require('./controller');
const {
  createCourseSchema,
  idParamsSchema,
  listCoursesQuerySchema,
  updateCourseSchema,
} = require('./validators');

const router = express.Router();

router.get(
  '/',
  authenticate,
  requirePermission('course.read'),
  validate({ query: listCoursesQuerySchema }),
  asyncHandler(controller.list),
);
router.get(
  '/:id',
  authenticate,
  requirePermission('course.read'),
  validate({ params: idParamsSchema }),
  asyncHandler(controller.get),
);
router.post(
  '/',
  authenticate,
  requirePermission('course.create'),
  validate({ body: createCourseSchema }),
  asyncHandler(controller.create),
);
router.put(
  '/:id',
  authenticate,
  requirePermission('course.update'),
  validate({ params: idParamsSchema, body: updateCourseSchema }),
  asyncHandler(controller.update),
);
router.delete(
  '/:id',
  authenticate,
  requirePermission('course.delete'),
  validate({ params: idParamsSchema }),
  asyncHandler(controller.remove),
);

module.exports = router;

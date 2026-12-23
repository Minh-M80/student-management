const express = require('express');
const asyncHandler = require('../../core/utils/asyncHandler');
const { authenticate, requirePermission } = require('../../core/middlewares/auth');
const { validate } = require('../../core/middlewares/validate');
const controller = require('./controller');
const {
  createEnrollmentSchema,
  enrollmentIdParamsSchema,
  listGradesQuerySchema,
  summaryQuerySchema,
  updateGradeParamsSchema,
  updateGradeSchema,
} = require('./validators');

const router = express.Router();

router.get(
  '/grades/summary',
  authenticate,
  requirePermission('grade.read'),
  validate({ query: summaryQuerySchema }),
  asyncHandler(controller.summary),
);
router.get(
  '/grades',
  authenticate,
  requirePermission('grade.read'),
  validate({ query: listGradesQuerySchema }),
  asyncHandler(controller.listGrades),
);
router.put(
  '/grades/:enrollmentId',
  authenticate,
  requirePermission('grade.update'),
  validate({ params: updateGradeParamsSchema, body: updateGradeSchema }),
  asyncHandler(controller.updateGrade),
);

// Enrollment add/remove uses grade.update, the permission chosen for grade management.
router.post(
  '/enrollments',
  authenticate,
  requirePermission('grade.update'),
  validate({ body: createEnrollmentSchema }),
  asyncHandler(controller.createEnrollment),
);
router.delete(
  '/enrollments/:id',
  authenticate,
  requirePermission('grade.update'),
  validate({ params: enrollmentIdParamsSchema }),
  asyncHandler(controller.removeEnrollment),
);

module.exports = router;

const express = require('express');
const asyncHandler = require('../../core/utils/asyncHandler');
const { validate } = require('../../core/middlewares/validate');
const { authenticate, requirePermission } = require('../../core/middlewares/auth');
const controller = require('./controller');
const { idParamsSchema, listStudentsQuerySchema, createStudentSchema, updateStudentSchema } = require('./validators');

const router = express.Router();
router.get('/', authenticate, requirePermission('student.read'), validate({ query: listStudentsQuerySchema }), asyncHandler(controller.list));
router.get('/:id', authenticate, requirePermission('student.read'), validate({ params: idParamsSchema }), asyncHandler(controller.get));
router.post('/', authenticate, requirePermission('student.create', { allowOwn: false }), validate({ body: createStudentSchema }), asyncHandler(controller.create));
router.put('/:id', authenticate, requirePermission('student.update'), validate({ params: idParamsSchema, body: updateStudentSchema }), asyncHandler(controller.update));
router.delete('/:id', authenticate, requirePermission('student.delete', { allowOwn: false }), validate({ params: idParamsSchema }), asyncHandler(controller.remove));
module.exports = router;

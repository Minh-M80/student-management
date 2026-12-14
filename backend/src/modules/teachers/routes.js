const express = require('express');
const asyncHandler = require('../../core/utils/asyncHandler');
const { validate } = require('../../core/middlewares/validate');
const { authenticate, requirePermission } = require('../../core/middlewares/auth');
const controller = require('./controller');
const { idParamsSchema, paginationSchema, createTeacherSchema, updateTeacherSchema } = require('./validators');

const router = express.Router();
router.get('/', authenticate, requirePermission('teacher.read'), validate({ query: paginationSchema }), asyncHandler(controller.list));
router.get('/:id', authenticate, requirePermission('teacher.read'), validate({ params: idParamsSchema }), asyncHandler(controller.get));
router.post('/', authenticate, requirePermission('teacher.create', { allowOwn: false }), validate({ body: createTeacherSchema }), asyncHandler(controller.create));
router.put('/:id', authenticate, requirePermission('teacher.update'), validate({ params: idParamsSchema, body: updateTeacherSchema }), asyncHandler(controller.update));
router.delete('/:id', authenticate, requirePermission('teacher.delete', { allowOwn: false }), validate({ params: idParamsSchema }), asyncHandler(controller.remove));
module.exports = router;

const express = require('express');
const asyncHandler = require('../../core/utils/asyncHandler');
const { validate } = require('../../core/middlewares/validate');
const { authenticate, requirePermission } = require('../../core/middlewares/auth');
const controller = require('./controller');
const {
  roleIdParamsSchema,
  roleListQuerySchema,
  createRoleSchema,
  updateRoleSchema,
  setRolePermissionsSchema,
} = require('./validators');

const router = express.Router();
const requireRoleRead = requirePermission('role.read', { allowOwn: false });
const requireRoleCreate = requirePermission('role.create', { allowOwn: false });
const requireRoleUpdate = requirePermission('role.update', { allowOwn: false });
const requireRoleDelete = requirePermission('role.delete', { allowOwn: false });
const requireManagePermissions = requirePermission('role.manage_permissions', {
  allowOwn: false,
});

router.get(
  '/roles',
  authenticate,
  requireRoleRead,
  validate({ query: roleListQuerySchema }),
  asyncHandler(controller.listRoles),
);
router.get(
  '/roles/:id',
  authenticate,
  requireRoleRead,
  validate({ params: roleIdParamsSchema }),
  asyncHandler(controller.getRole),
);
router.post(
  '/roles',
  authenticate,
  requireRoleCreate,
  validate({ body: createRoleSchema }),
  asyncHandler(controller.createRole),
);
router.put(
  '/roles/:id',
  authenticate,
  requireRoleUpdate,
  validate({ params: roleIdParamsSchema, body: updateRoleSchema }),
  asyncHandler(controller.updateRole),
);
router.delete(
  '/roles/:id',
  authenticate,
  requireRoleDelete,
  validate({ params: roleIdParamsSchema }),
  asyncHandler(controller.deleteRole),
);
router.get(
  '/permissions',
  authenticate,
  requireRoleRead,
  asyncHandler(controller.listPermissions),
);
router.put(
  '/roles/:id/permissions',
  authenticate,
  requireManagePermissions,
  validate({ params: roleIdParamsSchema, body: setRolePermissionsSchema }),
  asyncHandler(controller.setRolePermissions),
);

module.exports = router;

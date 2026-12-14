const { ok, paginated } = require('../../core/utils/response');
const rbacService = require('./service');

async function listRoles(req, res) {
  const result = await rbacService.listRoles(req.validated.query);
  return paginated(res, result.rows, result.meta);
}

async function getRole(req, res) {
  return ok(res, await rbacService.getRole(req.validated.params.id));
}

async function createRole(req, res) {
  return ok(res, await rbacService.createRole(req.user, req.validated.body), 'Đã tạo role', 201);
}

async function updateRole(req, res) {
  return ok(
    res,
    await rbacService.updateRole(req.user, req.validated.params.id, req.validated.body),
    'Đã cập nhật role',
  );
}

async function deleteRole(req, res) {
  return ok(
    res,
    await rbacService.deleteRole(req.user, req.validated.params.id),
    'Đã xóa role',
  );
}

async function listPermissions(req, res) {
  return ok(res, await rbacService.listPermissions());
}

async function setRolePermissions(req, res) {
  return ok(
    res,
    await rbacService.setRolePermissions(
      req.user,
      req.validated.params.id,
      req.validated.body.permissions,
    ),
    'Đã cập nhật quyền của role',
  );
}

module.exports = {
  listRoles,
  getRole,
  createRole,
  updateRole,
  deleteRole,
  listPermissions,
  setRolePermissions,
};

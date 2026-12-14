const { ok, paginated } = require('../../core/utils/response');
const usersService = require('./service');

async function list(req, res) {
  const result = await usersService.listUsers(req.user, req.validated.query);
  return paginated(res, result.rows, result.meta);
}

async function get(req, res) {
  return ok(res, await usersService.getUser(req.user, req.validated.params.id));
}

async function create(req, res) {
  return ok(res, await usersService.createUser(req.user, req.validated.body), 'Đã tạo người dùng', 201);
}

async function update(req, res) {
  return ok(
    res,
    await usersService.updateUser(req.user, req.validated.params.id, req.validated.body),
    'Đã cập nhật người dùng',
  );
}

async function remove(req, res) {
  return ok(res, await usersService.deleteUser(req.user, req.validated.params.id), 'Đã xóa người dùng');
}

async function updateStatus(req, res) {
  return ok(
    res,
    await usersService.updateUserStatus(req.user, req.validated.params.id, req.validated.body.status),
    'Đã cập nhật trạng thái tài khoản',
  );
}

async function resetPassword(req, res) {
  return ok(
    res,
    await usersService.resetPassword(req.user, req.validated.params.id, req.validated.body.password),
    'Đã đặt lại mật khẩu',
  );
}

module.exports = { list, get, create, update, remove, updateStatus, resetPassword };

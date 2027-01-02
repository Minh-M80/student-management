const { ok } = require('../../core/utils/response');
const authService = require('./service');

async function login(req, res) {
  const data = await authService.login(req.validated.body);
  return ok(res, data, 'Đăng nhập thành công');
}

async function refresh(req, res) {
  const data = await authService.refresh(req.validated.body);
  return ok(res, data, 'Làm mới phiên đăng nhập thành công');
}

async function logout(req, res) {
  const data = await authService.logout(req.validated.body);
  return ok(res, data, 'Đăng xuất thành công');
}

async function me(req, res) {
  const data = await authService.getCurrentUser(req.auth);
  return ok(res, data);
}

async function updateMe(req, res) {
  const data = await authService.updateCurrentUser(req.auth, req.validated.body);
  return ok(res, data, 'Đã cập nhật hồ sơ');
}

async function changePassword(req, res) {
  const data = await authService.changePassword(req.auth, req.validated.body);
  return ok(res, data, 'Đổi mật khẩu thành công');
}

async function setupTwoFactor(req, res) {
  const data = await authService.setupTwoFactor(req.auth, req.validated.body);
  return ok(res, data, 'Đã tạo khóa thiết lập xác thực hai bước');
}

async function enableTwoFactor(req, res) {
  const data = await authService.enableTwoFactor(req.auth, req.validated.body);
  return ok(res, data, 'Đã bật xác thực hai bước');
}

async function disableTwoFactor(req, res) {
  const data = await authService.disableTwoFactor(req.auth, req.validated.body);
  return ok(res, data, 'Đã tắt xác thực hai bước');
}

module.exports = {
  login,
  refresh,
  logout,
  me,
  updateMe,
  changePassword,
  setupTwoFactor,
  enableTwoFactor,
  disableTwoFactor,
};

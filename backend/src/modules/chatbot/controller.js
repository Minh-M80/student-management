const asyncHandler = require('../../core/utils/asyncHandler');
const { ok, paginated } = require('../../core/utils/response');
const service = require('./service');

const createSession = asyncHandler(async (req, res) => {
  const session = await service.createSession({
    req,
    title: req.validated?.body?.title,
  });
  return ok(res, session, 'Tạo phiên hội thoại thành công', 201);
});

const listSessions = asyncHandler(async (req, res) => {
  const result = await service.listSessions({
    req,
    query: req.validated?.query || req.query,
  });
  return paginated(res, result.rows, result.meta);
});

const getSessionMessages = asyncHandler(async (req, res) => {
  const result = await service.getSessionMessages({
    req,
    sessionId: req.validated.params.id,
    query: req.validated?.query || req.query,
  });
  return paginated(res, result.rows, result.meta);
});

const deleteSession = asyncHandler(async (req, res) => {
  const result = await service.deleteSession({
    req,
    sessionId: req.validated.params.id,
  });
  return ok(res, result, 'Đã xóa phiên hội thoại');
});

const chat = asyncHandler(async (req, res) => {
  await service.streamChat({
    req,
    res,
    sessionId: req.validated.body.sessionId,
    message: req.validated.body.message,
  });
});

function reindex(_req, res) {
  const job = service.startReindex({ syncDimensions: true });
  return ok(res, job, 'Đã đưa yêu cầu nạp lại cơ sở tri thức vào hàng đợi', 202);
}

module.exports = {
  createSession,
  listSessions,
  getSessionMessages,
  deleteSession,
  chat,
  reindex,
};

const { paginated } = require('../../core/utils/response');
const service = require('./service');

async function list(req, res) {
  const result = await service.list(req.validated.query);
  return paginated(res, result.rows, result.meta);
}

module.exports = { list };

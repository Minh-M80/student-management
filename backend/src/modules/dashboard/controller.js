const { ok } = require('../../core/utils/response');
const service = require('./service');

async function summary(req, res) {
  return ok(res, await service.getSummary(req.user));
}

module.exports = { summary };

const asyncHandler = require('../../core/utils/asyncHandler');
const { ok } = require('../../core/utils/response');
const service = require('./service');

function searchResponse(res, result) {
  const payload = {
    success: true,
    data: result.data,
    message: 'OK',
  };
  if (result.meta) payload.meta = result.meta;
  if (result.facets) payload.facets = result.facets;
  return res.status(200).json(payload);
}

const products = asyncHandler(async (req, res) => {
  const result = await service.searchProducts(req.validated.query);
  return searchResponse(res, result);
});

const global = asyncHandler(async (req, res) => {
  const result = await service.searchGlobal(req.validated.query, req);
  return searchResponse(res, result);
});

const suggest = asyncHandler(async (req, res) => {
  const suggestions = await service.suggest(req.validated.query.q);
  return ok(res, suggestions);
});

module.exports = {
  products,
  global,
  suggest,
};

const express = require('express');
const { authenticate, requirePermission } = require('../../core/middlewares/auth');
const { validate } = require('../../core/middlewares/validate');
const controller = require('./controller');
const { productSearchSchema, globalSearchSchema, suggestSchema } = require('./validators');

const router = express.Router();
const requireSearch = [authenticate, requirePermission('search.use')];

router.get('/products', ...requireSearch, validate({ query: productSearchSchema }), controller.products);
router.get('/suggest', ...requireSearch, validate({ query: suggestSchema }), controller.suggest);
router.get('/', ...requireSearch, validate({ query: globalSearchSchema }), controller.global);

module.exports = router;

const express = require('express');
const { authenticate, requirePermission } = require('../../core/middlewares/auth');
const { validate } = require('../../core/middlewares/validate');
const { createUploader } = require('../../core/middlewares/upload');
const controller = require('./controller');
const {
  idParamsSchema,
  bulkIdsSchema,
  productCreateSchema,
  productUpdateSchema,
  listQuerySchema,
} = require('./validators');

const router = express.Router();
const maxImageMB = Number(process.env.PRODUCT_MAX_IMAGE_MB || 5);
const uploadImage = createUploader({
  dir: 'products',
  maxMB: Number.isFinite(maxImageMB) && maxImageMB > 0 ? maxImageMB : 5,
  allowedMimes: ['image/jpeg', 'image/png', 'image/webp'],
});

const uploadImport = createUploader({
  dir: 'product-imports',
  maxMB: Number(process.env.PRODUCT_IMPORT_MAX_MB || 10),
  allowedMimes: ['text/csv', 'application/csv', 'application/json', 'text/json', 'text/xml', 'application/xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/octet-stream'],
});
router.get('/export', authenticate, requirePermission('product.export'), controller.exportProducts);
router.get('/import-template', authenticate, requirePermission('product.import'), controller.importTemplate);
router.post('/import', authenticate, requirePermission('product.import'), uploadImport.single('file'), controller.importProducts);
router.get('/meta/types', authenticate, requirePermission('product.read'), controller.types);
router.get('/', authenticate, requirePermission('product.read'), validate({ query: listQuerySchema }), controller.list);
router.get('/:id', authenticate, requirePermission('product.read'), validate({ params: idParamsSchema }), controller.get);

router.post(
  '/',
  authenticate,
  requirePermission('product.create'),
  uploadImage.single('image'),
  validate({ body: productCreateSchema }),
  controller.create,
);
router.put(
  '/:id',
  authenticate,
  requirePermission('product.update'),
  uploadImage.single('image'),
  validate({ params: idParamsSchema, body: productUpdateSchema }),
  controller.update,
);

router.post(
  '/bulk-delete',
  authenticate,
  requirePermission('product.delete'),
  validate({ body: bulkIdsSchema }),
  controller.bulkDelete,
);
router.delete('/:id', authenticate, requirePermission('product.delete'), validate({ params: idParamsSchema }), controller.remove);

router.post('/:id/duplicate', authenticate, requirePermission('product.duplicate'), validate({ params: idParamsSchema }), controller.duplicate);
router.post('/bulk-duplicate', authenticate, requirePermission('product.duplicate'), validate({ body: bulkIdsSchema }), controller.bulkDuplicate);

module.exports = router;

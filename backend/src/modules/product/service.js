const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { Op } = require('sequelize');
const config = require('../../core/config');
const { sequelize } = require('../../core/db');
const { emitChanged } = require('../../core/events');
const redisCache = require('../../core/services/redisCache');
const AppError = require('../../core/utils/AppError');

const SORT_COLUMNS = new Set([
  'ProductID', 'ProductName', 'ProductType', 'Quantity', 'Price', 'CreateDate', 'UpdateDate',
]);
const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function getProductModel() {
  const { Product } = sequelize.models;
  if (!Product) throw new Error('Product model has not been loaded.');
  return Product;
}

function plain(product) {
  return product?.get ? product.get({ plain: true }) : product;
}

function notFound(id) {
  return new AppError('NOT_FOUND', `Không tìm thấy tin có mã ${id}`, 404);
}

function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, '\\$&');
}

function idFromSearch(value) {
  const match = String(value).match(/^(?:TIN|SP)?(\d+)$/i);
  return match ? Number(match[1]) : null;
}

function searchFieldConditions(value, field) {
  const escaped = `%${escapeLike(value)}%`;
  const conditions = {
    name: { ProductName: { [Op.like]: escaped } },
    description: { Description: { [Op.like]: escaped } },
    type: { ProductType: { [Op.like]: escaped } },
  };
  if (field === 'id') {
    const id = idFromSearch(value);
    return id === null ? [] : [{ ProductID: id }];
  }
  if (field !== 'all') return [conditions[field]];

  const all = [conditions.name, conditions.description, conditions.type];
  const id = idFromSearch(value);
  if (id !== null) all.push({ ProductID: id });
  return all;
}

function buildWhere(query) {
  const where = {};
  const and = [];
  if (query.type) where.ProductType = query.type;
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    where.Price = {};
    if (query.minPrice !== undefined) where.Price[Op.gte] = query.minPrice;
    if (query.maxPrice !== undefined) where.Price[Op.lte] = query.maxPrice;
  }

  if (query.q) {
    for (const token of query.q.split(/\s+/).filter(Boolean)) {
      const conditions = searchFieldConditions(token, query.field || 'all');
      if (!conditions.length) return { [Op.and]: [{ ProductID: { [Op.is]: null } }] };
      and.push({ [Op.or]: conditions });
    }
  }
  if (and.length) where[Op.and] = and;
  return where;
}

function imageDiskPath(pathImage) {
  if (typeof pathImage !== 'string' || !pathImage.startsWith('/uploads/products/')) return null;
  const filename = path.basename(pathImage);
  if (!filename || filename !== pathImage.slice('/uploads/products/'.length)) return null;
  return path.resolve(config.uploadDir, 'products', filename);
}

async function removeImageFile(pathImage) {
  const diskPath = imageDiskPath(pathImage);
  if (diskPath) await fsp.unlink(diskPath).catch(() => undefined);
}

async function validateImageFile(file) {
  if (!file) return;
  if (!IMAGE_MIMES.has(file.mimetype)) {
    throw new AppError('VALIDATION_ERROR', 'Định dạng file không được hỗ trợ.', 400, [
      { field: 'image', message: 'Chỉ chấp nhận JPG, PNG hoặc WEBP.' },
    ]);
  }

  const header = await fsp.readFile(file.path, { encoding: null });
  const isJpeg = header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const isPng = header.length >= 8 && header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isWebp = header.length >= 12 && header.subarray(0, 4).toString() === 'RIFF' && header.subarray(8, 12).toString() === 'WEBP';
  const valid = (file.mimetype === 'image/jpeg' && isJpeg)
    || (file.mimetype === 'image/png' && isPng)
    || (file.mimetype === 'image/webp' && isWebp);
  if (!valid) {
    throw new AppError('VALIDATION_ERROR', 'Nội dung file ảnh không hợp lệ.', 400, [
      { field: 'image', message: 'MIME file không khớp với nội dung thực tế.' },
    ]);
  }
}

async function copyImage(pathImage) {
  const source = imageDiskPath(pathImage);
  if (!source || !fs.existsSync(source)) return pathImage || null;
  const extension = path.extname(source).toLowerCase();
  const filename = `${crypto.randomUUID()}${extension}`;
  const target = path.resolve(config.uploadDir, 'products', filename);
  await fsp.copyFile(source, target);
  return `/uploads/products/${filename}`;
}

async function uniqueDuplicateName(Product, originalName, transaction) {
  const base = `${originalName} (Bản sao)`;
  let candidate = base;
  let suffix = 2;
  while (await Product.count({ where: { ProductName: candidate }, transaction })) {
    candidate = `${originalName} (Bản sao ${suffix})`;
    suffix += 1;
  }
  return candidate;
}

async function list(query) {
  return redisCache.getOrSet('products', { kind: 'list', query }, 30, async () => {
    const Product = getProductModel();
    const sortBy = SORT_COLUMNS.has(query.sortBy) ? query.sortBy : 'CreateDate';
    const sortOrder = query.sortOrder === 'asc' ? 'ASC' : 'DESC';
    const { count, rows } = await Product.findAndCountAll({
      where: buildWhere(query),
      order: [[sortBy, sortOrder]],
      offset: (query.page - 1) * query.pageSize,
      limit: query.pageSize,
    });
    return { rows: rows.map(plain), meta: { page: query.page, pageSize: query.pageSize, total: count } };
  });
}

async function listTypes() {
  return redisCache.getOrSet('products', { kind: 'types' }, 60, async () => {
    const Product = getProductModel();
    const rows = await Product.findAll({
      attributes: ['ProductType'],
      group: ['ProductType'],
      order: [['ProductType', 'ASC']],
      raw: true,
    });
    return rows.map((row) => row.ProductType);
  });
}

async function getById(id) {
  const product = await redisCache.getOrSet('products', { kind: 'detail', id: Number(id) }, 30, async () => {
    const row = await getProductModel().findByPk(id);
    return row ? plain(row) : null;
  });
  if (!product) throw notFound(id);
  return product;
}

async function create(data, file, actorId) {
  await validateImageFile(file);
  const Product = getProductModel();
  const product = await Product.create({
    ProductName: data.ProductName,
    PathImage: file ? `/uploads/products/${file.filename}` : data.PathImage || null,
    ProductType: data.ProductType,
    Quantity: data.Quantity,
    Unit: data.Unit,
    Price: data.Price,
    Description: data.Description || null,
  });
  emitChanged({ entity: 'product', action: 'created', ids: [product.ProductID], actorId });
  return plain(product);
}

async function update(id, data, file, actorId) {
  const Product = getProductModel();
  const product = await Product.findByPk(id);
  if (!product) throw notFound(id);
  if (file && data.removeImage) {
    throw new AppError('VALIDATION_ERROR', 'Không thể vừa thay ảnh vừa xóa ảnh.', 400, [
      { field: 'removeImage', message: 'Chọn thay ảnh hoặc xóa ảnh.' },
    ]);
  }
  await validateImageFile(file);
  const oldImage = product.PathImage;
  const values = {};
  for (const field of ['ProductName', 'ProductType', 'Quantity', 'Unit', 'Price', 'Description']) {
    if (data[field] !== undefined) values[field] = data[field];
  }
  if (file) values.PathImage = `/uploads/products/${file.filename}`;
  else if (data.removeImage) values.PathImage = null;
  await product.update(values);
  if ((file || data.removeImage) && oldImage && oldImage !== product.PathImage) await removeImageFile(oldImage);
  await product.reload();
  emitChanged({ entity: 'product', action: 'updated', ids: [id], actorId });
  return plain(product);
}

async function remove(id, actorId) {
  const Product = getProductModel();
  const product = await Product.findByPk(id);
  if (!product) throw notFound(id);
  const oldImage = product.PathImage;
  await product.destroy();
  await removeImageFile(oldImage);
  emitChanged({ entity: 'product', action: 'deleted', ids: [id], actorId });
  return { deleted: 1 };
}

async function bulkDelete(ids, actorId) {
  const Product = getProductModel();
  const transaction = await sequelize.transaction();
  let products;
  try {
    products = await Product.findAll({ where: { ProductID: { [Op.in]: ids } }, transaction });
    const found = new Set(products.map((product) => Number(product.ProductID)));
    const notFoundIds = ids.filter((id) => !found.has(Number(id)));
    await Product.destroy({ where: { ProductID: { [Op.in]: ids } }, transaction });
    await transaction.commit();
    await Promise.all(products.map((product) => removeImageFile(product.PathImage)));
    emitChanged({ entity: 'product', action: 'deleted', ids: products.map((product) => product.ProductID), actorId });
    return { deleted: products.length, notFound: notFoundIds };
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function bulkDuplicate(ids, actorId) {
  const Product = getProductModel();
  const transaction = await sequelize.transaction();
  const newImagePaths = [];
  const created = [];
  try {
    const sources = await Product.findAll({ where: { ProductID: { [Op.in]: ids } }, transaction });
    const byId = new Map(sources.map((source) => [Number(source.ProductID), source]));
    const notFoundIds = ids.filter((id) => !byId.has(Number(id)));
    for (const id of ids) {
      const source = byId.get(Number(id));
      if (!source) continue;
      const copiedImage = await copyImage(source.PathImage);
      if (copiedImage && copiedImage !== source.PathImage) newImagePaths.push(copiedImage);
      const duplicate = await Product.create({
        ProductName: await uniqueDuplicateName(Product, source.ProductName, transaction),
        PathImage: copiedImage,
        ProductType: source.ProductType,
        Quantity: source.Quantity,
        Unit: source.Unit,
        Price: source.Price,
        Description: source.Description,
      }, { transaction });
      created.push(plain(duplicate));
    }
    await transaction.commit();
    emitChanged({ entity: 'product', action: 'created', ids: created.map((product) => product.ProductID), actorId });
    return { products: created, notFound: notFoundIds };
  } catch (error) {
    await transaction.rollback();
    await Promise.all(newImagePaths.map(removeImageFile));
    throw error;
  }
}

async function duplicate(id, actorId) {
  const result = await bulkDuplicate([id], actorId);
  if (!result.products.length) throw notFound(id);
  return result.products[0];
}

module.exports = {
  list,
  listTypes,
  getById,
  create,
  update,
  remove,
  bulkDelete,
  duplicate,
  bulkDuplicate,
  buildWhere,
  validateImageFile,
};

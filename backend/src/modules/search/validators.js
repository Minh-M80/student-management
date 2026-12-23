const { z } = require('zod');

const emptyToUndefined = (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value);

const searchText = z.preprocess(
  (value) => (value === undefined || value === null ? '' : typeof value === 'string' ? value.trim() : value),
  z.string().max(200, 'q không được vượt quá 200 ký tự'),
);

const pageSchema = z.coerce.number().int('page phải là số nguyên').min(1, 'page phải >= 1').max(100000);
const pageSizeSchema = z.coerce
  .number()
  .int('pageSize phải là số nguyên')
  .refine((value) => value === 10 || value === 15, 'pageSize chỉ nhận 10 hoặc 15');
const priceSchema = z.preprocess(emptyToUndefined, z.coerce.number().finite().nonnegative().optional());

const productSearchSchema = z
  .object({
    q: searchText,
    page: pageSchema.default(1),
    pageSize: pageSizeSchema.default(10),
    type: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
    minPrice: priceSchema,
    maxPrice: priceSchema,
    sortBy: z.enum(['Price', 'Quantity', 'CreateDate', 'ProductName']).default('CreateDate'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict()
  .refine(
    (value) => value.minPrice === undefined || value.maxPrice === undefined || value.minPrice <= value.maxPrice,
    { message: 'minPrice không được lớn hơn maxPrice', path: ['minPrice'] },
  );

const globalSearchSchema = z
  .object({
    q: searchText,
    index: z.enum(['all', 'products', 'students', 'courses', 'teachers', 'users', 'classes']).default('all'),
    page: pageSchema.default(1),
    pageSize: z.coerce
      .number()
      .int('pageSize phải là số nguyên')
      .refine((value) => value === 8 || value === 10 || value === 15, 'pageSize chỉ nhận 8, 10 hoặc 15')
      .default(8),
  })
  .strict();

const suggestSchema = z
  .object({
    q: z.preprocess(
      (value) => (value === undefined || value === null ? '' : typeof value === 'string' ? value.trim() : value),
      z.string().max(100, 'q không được vượt quá 100 ký tự'),
    ),
  })
  .strict();

module.exports = {
  productSearchSchema,
  globalSearchSchema,
  suggestSchema,
};

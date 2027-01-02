const { z } = require('zod');

const emptyToUndefined = (value) => {
  if (typeof value === 'string' && value.trim() === '') return undefined;
  return value;
};

const booleanField = z.preprocess((value) => {
  if (value === true || value === false) return value;
  if (typeof value === 'string' && value.toLowerCase() === 'true') return true;
  if (typeof value === 'string' && value.toLowerCase() === 'false') return false;
  return value;
}, z.boolean());

const containsHtmlMarkup = (value) => /<\s*\/?\s*[a-z][^>]*>/i.test(value);

const requiredTrimmedString = (max, message, field) => z.preprocess(
  emptyToUndefined,
  z.string({ required_error: message }).trim().min(1, message).max(max, `${field} không được vượt quá ${max} ký tự`),
).refine((value) => !containsHtmlMarkup(value), {
  message: `${field} không được chứa thẻ HTML`,
});

const optionalTrimmedString = (max, field) => z
  .preprocess(emptyToUndefined, z.string().trim().optional())
  .refine((value) => value === undefined || value.length <= max, {
    message: `${field} không được vượt quá ${max} ký tự`,
  });

const optionalPlainText = (max, field) => optionalTrimmedString(max, field)
  .refine((value) => value === undefined || !containsHtmlMarkup(value), {
    message: `${field} không được chứa thẻ HTML`,
  });

const optionalNumberWithDefault = (fallback, message, integer = false) => z.preprocess(
  (value) => emptyToUndefined(value) ?? fallback,
  z.coerce.number({ required_error: message, invalid_type_error: message }).finite(),
).refine((value) => !integer || Number.isInteger(value), message);

const quantitySchema = optionalNumberWithDefault(0, 'Số lượng phải là số nguyên >= 0', true)
  .refine((value) => value >= 0, 'Số lượng phải >= 0');

const priceSchema = optionalNumberWithDefault(0, 'Giá không hợp lệ')
  .refine((value) => value >= 0, 'Giá phải >= 0')
  .refine((value) => Number.isInteger(value * 100), 'Giá chỉ được có tối đa 2 chữ số thập phân');

const unitSchema = z.preprocess(
  (value) => emptyToUndefined(value) ?? 'tin',
  z.string().trim().min(1, 'Đơn vị không hợp lệ').max(50, 'Đơn vị không được vượt quá 50 ký tự'),
);

const productFields = {
  ProductName: requiredTrimmedString(255, 'Tiêu đề tin không được để trống', 'Tiêu đề'),
  PathImage: optionalTrimmedString(500, 'PathImage'),
  ProductType: requiredTrimmedString(100, 'Danh mục tin không được để trống', 'Danh mục'),
  Quantity: quantitySchema,
  Unit: unitSchema,
  Price: priceSchema,
  Description: optionalPlainText(65535, 'Nội dung tin'),
};

const productCreateSchema = z.object(productFields).strict();

const productUpdateSchema = z.object({
  ...Object.fromEntries(Object.entries(productFields).map(([key, schema]) => [key, schema.optional()])),
  removeImage: booleanField.optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: 'Phải có ít nhất một trường cần cập nhật',
});

const idParamsSchema = z.object({
  id: z.coerce.number().int('id phải là số nguyên').positive('id phải là số dương'),
}).strict();

const bulkIdsSchema = z.object({
  ids: z.array(z.coerce.number().int('ids phải là số nguyên').positive('ids phải là số dương'))
    .min(1, 'ids không được rỗng')
    .max(500, 'ids tối đa 500 phần tử')
    .refine((ids) => new Set(ids).size === ids.length, 'ids không được trùng lặp'),
}).strict();

const sortByValues = [
  'ProductID', 'ProductName', 'ProductType', 'Quantity', 'Price', 'CreateDate', 'UpdateDate',
];

const listQuerySchema = z.object({
  page: z.coerce.number().int('page phải là số nguyên').min(1, 'page phải >= 1').default(1),
  pageSize: z.coerce.number().int('pageSize phải là số nguyên')
    .refine((value) => value === 10 || value === 15, 'pageSize chỉ nhận 10 hoặc 15').default(10),
  sortBy: z.enum(sortByValues, { errorMap: () => ({ message: 'sortBy không hợp lệ' }) }).default('CreateDate'),
  sortOrder: z.enum(['asc', 'desc'], { errorMap: () => ({ message: 'sortOrder chỉ nhận asc hoặc desc' }) }).default('desc'),
  q: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  field: z.preprocess((value) => ({ ProductName: 'name', Description: 'description', ProductID: 'id', ProductType: 'type' }[value] || value), z.enum(['all', 'name', 'description', 'id', 'type'], { errorMap: () => ({ message: 'field không hợp lệ' }) })).default('all'),
  type: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  minPrice: z.coerce.number().finite().nonnegative('minPrice phải >= 0').optional(),
  maxPrice: z.coerce.number().finite().nonnegative('maxPrice phải >= 0').optional(),
}).strict().refine(
  (value) => value.minPrice === undefined || value.maxPrice === undefined || value.minPrice <= value.maxPrice,
  { message: 'minPrice không được lớn hơn maxPrice', path: ['minPrice'] },
);

module.exports = {
  productCreateSchema,
  productUpdateSchema,
  listQuerySchema,
  idParamsSchema,
  bulkIdsSchema,
  sortByValues,
};

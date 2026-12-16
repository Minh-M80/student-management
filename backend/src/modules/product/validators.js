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

const requiredTrimmedString = (max, message, field) => z.preprocess(
  emptyToUndefined,
  z.string({ required_error: message }).trim().min(1, message).max(max, `${field} không được vượt quá ${max} ký tự`),
);

const optionalTrimmedString = (max, field) => z
  .preprocess(emptyToUndefined, z.string().trim().optional())
  .refine((value) => value === undefined || value.length <= max, {
    message: `${field} khÃ´ng Ä‘Æ°á»£c vÆ°á»£t quÃ¡ ${max} kÃ½ tá»±`,
  });

const requiredNumber = (message) => z.preprocess(
  emptyToUndefined,
  z.coerce.number({ required_error: message, invalid_type_error: message }).finite(),
);

const quantitySchema = requiredNumber('Sá»‘ lÆ°á»£ng khÃ´ng há»£p lá»‡')
  .refine((value) => value >= 0, 'Sá»‘ lÆ°á»£ng pháº£i >= 0')
  .refine(Number.isInteger, 'Sá»‘ lÆ°á»£ng pháº£i lÃ  sá»‘ nguyÃªn >= 0');

const priceSchema = requiredNumber('GiÃ¡ khÃ´ng há»£p lá»‡')
  .refine((value) => value >= 0, 'GiÃ¡ pháº£i >= 0')
  .refine((value) => Number.isInteger(value * 100), 'GiÃ¡ chá»‰ Ä‘Æ°á»£c cÃ³ tá»‘i Ä‘a 2 chá»¯ sá»‘ tháº­p phÃ¢n');

const productFields = {
  ProductName: requiredTrimmedString(255, 'TÃªn sáº£n pháº©m khÃ´ng Ä‘Æ°á»£c Ä‘á»ƒ trá»‘ng', 'TÃªn sáº£n pháº©m'),
  PathImage: optionalTrimmedString(500, 'PathImage'),
  ProductType: requiredTrimmedString(100, 'Loáº¡i sáº£n pháº©m khÃ´ng Ä‘Æ°á»£c Ä‘á»ƒ trá»‘ng', 'Loáº¡i sáº£n pháº©m'),
  Quantity: quantitySchema,
  Unit: requiredTrimmedString(50, 'ÄÆ¡n vá»‹ khÃ´ng Ä‘Æ°á»£c Ä‘á»ƒ trá»‘ng', 'ÄÆ¡n vá»‹'),
  Price: priceSchema,
  Description: optionalTrimmedString(65535, 'MÃ´ táº£'),
};

const productCreateSchema = z.object(productFields).strict();

const productUpdateSchema = z.object({
  ...Object.fromEntries(Object.entries(productFields).map(([key, schema]) => [key, schema.optional()])),
  removeImage: booleanField.optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: 'Pháº£i cÃ³ Ã­t nháº¥t má»™t trÆ°á»ng cáº§n cáº­p nháº­t',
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
  page: z.coerce.number().int('page pháº£i lÃ  sá»‘ nguyÃªn').min(1, 'page pháº£i >= 1').default(1),
  pageSize: z.coerce.number().int('pageSize pháº£i lÃ  sá»‘ nguyÃªn')
    .refine((value) => value === 10 || value === 15, 'pageSize chá»‰ nháº­n 10 hoáº·c 15').default(10),
  sortBy: z.enum(sortByValues, { errorMap: () => ({ message: 'sortBy khÃ´ng há»£p lá»‡' }) }).default('CreateDate'),
  sortOrder: z.enum(['asc', 'desc'], { errorMap: () => ({ message: 'sortOrder chá»‰ nháº­n asc hoáº·c desc' }) }).default('desc'),
  q: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  field: z.enum(['all', 'name', 'description', 'id', 'type'], { errorMap: () => ({ message: 'field khÃ´ng há»£p lá»‡' }) }).default('all'),
  type: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  minPrice: z.coerce.number().finite().nonnegative('minPrice pháº£i >= 0').optional(),
  maxPrice: z.coerce.number().finite().nonnegative('maxPrice pháº£i >= 0').optional(),
}).strict().refine(
  (value) => value.minPrice === undefined || value.maxPrice === undefined || value.minPrice <= value.maxPrice,
  { message: 'minPrice khÃ´ng Ä‘Æ°á»£c lá»›n hÆ¡n maxPrice', path: ['minPrice'] },
);

module.exports = {
  productCreateSchema,
  productUpdateSchema,
  listQuerySchema,
  idParamsSchema,
  bulkIdsSchema,
  sortByValues,
};

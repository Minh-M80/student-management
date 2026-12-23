const { z } = require('zod');

const pageSizeSchema = z.coerce
  .number()
  .int()
  .refine((value) => value === 10 || value === 15, 'pageSize chỉ nhận 10 hoặc 15')
  .optional();

const idParamsSchema = z.object({ id: z.coerce.number().int().positive() });

const listClassesQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: pageSizeSchema,
  q: z.string().trim().max(100).optional(),
  sortBy: z.enum(['id', 'classCode', 'className', 'schoolYear', 'createdAt', 'updatedAt']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

const classFields = {
  classCode: z.string().trim().min(1).max(20),
  className: z.string().trim().min(1).max(150),
  homeroomTeacherId: z.coerce.number().int().positive().nullable().optional(),
  schoolYear: z.string().trim().max(20).nullable().optional(),
};

const createClassSchema = z.object({
  classCode: classFields.classCode,
  className: classFields.className,
  homeroomTeacherId: classFields.homeroomTeacherId,
  schoolYear: classFields.schoolYear,
});

const updateClassSchema = z
  .object(classFields)
  .partial()
  .refine((values) => Object.keys(values).length > 0, {
    message: 'Cần cung cấp trường cần cập nhật',
  });

module.exports = {
  createClassSchema,
  idParamsSchema,
  listClassesQuerySchema,
  updateClassSchema,
};

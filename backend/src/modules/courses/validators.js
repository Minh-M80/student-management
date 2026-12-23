const { z } = require('zod');

const pageSizeSchema = z.coerce
  .number()
  .int()
  .refine((value) => value === 10 || value === 15, 'pageSize chỉ nhận 10 hoặc 15')
  .optional();

const idParamsSchema = z.object({ id: z.coerce.number().int().positive() });

const listCoursesQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: pageSizeSchema,
  q: z.string().trim().max(100).optional(),
  sortBy: z.enum(['id', 'courseCode', 'courseName', 'credits', 'teacherId', 'createdAt', 'updatedAt']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

const courseFields = {
  courseCode: z.string().trim().min(1).max(20),
  courseName: z.string().trim().min(1).max(150),
  credits: z.coerce.number().int().min(1).max(255).optional(),
  teacherId: z.coerce.number().int().positive().nullable().optional(),
  description: z.string().trim().max(65535).nullable().optional(),
};

const createCourseSchema = z.object({
  courseCode: courseFields.courseCode,
  courseName: courseFields.courseName,
  credits: courseFields.credits,
  teacherId: courseFields.teacherId,
  description: courseFields.description,
});

const updateCourseSchema = z
  .object(courseFields)
  .partial()
  .refine((values) => Object.keys(values).length > 0, {
    message: 'Cần cung cấp trường cần cập nhật',
  });

module.exports = {
  createCourseSchema,
  idParamsSchema,
  listCoursesQuerySchema,
  updateCourseSchema,
};

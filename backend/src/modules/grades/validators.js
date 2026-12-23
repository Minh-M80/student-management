const { z } = require('zod');

const pageSizeSchema = z.coerce
  .number()
  .int()
  .refine((value) => value === 10 || value === 15, 'pageSize chỉ nhận 10 hoặc 15')
  .optional();

function decimalPlaces(value) {
  const [coefficient, exponentText = '0'] = String(value).toLowerCase().split('e');
  const fractionLength = (coefficient.split('.')[1] || '').length;
  return Math.max(0, fractionLength - Number(exponentText));
}

const idParamsSchema = z.object({ id: z.coerce.number().int().positive() });
const updateGradeParamsSchema = z.object({ enrollmentId: z.coerce.number().int().positive() });

const listGradesQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: pageSizeSchema,
  sortBy: z.enum(['id', 'midtermScore', 'finalScore', 'totalScore', 'updatedAt']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
  courseId: z.coerce.number().int().positive().optional(),
  classId: z.coerce.number().int().positive().optional(),
  semester: z.string().trim().min(1).max(20).optional(),
  studentId: z.coerce.number().int().positive().optional(),
});

const summaryQuerySchema = z.object({
  studentId: z.coerce.number().int().positive().optional(),
  semester: z.string().trim().min(1).max(20).optional(),
});

const numericScoreSchema = z.number()
  .finite('Điểm phải là số hợp lệ')
  .min(0, 'Điểm phải từ 0 đến 10')
  .max(10, 'Điểm phải từ 0 đến 10')
  .refine((value) => decimalPlaces(value) <= 2, 'Điểm chỉ được có tối đa 2 chữ số thập phân');

const scoreSchema = z
  .union([
    numericScoreSchema,
    z
      .string()
      .trim()
      .regex(/^\d+(?:\.\d{1,2})?$/, 'Điểm chỉ được có tối đa 2 chữ số thập phân')
      .transform(Number)
      .pipe(numericScoreSchema),
  ])
  .nullable()
  .optional();

const updateGradeSchema = z
  .object({
    midtermScore: scoreSchema,
    finalScore: scoreSchema,
    note: z.string().trim().max(255).nullable().optional(),
  })
  .refine((values) => Object.keys(values).length > 0, {
    message: 'Cần cung cấp trường cần cập nhật',
  });

const createEnrollmentSchema = z.object({
  studentId: z.coerce.number().int().positive(),
  courseId: z.coerce.number().int().positive(),
  semester: z.string().trim().min(1).max(20),
});

module.exports = {
  createEnrollmentSchema,
  enrollmentIdParamsSchema: idParamsSchema,
  listGradesQuerySchema,
  summaryQuerySchema,
  updateGradeParamsSchema,
  updateGradeSchema,
};

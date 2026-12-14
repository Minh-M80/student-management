const { z } = require('zod');

const idParamsSchema = z.object({ id: z.coerce.number().int().positive() });
const paginationSchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  q: z.string().trim().max(100).optional(),
});
const accountFields = {
  username: z.string().trim().regex(/^[a-z0-9_]{3,50}$/),
  email: z.string().trim().email().max(150),
  password: z.string().min(8).max(72),
  fullName: z.string().trim().min(1).max(150),
  phone: z.string().trim().max(20).nullable().optional(),
};
const teacherFields = {
  teacherCode: z.string().trim().min(1).max(20),
  department: z.string().trim().max(100).nullable().optional(),
  degree: z.string().trim().max(50).nullable().optional(),
  specialization: z.string().trim().max(150).nullable().optional(),
};
const createTeacherSchema = z.object({ ...accountFields, ...teacherFields });
const updateTeacherSchema = z
  .object({
    username: accountFields.username.optional(),
    email: accountFields.email.optional(),
    fullName: accountFields.fullName.optional(),
    phone: accountFields.phone,
    teacherCode: teacherFields.teacherCode.optional(),
    department: teacherFields.department,
    degree: teacherFields.degree,
    specialization: teacherFields.specialization,
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Cần cung cấp trường cần cập nhật' });

module.exports = { idParamsSchema, paginationSchema, createTeacherSchema, updateTeacherSchema };

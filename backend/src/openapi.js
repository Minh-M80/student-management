const config = require('./core/config');

const errorSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean', example: false },
    code: { type: 'string', example: 'UNAUTHORIZED' },
    message: { type: 'string' },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        properties: { field: { type: 'string' }, message: { type: 'string' } },
      },
    },
  },
  required: ['success', 'code', 'message'],
};

const tokenEnvelope = {
  type: 'object',
  properties: {
    success: { type: 'boolean', example: true },
    data: {
      type: 'object',
      properties: {
        accessToken: { type: 'string' },
        refreshToken: { type: 'string' },
        user: { $ref: '#/components/schemas/User' },
      },
      required: ['accessToken', 'refreshToken'],
    },
    message: { type: 'string' },
  },
};

const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'Student Management API',
    version: '1.0.0',
    description:
      'Dùng Authorize để nhập access token trước khi gọi các endpoint yêu cầu đăng nhập.',
  },
  servers: [{ url: 'http://localhost:' + config.port, description: 'Backend local' }],
  tags: [
    { name: 'System', description: 'Trạng thái backend' },
    { name: 'Auth', description: 'Đăng nhập và quản lý phiên' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      Error: errorSchema,
      TokenEnvelope: tokenEnvelope,
      RefreshRequest: {
        type: 'object',
        required: ['refreshToken'],
        properties: { refreshToken: { type: 'string' } },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          username: { type: 'string' },
          fullName: { type: 'string' },
          email: { type: 'string', format: 'email' },
          phone: { type: 'string', nullable: true },
          avatar: { type: 'string', nullable: true },
          role: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              name: { type: 'string' },
              level: { type: 'integer' },
            },
          },
          permissions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                code: { type: 'string', example: 'student.read' },
                scope: { type: 'string', enum: ['own', 'all'] },
              },
              required: ['code', 'scope'],
            },
          },
        },
      },
      RoleInput: {
        type: 'object',
        required: ['code', 'name', 'level'],
        properties: {
          code: { type: 'string', example: 'assistant' },
          name: { type: 'string', example: 'Trợ giảng' },
          description: { type: 'string', nullable: true },
          level: { type: 'integer', minimum: 1 },
        },
      },
      RolePermissionsInput: {
        type: 'object',
        required: ['permissions'],
        properties: {
          permissions: {
            type: 'array',
            items: {
              type: 'object',
              required: ['code', 'scope'],
              properties: {
                code: { type: 'string', example: 'student.read' },
                scope: { type: 'string', enum: ['own', 'all'] },
              },
            },
          },
        },
      },
    },
  },
  paths: {
    '/api/health': {
      get: {
        tags: ['System'],
        summary: 'Kiểm tra backend',
        responses: {
          200: {
            description: 'Backend đang hoạt động',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { success: { type: 'boolean', example: true } },
                },
              },
            },
          },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Đăng nhập',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['username', 'password'],
                properties: {
                  username: { type: 'string', example: 'admin' },
                  password: { type: 'string', format: 'password', example: '123456' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Đăng nhập thành công',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/TokenEnvelope' } } },
          },
          401: {
            description: 'Thông tin đăng nhập không đúng',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
          403: {
            description: 'Tài khoản bị khóa',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
          429: {
            description: 'Vượt giới hạn đăng nhập',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Xoay vòng refresh token',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/RefreshRequest' } },
          },
        },
        responses: {
          200: {
            description: 'Đã cấp token mới',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/TokenEnvelope' } } },
          },
          401: {
            description: 'Refresh token không hợp lệ, hết hạn hoặc đã bị thu hồi',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Thu hồi refresh token',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/RefreshRequest' } },
          },
        },
        responses: {
          200: {
            description: 'Đã đăng xuất',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Lấy hồ sơ và quyền hiện tại',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Thông tin người dùng và quyền',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: { $ref: '#/components/schemas/User' },
                    message: { type: 'string', example: 'OK' },
                  },
                },
              },
            },
          },
          401: {
            description: 'Thiếu hoặc sai access token',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
      put: {
        tags: ['Auth'],
        summary: 'Cập nhật hồ sơ cá nhân',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  fullName: { type: 'string', maxLength: 150 },
                  email: { type: 'string', format: 'email', maxLength: 150 },
                  phone: { type: 'string', maxLength: 20, nullable: true },
                },
                minProperties: 1,
              },
            },
          },
        },
        responses: {
          200: { description: 'Hồ sơ đã được cập nhật' },
          409: {
            description: 'Email đã được tài khoản khác sử dụng',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
    },
    '/api/roles': {
      get: {
        tags: ['RBAC'],
        summary: 'Danh sách role',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'pageSize', schema: { type: 'integer', default: 10, maximum: 100 } },
          { in: 'query', name: 'q', schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Danh sách role có phân trang' } },
      },
      post: {
        tags: ['RBAC'],
        summary: 'Tạo role có level thấp hơn người gọi',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/RoleInput' } },
          },
        },
        responses: {
          201: { description: 'Role đã được tạo' },
          403: { description: 'Level role không thấp hơn người gọi' },
        },
      },
    },
    '/api/roles/{id}': {
      parameters: [
        { in: 'path', name: 'id', required: true, schema: { type: 'integer' } },
      ],
      get: {
        tags: ['RBAC'],
        summary: 'Chi tiết role và quyền',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Thông tin role' }, 404: { description: 'Không tìm thấy role' } },
      },
      put: {
        tags: ['RBAC'],
        summary: 'Cập nhật role có level thấp hơn người gọi',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  code: { type: 'string' },
                  name: { type: 'string' },
                  description: { type: 'string', nullable: true },
                  level: { type: 'integer', minimum: 1 },
                },
                minProperties: 1,
              },
            },
          },
        },
        responses: { 200: { description: 'Role đã cập nhật' }, 403: { description: 'Không đủ cấp bậc' } },
      },
      delete: {
        tags: ['RBAC'],
        summary: 'Xóa role không thuộc hệ thống và không có user',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Role đã xóa' },
          403: { description: 'Không thể xóa role hệ thống hoặc cấp bậc không đủ' },
          409: { description: 'Role đang được gán cho user' },
        },
      },
    },
    '/api/permissions': {
      get: {
        tags: ['RBAC'],
        summary: 'Danh sách quyền nhóm theo resource',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Các quyền có thể gán' } },
      },
    },
    '/api/roles/{id}/permissions': {
      put: {
        tags: ['RBAC'],
        summary: 'Thay toàn bộ quyền của role',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'integer' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/RolePermissionsInput' },
            },
          },
        },
        responses: {
          200: { description: 'Quyền đã được cập nhật' },
          403: { description: 'Không đủ quyền, scope hoặc level' },
        },
      },
    },
    '/api/auth/change-password': {
      put: {
        tags: ['Auth'],
        summary: 'Đổi mật khẩu',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['currentPassword', 'newPassword'],
                properties: {
                  currentPassword: { type: 'string', format: 'password' },
                  newPassword: { type: 'string', format: 'password', minLength: 8 },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Đổi mật khẩu thành công',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          401: {
            description: 'Access token hoặc mật khẩu hiện tại không hợp lệ',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
    },
  },
};

module.exports = openapi;

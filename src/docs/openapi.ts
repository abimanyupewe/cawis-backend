export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'CAWIS Backend API',
    version: '1.0.0',
    description:
      'Auth dan Cloud Sync API untuk aplikasi personal finance local-first CAWIS. Semua response memakai envelope data/meta atau error.',
  },
  servers: [{ url: '/', description: 'Origin saat ini' }],
  tags: [
    { name: 'Health', description: 'Status service' },
    { name: 'Auth', description: 'Registrasi, login, refresh, dan logout' },
    { name: 'Users', description: 'Profil pengguna' },
    { name: 'Sync', description: 'Cloud Sync push dan pull' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Health check',
        description: 'Endpoint publik untuk memeriksa apakah function berjalan.',
        responses: {
          '200': {
            description: 'Service OK',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/HealthResponse' },
              },
            },
          },
        },
      },
    },
    '/api/v1/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Registrasi pengguna',
        description: 'Email dinormalisasi ke lowercase. Email duplikat menghasilkan 409 CONFLICT.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/AuthCredentials' },
            },
          },
        },
        responses: {
          '201': {
            description: 'User dibuat dan session diterbitkan',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/AuthSessionResponse' },
              },
            },
          },
          '400': {
            description: 'Payload tidak valid',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
          },
          '409': {
            description: 'Email sudah terdaftar',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
          },
        },
      },
    },
    '/api/v1/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Login',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/AuthCredentials' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Login berhasil',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/AuthSessionResponse' },
              },
            },
          },
          '400': {
            description: 'Payload tidak valid',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
          },
          '401': {
            description: 'Email atau password salah',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
          },
        },
      },
    },
    '/api/v1/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotasi refresh token',
        description:
          'Refresh token lama di-revoke dan token baru dibuat. Reuse token lama atau token expired menghasilkan 401.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/RefreshTokenRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Session baru',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/AuthSessionResponse' },
              },
            },
          },
          '400': {
            description: 'Payload tidak valid',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
          },
          '401': {
            description: 'Refresh token invalid atau sudah dipakai',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
          },
        },
      },
    },
    '/api/v1/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Logout',
        description: 'Revoke refresh token. Bersifat idempoten meskipun token sudah tidak ada.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/RefreshTokenRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Logout berhasil',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/LogoutResponse' },
              },
            },
          },
          '400': {
            description: 'Payload tidak valid',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
          },
        },
      },
    },
    '/api/v1/users/me': {
      get: {
        tags: ['Users'],
        summary: 'Profil pengguna saat ini',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Profil pengguna',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/UserResponse' },
              },
            },
          },
          '401': {
            description: 'Token tidak ada atau invalid',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
          },
        },
      },
    },
    '/api/v1/sync/push': {
      post: {
        tags: ['Sync'],
        summary: 'Push batch perubahan',
        description:
          'Memproses 1 sampai 100 operasi dalam satu transaksi. Konflik revision dan rejected dikembalikan sebagai hasil per operasi. Header Idempotency-Key wajib.',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'Idempotency-Key',
            in: 'header',
            required: true,
            description: 'Key unik per request, maksimal 255 karakter.',
            schema: { type: 'string', maxLength: 255 },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/SyncPushRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Hasil batch',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/SyncPushResponse' },
              },
            },
          },
          '400': {
            description: 'Payload atau header tidak valid',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
          },
          '401': {
            description: 'Token tidak ada atau invalid',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
          },
          '409': {
            description: 'Idempotency-Key dipakai dengan payload berbeda',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
          },
        },
      },
    },
    '/api/v1/sync/changes': {
      get: {
        tags: ['Sync'],
        summary: 'Pull perubahan incremental',
        description:
          'Mengembalikan perubahan setelah cursor. Payload upsert adalah state entity terkini; delete memiliki payload null.',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'cursor',
            in: 'query',
            required: false,
            description: 'Cursor opaque dari response sebelumnya.',
            schema: { type: 'string' },
          },
          {
            name: 'limit',
            in: 'query',
            required: false,
            description: 'Jumlah maksimal perubahan per halaman.',
            schema: { type: 'integer', minimum: 1, maximum: 500, default: 100 },
          },
        ],
        responses: {
          '200': {
            description: 'Halaman perubahan',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/SyncPullResponse' },
              },
            },
          },
          '400': {
            description: 'Cursor atau limit tidak valid',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
          },
          '401': {
            description: 'Token tidak ada atau invalid',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
          },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      User: {
        type: 'object',
        required: ['id', 'email'],
        properties: {
          id: { type: 'string', format: 'uuid' },
          email: { type: 'string', format: 'email', nullable: true },
        },
      },
      AuthCredentials: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email', maxLength: 320 },
          password: { type: 'string', minLength: 8, maxLength: 128 },
        },
      },
      RefreshTokenRequest: {
        type: 'object',
        required: ['refresh_token'],
        properties: {
          refresh_token: { type: 'string', minLength: 1, maxLength: 512 },
        },
      },
      AuthSession: {
        type: 'object',
        required: ['user', 'access_token', 'refresh_token', 'token_type', 'expires_in'],
        properties: {
          user: { $ref: '#/components/schemas/User' },
          access_token: { type: 'string' },
          refresh_token: { type: 'string' },
          token_type: { type: 'string', example: 'Bearer' },
          expires_in: { type: 'integer', example: 900 },
        },
      },
      Meta: {
        type: 'object',
        required: ['request_id'],
        properties: {
          request_id: { type: 'string', example: 'req_...' },
        },
      },
      HealthResponse: {
        type: 'object',
        required: ['data', 'meta'],
        properties: {
          data: {
            type: 'object',
            required: ['status'],
            properties: { status: { type: 'string', example: 'ok' } },
          },
          meta: { $ref: '#/components/schemas/Meta' },
        },
      },
      AuthSessionResponse: {
        type: 'object',
        required: ['data', 'meta'],
        properties: {
          data: { $ref: '#/components/schemas/AuthSession' },
          meta: { $ref: '#/components/schemas/Meta' },
        },
      },
      UserResponse: {
        type: 'object',
        required: ['data', 'meta'],
        properties: {
          data: { $ref: '#/components/schemas/User' },
          meta: { $ref: '#/components/schemas/Meta' },
        },
      },
      LogoutResponse: {
        type: 'object',
        required: ['data', 'meta'],
        properties: {
          data: {
            type: 'object',
            required: ['success'],
            properties: { success: { type: 'boolean', example: true } },
          },
          meta: { $ref: '#/components/schemas/Meta' },
        },
      },
      Error: {
        type: 'object',
        required: ['code', 'message', 'request_id'],
        properties: {
          code: {
            type: 'string',
            enum: [
              'UNAUTHENTICATED',
              'FORBIDDEN',
              'VALIDATION_ERROR',
              'RESOURCE_NOT_FOUND',
              'CONFLICT',
              'IDEMPOTENCY_KEY_REUSED',
              'RATE_LIMITED',
              'INTERNAL_ERROR',
            ],
          },
          message: { type: 'string' },
          request_id: { type: 'string' },
          details: { type: 'array', items: { type: 'object' } },
        },
      },
      ErrorEnvelope: {
        type: 'object',
        required: ['error'],
        properties: {
          error: { $ref: '#/components/schemas/Error' },
        },
      },
      SyncOperation: {
        type: 'object',
        required: ['operation_id', 'entity_type', 'entity_id', 'operation', 'base_revision'],
        properties: {
          operation_id: { type: 'string', format: 'uuid' },
          entity_type: {
            type: 'string',
            enum: [
              'account',
              'category',
              'transfer_group',
              'transaction',
              'pocket',
              'pocket_transaction',
              'budget',
              'financial_goal',
              'goal_contribution',
            ],
          },
          entity_id: { type: 'string', format: 'uuid' },
          operation: { type: 'string', enum: ['upsert', 'create', 'update', 'delete'] },
          base_revision: { type: 'integer', minimum: 0, default: 0 },
          payload: {
            type: 'object',
            nullable: true,
            description: 'Payload entity sesuai entity_type. Wajib untuk create/update/upsert; boleh null untuk delete.',
            additionalProperties: true,
          },
        },
      },
      SyncPushRequest: {
        type: 'object',
        required: ['schema_version', 'operations'],
        properties: {
          schema_version: { type: 'integer', enum: [1] },
          operations: {
            type: 'array',
            minItems: 1,
            maxItems: 100,
            items: { $ref: '#/components/schemas/SyncOperation' },
          },
        },
      },
      SyncOperationResult: {
        type: 'object',
        required: ['operation_id', 'status'],
        properties: {
          operation_id: { type: 'string', format: 'uuid' },
          status: { type: 'string', enum: ['applied', 'conflict', 'rejected'] },
          revision: { type: 'integer' },
          current_revision: { type: 'integer' },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
            },
          },
        },
      },
      SyncPushResponse: {
        type: 'object',
        required: ['data', 'meta'],
        properties: {
          data: {
            type: 'object',
            required: ['results'],
            properties: {
              results: {
                type: 'array',
                items: { $ref: '#/components/schemas/SyncOperationResult' },
              },
            },
          },
          meta: { $ref: '#/components/schemas/Meta' },
        },
      },
      SyncChange: {
        type: 'object',
        required: ['sequence', 'entity_type', 'entity_id', 'operation', 'revision', 'changed_at'],
        properties: {
          sequence: { type: 'integer' },
          entity_type: { type: 'string' },
          entity_id: { type: 'string', format: 'uuid' },
          operation: { type: 'string', enum: ['upsert', 'delete'] },
          revision: { type: 'integer' },
          payload: {
            type: 'object',
            nullable: true,
            additionalProperties: true,
          },
          changed_at: { type: 'string', format: 'date-time' },
        },
      },
      SyncPullResponse: {
        type: 'object',
        required: ['data', 'meta'],
        properties: {
          data: {
            type: 'object',
            required: ['changes', 'next_cursor', 'has_more'],
            properties: {
              changes: {
                type: 'array',
                items: { $ref: '#/components/schemas/SyncChange' },
              },
              next_cursor: { type: 'string', nullable: true },
              has_more: { type: 'boolean' },
            },
          },
          meta: { $ref: '#/components/schemas/Meta' },
        },
      },
    },
  },
}

import { z } from 'zod';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { dateTime, emailLanguageHeader, errorResponse, json, ok } from '../../docs/common.js';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from './auth.schemas.js';
import { REFRESH_COOKIE } from './tokens.js';

// поля з publicUserSelect в auth.service.ts: перелік явний, тож нова колонка User сюди сама не потрапить.
// Дати в JSON приходять ISO-рядками, тому z.iso.datetime(), а не z.date()
export const userSchema = z
  .object({
    id: z.uuid(),
    email: z.email().meta({ example: 'user@example.com' }),
    name: z.string().nullable().meta({ example: 'John Doe' }),
    avatarUrl: z.string().nullable(),
    emailVerifiedAt: dateTime.nullable(),
    baseCurrency: z.string().meta({ example: 'UAH' }),
    defaultAccountId: z.uuid().nullable(),
    isDemo: z.boolean().meta({ description: 'Спільний демо-юзер', example: false }),
    createdAt: dateTime,
    updatedAt: dateTime,
  })
  .meta({ id: 'User' });

const accessToken = z.string().meta({
  description: 'JWT для заголовка Authorization: Bearer <token>',
  example: 'eyJhbGciOiJIUzI1NiJ9...',
});

export const authResultSchema = z
  .object({ user: userSchema, accessToken })
  .meta({ id: 'AuthResult' });

export const refreshResultSchema = z.object({ accessToken });

const setRefreshCookie = z.object({
  'Set-Cookie': z.string().meta({
    description: `${REFRESH_COOKIE}=<token>; HttpOnly; SameSite=Strict; Path=/api/auth`,
  }),
});

export const authPaths: ZodOpenApiPathsObject = {
  '/auth/register': {
    post: {
      tags: ['Auth'],
      summary: 'Реєстрація',
      description:
        'Створює юзера з дефолтними категоріями, надсилає лист для підтвердження email і одразу логінить. ' +
        'Мова категорій і листа — з Accept-Language: uk/ru → українська, інша → англійська. ' +
        'Ліміт: 10 запитів на годину з одного IP.',
      security: [], // публічний
      requestParams: { header: emailLanguageHeader },
      requestBody: { content: json(registerSchema) },
      responses: {
        '201': {
          description: 'Created',
          headers: setRefreshCookie,
          content: json(ok(authResultSchema)),
        },
        '400': errorResponse('Validation error', 'VALIDATION_ERROR'),
        '409': errorResponse('User with this email already exists', 'EMAIL_TAKEN'),
        '429': errorResponse('Too many attempts', 'TOO_MANY_REQUESTS'),
      },
    },
  },

  '/auth/login': {
    post: {
      tags: ['Auth'],
      summary: 'Логін',
      description: 'Ліміт: 10 невдалих спроб за 15 хвилин з одного IP (успішні не рахуються).',
      security: [],
      requestBody: { content: json(loginSchema) },
      responses: {
        '200': {
          description: 'OK',
          headers: setRefreshCookie,
          content: json(ok(authResultSchema)),
        },
        '400': errorResponse('Validation error', 'VALIDATION_ERROR'),
        '401': errorResponse('Invalid email or password', 'INVALID_CREDENTIALS'),
        '403': errorResponse('User is blocked', 'USER_BLOCKED'),
        '429': errorResponse('Too many attempts', 'TOO_MANY_REQUESTS'),
      },
    },
  },

  '/auth/demo': {
    post: {
      tags: ['Auth'],
      summary: 'Увійти як демо-юзер',
      description:
        'Без тіла запиту. Демо-юзер спільний для всіх, його дані скидаються щодня і при старті сервера. ' +
        'Не може змінювати email і пароль, надсилати, приймати й відхиляти запрошення (DEMO_RESTRICTED). ' +
        'Ліміт: 20 запитів на годину з одного IP.',
      security: [],
      responses: {
        '200': {
          description: 'OK',
          headers: setRefreshCookie,
          content: json(ok(authResultSchema)),
        },
        '404': errorResponse('Demo is not available', 'DEMO_UNAVAILABLE'),
        '429': errorResponse('Too many attempts', 'TOO_MANY_REQUESTS'),
      },
    },
  },

  '/auth/refresh': {
    post: {
      tags: ['Auth'],
      summary: 'Оновити access token',
      description:
        'Бере refresh token з cookie, видає новий access token і ротує cookie. ' +
        'Паралельний запит протягом 10 с після ротації отримує тільки access token, без нової cookie. ' +
        'Якщо старий токен прийде пізніше, сесію буде відкликано.',
      security: [{ refreshCookie: [] }],
      responses: {
        '200': {
          description: 'OK',
          headers: setRefreshCookie,
          content: json(ok(refreshResultSchema)),
        },
        '401': errorResponse('Invalid or expired refresh token', 'UNAUTHORIZED'),
      },
    },
  },

  '/auth/logout': {
    post: {
      tags: ['Auth'],
      summary: 'Вийти',
      description: 'Відкликає сесію з cookie і видаляє cookie. Завжди 204, навіть без cookie.',
      security: [{ refreshCookie: [] }, {}], // {} означає «можна і без cookie»
      responses: {
        '204': { description: 'Logged out' },
      },
    },
  },

  '/auth/me': {
    get: {
      tags: ['Auth'],
      summary: 'Поточний юзер',
      // security не вказуємо: береться глобальний bearerAuth з openapi.ts
      responses: {
        '200': { description: 'OK', content: json(ok(userSchema)) },
        '401': errorResponse('Missing/invalid access token or session revoked', 'UNAUTHORIZED'),
        '404': errorResponse('User not found', 'USER_NOT_FOUND'),
      },
    },
  },

  '/auth/verify-email': {
    post: {
      tags: ['Auth'],
      summary: 'Підтвердити email',
      description:
        'Токен з посилання в листі. Публічний: посилання можуть відкрити там, де ніхто не залогінений. ' +
        'Залогінений фронт після цього перезапитує /auth/me, щоб побачити emailVerifiedAt.',
      security: [],
      requestBody: { content: json(verifyEmailSchema) },
      responses: {
        '204': { description: 'Email verified' },
        '400': errorResponse(
          'Validation error or invalid/expired link',
          'VALIDATION_ERROR',
          'INVALID_VERIFICATION_LINK',
        ),
      },
    },
  },

  '/auth/verify-email/resend': {
    post: {
      tags: ['Auth'],
      summary: 'Надіслати лист підтвердження ще раз',
      description: 'Ліміт: 3 успішні запити на годину для одного юзера.',
      requestParams: { header: emailLanguageHeader },
      responses: {
        '204': { description: 'Email sent' },
        '400': errorResponse('Email is already verified', 'EMAIL_ALREADY_VERIFIED'),
        '401': errorResponse('Unauthorized', 'UNAUTHORIZED'),
        '429': errorResponse('Too many attempts', 'TOO_MANY_REQUESTS'),
        '503': errorResponse('Failed to send email', 'EMAIL_SEND_FAILED'),
      },
    },
  },

  '/auth/forgot-password': {
    post: {
      tags: ['Auth'],
      summary: 'Запит на скидання пароля',
      description:
        'Завжди 204, зареєстрований email чи ні, щоб не можна було перевірити існування акаунта. ' +
        'Ліміти: 10 на годину з IP і 3 на годину на один email.',
      security: [],
      requestParams: { header: emailLanguageHeader },
      requestBody: { content: json(forgotPasswordSchema) },
      responses: {
        '204': { description: 'If the email is registered, a link was sent' },
        '400': errorResponse('Validation error', 'VALIDATION_ERROR'),
        '429': errorResponse('Too many attempts', 'TOO_MANY_REQUESTS'),
      },
    },
  },

  '/auth/reset-password': {
    post: {
      tags: ['Auth'],
      summary: 'Встановити новий пароль',
      description:
        'Відкликає всі сесії юзера і видаляє refresh cookie. Автологіну немає, далі потрібен /auth/login.',
      security: [],
      requestBody: { content: json(resetPasswordSchema) },
      responses: {
        '204': { description: 'Password changed' },
        '400': errorResponse(
          'Validation error or invalid/expired link',
          'VALIDATION_ERROR',
          'INVALID_RESET_LINK',
        ),
      },
    },
  },
};

// src/config/env.ts
import 'dotenv/config';
import { z } from 'zod';
import { APP_NAME } from './constants.js';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  // База даних
  DATABASE_URL: z.url(),

  // Авторизація
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(30),
  SESSION_MAX_DAYS: z.coerce.number().int().positive().default(90),
  INVITATION_TTL_DAYS: z.coerce.number().int().positive().default(7),

  //   // CORS / фронтенд
  // Адреси фронта і бекенда (з протоколом і портом)
  FRONTEND_DOMAIN: z
    .url()
    .default('http://localhost:5173')
    .transform((u) => new URL(u).origin),
  BACKEND_DOMAIN: z
    .url()
    .default('http://localhost:4000')
    .transform((u) => new URL(u).origin),
  // Скільки reverse proxy стоїть перед застосунком (балансувальник хостингу, nginx, Cloudflare).
  // Express бере req.ip і req.protocol із X-Forwarded-*, яке дописали саме ці проксі.
  // 0 — проксі немає (локально), заголовки ігноруються. Більше, ніж є насправді, — клієнт зможе підробити свій IP
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),

  //   // Опціональні сервіси
  //   REDIS_URL: z.string().url().optional(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  // Swagger UI (/docs) і спека (/openapi.json): true/false, 1/0, yes/no.
  // Не задано — увімкнені всюди, крім production (див. app.ts)
  API_DOCS: z.stringbool().optional(),
  // Демо-юзер: вхід через POST /auth/demo і щоденне скидання його даних
  DEMO_ENABLED: z.stringbool().default(false),
  // Пошта через HTTP API Brevo. Ключ: Brevo → SMTP & API → API Keys, починається з xkeysib-
  // (SMTP key, xsmtpsib-, тут не підійде). Не задано — листи не надсилаються, а пишуться в лог
  BREVO_API_KEY: z.string().optional(),
  // Відправник має бути підтверджений у Brevo (Senders або автентифікований домен), інакше Brevo відхилить лист
  EMAIL_FROM: z.email().default('no-reply@example.com'),
  EMAIL_FROM_NAME: z.string().default(APP_NAME),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Невалідні змінні оточення:', z.flattenError(parsed.error).fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export type Env = z.infer<typeof envSchema>;

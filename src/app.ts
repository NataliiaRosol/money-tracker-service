import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { apiRouter } from './routes/index.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { notFoundHandler } from './middlewares/notFoundHandler.js';
import { language } from './middlewares/language.js';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import swaggerUi from 'swagger-ui-express';
import { openApiDocument } from './docs/openapi.js';
import { pinoHttp } from 'pino-http';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { logger } from './lib/logger.js';

const uuidSchema = z.uuid();

// id запиту з X-Request-Id приймаємо, щоб зв'язати логи клієнта з нашими, але лише якщо це UUID.
// Заголовок задає клієнт, а id іде і в кожен рядок логу, і назад у відповідь: довгий рядок роздув би логи,
// чужий формат заважав би їх шукати, а масив (тип заголовка це дозволяє) став би масивом у логах
// і кількома X-Request-Id у відповіді. Тож усе, що не UUID, замінюємо своїм
function requestId(header: string | string[] | undefined) {
  return typeof header === 'string' && uuidSchema.safeParse(header).success ? header : randomUUID();
}

export function createApp() {
  const app = express();
  // за проксі з'єднання приходить від нього, і без цього req.ip у всіх однаковий — IP проксі:
  // rate limit по IP стає одним спільним лічильником на всіх, а в сесії пишеться адреса проксі.
  // Тут точна кількість проксі, а не true: з true клієнт підставить будь-який IP у X-Forwarded-For
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = requestId(req.headers['x-request-id']);
        res.setHeader('X-Request-Id', id); // фронт зможе показати id при помилці
        return id;
      },
      customLogLevel: (_req, res, err) =>
        err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      customProps: (req) => ({ userId: req.userId }), // з'явиться після requireAuth
      autoLogging: { ignore: (req) => req.url?.startsWith('/docs') || req.url === '/api/health' },
    }),
  );
  // заголовки безпеки (HSTS, nosniff, CSP, заборона iframe...) і без X-Powered-By.
  // Стоїть до всіх роутів, щоб їх отримали всі відповіді, зокрема 404 і помилки
  app.use(helmet());
  app.use(
    cors({
      origin: env.FRONTEND_DOMAIN,
      credentials: true,
      // фронт на іншому origin: без цього браузер не дасть JS прочитати X-Request-Id з відповіді
      exposedHeaders: ['X-Request-Id'],
    }),
  );
  app.use(cookieParser());
  app.use(express.json());
  app.use(language); // req.language from Accept-Language, for emails
  // документація потрібна розробникам, а не користувачам: у production вона за замовчуванням вимкнена,
  // щоб не віддавати всім готову карту API. API_DOCS=true вмикає її там (напр., на staging).
  // Вимкнена — обидва шляхи отримують звичайний 404 від notFoundHandler
  const docsEnabled = env.API_DOCS ?? env.NODE_ENV !== 'production';
  if (docsEnabled) {
    app.get('/openapi.json', (_req, res) => res.json(openApiDocument));
    app.use(
      '/docs',
      swaggerUi.serve,
      swaggerUi.setup(openApiDocument, {
        swaggerOptions: { persistAuthorization: true }, // токен не зникає після перезавантаження
      }),
    );
  }
  app.use('/api', apiRouter);
  app.use(notFoundHandler); // 404
  app.use(errorHandler); // завжди останній

  return app;
}

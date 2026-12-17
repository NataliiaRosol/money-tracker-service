import cors from 'cors';
import express from 'express';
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
import { logger } from './lib/logger.js';

export function createApp() {
  const app = express();
  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = (req.headers['x-request-id'] as string) ?? randomUUID();
        res.setHeader('X-Request-Id', id); // фронт зможе показати id при помилці
        return id;
      },
      customLogLevel: (_req, res, err) =>
        err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      customProps: (req) => ({ userId: req.userId }), // з'явиться після requireAuth
      autoLogging: { ignore: (req) => req.url?.startsWith('/docs') || req.url === '/api/health' },
    }),
  );
  app.use(
    cors({
      origin: env.FRONTEND_DOMAIN,
      credentials: true,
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

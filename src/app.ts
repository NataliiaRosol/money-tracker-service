import cors from "cors";
import express from "express";
import { apiRouter } from "./routes/index.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import { notFoundHandler } from "./middlewares/notFoundHandler.js";
import { language } from "./middlewares/language.js";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import swaggerUi from 'swagger-ui-express';
import { openApiDocument } from './docs/openapi.js';


export function createApp() {
    const app = express();
    app.use(cors({
        origin: env.FRONTEND_DOMAIN,
        credentials: true,
    }));
    app.use(cookieParser());
    // app.use(pinoHttp({ logger }));
    app.use(express.json());
    app.use(language);         // req.language from Accept-Language, for emails
    app.get('/openapi.json', (_req, res) => res.json(openApiDocument));
    app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument, {
        swaggerOptions: { persistAuthorization: true }, // токен не зникає після перезавантаження
    }));
    app.use('/api', apiRouter);
    app.use(notFoundHandler);  // 404
    app.use(errorHandler);     // завжди останній


    return app;
}
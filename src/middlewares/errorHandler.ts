import type { ErrorRequestHandler } from 'express';
import { ZodError, z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';
import { AppError } from '../errors/AppError.js';

function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;

  if (err instanceof ZodError) {
    return new AppError(400, 'Validation failed', 'VALIDATION_ERROR', z.flattenError(err));
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') return new AppError(409, 'Already exists', 'CONFLICT'); // unique
    if (err.code === 'P2025') return new AppError(404, 'Not found', 'NOT_FOUND'); // запис не знайдено
    if (err.code === 'P2003') return new AppError(400, 'Invalid reference', 'FK_ERROR'); // foreign key
  }

  // невалідний JSON у body (помилка від express.json())
  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    err.type === 'entity.parse.failed'
  ) {
    return new AppError(400, 'Invalid JSON', 'INVALID_JSON');
  }

  // інші 4xx від express.json(): 413 entity.too.large (тіло > 100kb), 415 charset.unsupported,
  // 400 request.aborted... Це помилки клієнта, тож віддаємо їхній status, а не 500
  if (
    err instanceof Error &&
    'status' in err &&
    typeof err.status === 'number' &&
    err.status >= 400 &&
    err.status < 500
  ) {
    const code = err.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'BAD_REQUEST';
    return new AppError(err.status, err.message, code);
  }

  return new AppError(500, 'Internal server error', 'INTERNAL');
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const appErr = toAppError(err);
  if (appErr.statusCode >= 500) req.log.error({ err }, 'Unhandled error');

  res.status(appErr.statusCode).json({
    success: false,
    error: { code: appErr.code, message: appErr.message, details: appErr.details },
  });
};

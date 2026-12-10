import type { ErrorCode } from './errorCodes.js';

export class AppError extends Error {
    statusCode: number;
    code: ErrorCode;
    details?: unknown;

    constructor(statusCode: number, message: string, code: ErrorCode, details?: unknown) {
        super(message);
        this.name = 'AppError';
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
    }

    // the status-based code is only a fallback: pass a specific one from errorCodes.ts
    // whenever the client needs to tell this error apart from others with the same status
    static notFound(msg = 'Not found', code: ErrorCode = 'NOT_FOUND') { return new AppError(404, msg, code); }
    static badRequest(msg: string, code: ErrorCode = 'BAD_REQUEST', details?: unknown) { return new AppError(400, msg, code, details); }
    static conflict(msg: string, code: ErrorCode = 'CONFLICT') { return new AppError(409, msg, code); }
    static unauthorized(msg = 'Unauthorized', code: ErrorCode = 'UNAUTHORIZED') { return new AppError(401, msg, code); }
    static forbidden(msg = 'Forbidden', code: ErrorCode = 'FORBIDDEN') { return new AppError(403, msg, code); }
    static tooManyRequests(msg = 'Too many requests', code: ErrorCode = 'TOO_MANY_REQUESTS') { return new AppError(429, msg, code); }
    static serviceUnavailable(msg = 'Service unavailable', code: ErrorCode = 'SERVICE_UNAVAILABLE') { return new AppError(503, msg, code); }
}

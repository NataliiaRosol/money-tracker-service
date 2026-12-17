import { z } from 'zod';
import { ERROR_CODES, type ErrorCode } from '../errors/errorCodes.js';
import { UKRAINIAN_FOR } from '../lib/i18n.js';

const errorSchema = (codes: readonly [ErrorCode, ...ErrorCode[]]) =>
  z.object({
    success: z.literal(false),
    error: z.object({
      code: z.enum(codes).meta({ description: 'Show the user a text by this code, not `message`' }),
      message: z.string().meta({ description: 'English, for developers only' }),
      details: z.unknown().optional(),
    }),
  });

// every code the API can return
export const errorResponseSchema = errorSchema(ERROR_CODES).meta({ id: 'ErrorResponse' }); // id → потрапить у components/schemas

export const ok = <T extends z.ZodType>(data: T) => z.object({ success: z.literal(true), data });

export const paginationMetaSchema = z
  .object({
    page: z.number().int().meta({ example: 1 }),
    limit: z.number().int().meta({ example: 20 }),
    total: z
      .number()
      .int()
      .meta({ description: 'Rows matching the filters, on all pages', example: 57 }),
    totalPages: z.number().int().meta({ example: 3 }),
  })
  .meta({ id: 'PaginationMeta' });

// a page of a list: meta lies next to data, not inside it (see sendPage)
export const paginated = <T extends z.ZodType>(item: T) =>
  z.object({ success: z.literal(true), data: z.array(item), meta: paginationMetaSchema });

export const json = (schema: z.ZodType) => ({ 'application/json': { schema } });

// дата-час у відповідях (Prisma DateTime → ISO-рядок у JSON).
// example потрібен, бо без нього Swagger генерує випадковий рядок під pattern від Zod
export const dateTime = z.iso.datetime().meta({ example: '2026-11-16T10:00:00.000Z' });

// errorResponse('Invalid email or password', 'INVALID_CREDENTIALS') → відповідь, де code — лише перелічені коди.
// Без кодів — загальна ErrorResponse з усіма кодами
export const errorResponse = (description: string, ...codes: ErrorCode[]) => ({
  description,
  content: json(
    codes.length > 0 ? errorSchema(codes as [ErrorCode, ...ErrorCode[]]) : errorResponseSchema,
  ),
});

// every route behind requireAuth can answer 401
export const unauthorized = errorResponse(
  'Missing/invalid access token or session revoked',
  'UNAUTHORIZED',
);

// for routes that send an email: requestParams: { header: emailLanguageHeader }.
// Documented as a plain string: the browser's full value ("en-US,en;q=0.9") is valid too
export const emailLanguageHeader = z.object({
  'accept-language': z
    .string()
    .optional()
    .meta({
      description:
        `Мова листа за першою мовою користувача: ${UKRAINIAN_FOR.join(', ')} → українська, ` +
        `будь-яка інша або відсутня → англійська. Фронт шле мову з localStorage, без неї спрацює значення браузера`,
      example: 'en',
    }),
});

// Prisma Decimal іде в JSON рядком (щоб не втратити точність на float)
export const decimal = z.string().meta({ description: 'Decimal as a string', example: '1500.5' });

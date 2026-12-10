import { z } from 'zod';

export const errorResponseSchema = z.object({
    success: z.literal(false),
    error: z.object({
        code: z.string().meta({ example: 'VALIDATION_ERROR' }),
        message: z.string(),
        details: z.unknown().optional(),
    }),
}).meta({ id: 'ErrorResponse' }); // id → потрапить у components/schemas

export const ok = <T extends z.ZodType>(data: T) =>
    z.object({ success: z.literal(true), data });

export const json = (schema: z.ZodType) => ({ 'application/json': { schema } });

// дата-час у відповідях (Prisma DateTime → ISO-рядок у JSON).
// example потрібен, бо без нього Swagger генерує випадковий рядок під pattern від Zod
export const dateTime = z.iso.datetime().meta({ example: '2026-11-16T10:00:00.000Z' });

// errorResponse('Invalid email or password') → опис відповіді у форматі ErrorResponse
export const errorResponse = (description: string) => ({
    description,
    content: json(errorResponseSchema),
});

// every route behind requireAuth can answer 401
export const unauthorized = errorResponse('Missing/invalid access token or session revoked');

// Prisma Decimal іде в JSON рядком (щоб не втратити точність на float)
export const decimal = z.string().meta({ description: 'Decimal as a string', example: '1500.5' });

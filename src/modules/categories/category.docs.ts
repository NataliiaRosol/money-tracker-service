import { z } from 'zod';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { CategoryType } from '../../generated/prisma/enums.js';
import { dateTime, errorResponse, json, ok, unauthorized } from '../../docs/common.js';
import { CATEGORY_ICONS } from './category.icons.js';
import {
    categoryIdParamsSchema,
    createCategorySchema,
    listCategoriesQuerySchema,
    updateCategorySchema,
} from './category.schema.js';

export const categorySchema = z
    .object({
        id: z.uuid(),
        userId: z.uuid(),
        name: z.string().meta({ example: 'Продукти' }),
        type: z.enum(CategoryType),
        // через API потрапляють тільки іконки зі списку, дефолтні теж з нього
        icon: z.enum(CATEGORY_ICONS).nullable(),
        color: z.string().meta({ example: '#22c55e' }).nullable(),
        isDefault: z.boolean().meta({ description: 'Created automatically on registration' }),
        createdAt: dateTime,
        updatedAt: dateTime,
    })
    .meta({ id: 'Category' });

const categoryNotFound = errorResponse('Category not found', 'CATEGORY_NOT_FOUND');

export const categoryPaths: ZodOpenApiPathsObject = {
    '/categories': {
        get: {
            tags: ['Categories'],
            summary: 'Список категорій',
            description: 'Спершу витрати (EXPENSE), потім доходи (INCOME), всередині за назвою.',
            requestParams: { query: listCategoriesQuerySchema },
            responses: {
                '200': { description: 'OK', content: json(ok(z.array(categorySchema))) },
                '400': errorResponse('Validation error', 'VALIDATION_ERROR'),
                '401': unauthorized,
            },
        },
        post: {
            tags: ['Categories'],
            summary: 'Створити категорію',
            description:
                'Назва унікальна в межах юзера і типу без урахування регістру: ' +
                '"Інше" може бути і витратою, і доходом.',
            requestBody: { content: json(createCategorySchema) },
            responses: {
                '201': { description: 'Created', content: json(ok(categorySchema)) },
                '400': errorResponse('Validation error', 'VALIDATION_ERROR'),
                '401': unauthorized,
                '409': errorResponse('Category with this name already exists', 'CATEGORY_NAME_TAKEN'),
            },
        },
    },

    '/categories/{id}': {
        get: {
            tags: ['Categories'],
            summary: 'Одна категорія',
            requestParams: { path: categoryIdParamsSchema },
            responses: {
                '200': { description: 'OK', content: json(ok(categorySchema)) },
                '400': errorResponse('Invalid id', 'VALIDATION_ERROR'),
                '401': unauthorized,
                '404': categoryNotFound,
            },
        },
        patch: {
            tags: ['Categories'],
            summary: 'Оновити категорію',
            description: 'Потрібне хоча б одне поле. type змінити не можна. icon або color: null їх прибирає.',
            requestParams: { path: categoryIdParamsSchema },
            requestBody: { content: json(updateCategorySchema) },
            responses: {
                '200': { description: 'OK', content: json(ok(categorySchema)) },
                '400': errorResponse('Validation error', 'VALIDATION_ERROR'),
                '401': unauthorized,
                '404': categoryNotFound,
                '409': errorResponse('Category with this name already exists', 'CATEGORY_NAME_TAKEN'),
            },
        },
        delete: {
            tags: ['Categories'],
            summary: 'Видалити категорію',
            description: 'Категорію, у якої є транзакції, видалити не можна: приходить 409 CATEGORY_HAS_TRANSACTIONS.',
            requestParams: { path: categoryIdParamsSchema },
            responses: {
                '204': { description: 'Deleted' },
                '400': errorResponse('Invalid id', 'VALIDATION_ERROR'),
                '401': unauthorized,
                '404': categoryNotFound,
                '409': errorResponse('The category has transactions', 'CATEGORY_HAS_TRANSACTIONS'),
            },
        },
    },
};

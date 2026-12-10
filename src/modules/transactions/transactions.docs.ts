import { z } from 'zod';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { CURRENCIES } from '../../config/constants.js';
import { CategoryType } from '../../generated/prisma/enums.js';
import { dateTime, decimal, errorResponse, json, ok, unauthorized } from '../../docs/common.js';
import {
    createTransactionSchema,
    listTransactionsQuerySchema,
    transactionIdParamsSchema,
    updateTransactionSchema,
} from './transactions.schema.js';

// короткі рахунок і категорія всередині транзакції (transactionInclude у сервісі)
const transactionAccountSchema = z.object({
    id: z.uuid(),
    name: z.string().meta({ example: 'Monobank' }),
    currency: z.enum(CURRENCIES),
    icon: z.string().meta({ example: 'wallet' }).nullable(),
    color: z.string().meta({ example: '#4CAF50' }).nullable(),
});

const transactionCategorySchema = z.object({
    id: z.uuid(),
    name: z.string().meta({ example: 'Кафе та ресторани' }),
    type: z.enum(CategoryType),
    icon: z.string().meta({ example: 'utensils' }).nullable(),
    color: z.string().meta({ example: '#22c55e' }).nullable(),
});

const transactionBaseSchema = z.object({
    id: z.uuid(),
    accountId: z.uuid(),
    categoryId: z.uuid(),
    authorId: z.uuid().nullable().meta({ description: 'null if the author was deleted' }),
    amount: decimal.meta({ description: 'Always positive: income or expense comes from category.type', example: '250.5' }),
    // @db.Date: Prisma віддає Date на півночі UTC, тому в JSON це повний ISO-рядок
    date: dateTime.meta({ description: 'The day of the transaction, as UTC midnight', example: '2026-11-16T00:00:00.000Z' }),
    description: z.string().meta({ example: 'Кава з друзями' }).nullable(),
    createdAt: dateTime,
    updatedAt: dateTime,
    account: transactionAccountSchema,
    category: transactionCategorySchema,
});

// список і створення
export const transactionSchema = transactionBaseSchema.meta({ id: 'Transaction' });

// одна транзакція і оновлення: + автор (transactionDetailsInclude)
const transactionDetailsSchema = transactionBaseSchema
    .extend({
        author: z
            .object({
                id: z.uuid(),
                name: z.string().meta({ example: 'Test User' }).nullable(),
                avatarUrl: z.string().nullable(),
            })
            .nullable(),
    })
    .meta({ id: 'TransactionDetails' });

const paginationMetaSchema = z
    .object({
        page: z.number().int().meta({ example: 1 }),
        limit: z.number().int().meta({ example: 20 }),
        total: z.number().int().meta({ description: 'Rows matching the filters, on all pages', example: 57 }),
        totalPages: z.number().int().meta({ example: 3 }),
    })
    .meta({ id: 'PaginationMeta' });

// meta лежить поруч з data, а не всередині (див. getTransactionsController), тому не ok()
const transactionListResponseSchema = z.object({
    success: z.literal(true),
    data: z.array(transactionSchema),
    meta: paginationMetaSchema,
});

const transactionNotFound = errorResponse('Transaction not found', 'TRANSACTION_NOT_FOUND');

export const transactionPaths: ZodOpenApiPathsObject = {
    '/transactions': {
        get: {
            tags: ['Transactions'],
            summary: 'Список транзакцій',
            description:
                'Транзакції з рахунків юзера, з пагінацією. Діапазони from/to і minAmount/maxAmount включно. ' +
                'type фільтрує за типом категорії.',
            requestParams: { query: listTransactionsQuerySchema },
            responses: {
                '200': { description: 'OK', content: json(transactionListResponseSchema) },
                '400': errorResponse('Validation error', 'VALIDATION_ERROR'),
                '401': unauthorized,
            },
        },
        post: {
            tags: ['Transactions'],
            summary: 'Створити транзакцію',
            description:
                'Без accountId береться дефолтний рахунок юзера (PATCH /settings/default-account). ' +
                'Рахунок не може бути архівним. amount завжди додатний: дохід це чи витрата, визначає категорія. ' +
                'Відповідь без author (він є в GET /transactions/{id}).',
            requestBody: { content: json(createTransactionSchema) },
            responses: {
                '201': { description: 'Created', content: json(ok(transactionSchema)) },
                '400': errorResponse(
                    'Validation error, no default account is set, or the account is archived',
                    'VALIDATION_ERROR',
                    'DEFAULT_ACCOUNT_NOT_SET',
                    'ACCOUNT_ARCHIVED',
                ),
                '401': unauthorized,
                '404': errorResponse('Account or category not found', 'ACCOUNT_NOT_FOUND', 'CATEGORY_NOT_FOUND'),
            },
        },
    },

    '/transactions/{id}': {
        get: {
            tags: ['Transactions'],
            summary: 'Одна транзакція',
            requestParams: { path: transactionIdParamsSchema },
            responses: {
                '200': { description: 'OK', content: json(ok(transactionDetailsSchema)) },
                '400': errorResponse('Invalid id', 'VALIDATION_ERROR'),
                '401': unauthorized,
                '404': transactionNotFound,
            },
        },
        patch: {
            tags: ['Transactions'],
            summary: 'Оновити транзакцію',
            description:
                'Потрібне хоча б одне поле. description: null або "" прибирає опис. ' +
                'Новий рахунок не може бути архівним.',
            requestParams: { path: transactionIdParamsSchema },
            requestBody: { content: json(updateTransactionSchema) },
            responses: {
                '200': { description: 'OK', content: json(ok(transactionDetailsSchema)) },
                '400': errorResponse('Validation error or the account is archived', 'VALIDATION_ERROR', 'ACCOUNT_ARCHIVED'),
                '401': unauthorized,
                '404': errorResponse(
                    'Transaction, account or category not found',
                    'TRANSACTION_NOT_FOUND',
                    'ACCOUNT_NOT_FOUND',
                    'CATEGORY_NOT_FOUND',
                ),
            },
        },
        delete: {
            tags: ['Transactions'],
            summary: 'Видалити транзакцію',
            requestParams: { path: transactionIdParamsSchema },
            responses: {
                '204': { description: 'Deleted' },
                '400': errorResponse('Invalid id', 'VALIDATION_ERROR'),
                '401': unauthorized,
                '404': transactionNotFound,
            },
        },
    },
};

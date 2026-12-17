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
  amount: decimal.meta({
    description: 'Always positive: income or expense comes from category.type',
    example: '250.5',
  }),
  // @db.Date: Prisma віддає Date на півночі UTC, тому в JSON це повний ISO-рядок
  date: dateTime.meta({
    description: 'The day of the transaction, as UTC midnight',
    example: '2026-11-16T00:00:00.000Z',
  }),
  description: z.string().meta({ example: 'Кава з друзями' }).nullable(),
  createdAt: dateTime,
  updatedAt: dateTime,
  account: transactionAccountSchema,
  category: transactionCategorySchema,
  // хто додав транзакцію: у спільному рахунку від цього залежить, чи може EDITOR її змінити
  author: z
    .object({
      id: z.uuid(),
      name: z.string().meta({ example: 'Test User' }).nullable(),
      avatarUrl: z.string().nullable(),
    })
    .nullable()
    .meta({ description: 'Who added the transaction; null if the author was deleted' }),
});

// один формат для списку, однієї транзакції, створення й оновлення (transactionInclude у сервісі)
export const transactionSchema = transactionBaseSchema.meta({ id: 'Transaction' });

const paginationMetaSchema = z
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

// meta лежить поруч з data, а не всередині (див. getTransactionsController), тому не ok()
const transactionListResponseSchema = z.object({
  success: z.literal(true),
  data: z.array(transactionSchema),
  meta: paginationMetaSchema,
});

const transactionNotFound = errorResponse('Transaction not found', 'TRANSACTION_NOT_FOUND');
// у спільному рахунку VIEWER бачить транзакції, але не може їх створювати, змінювати чи видаляти
const viewerForbidden = errorResponse(
  'The user is a VIEWER of the account: they can only read it',
  'VIEWER_CANNOT_EDIT',
);
// змінювати й видаляти: власник — будь-які транзакції свого рахунку, EDITOR — лише ті, що додав сам
const editRules =
  'Власник змінює будь-які транзакції свого рахунку, EDITOR — лише ті, що додав сам (author), VIEWER — жодних. ' +
  'Архівний рахунок заморожений: його транзакції не змінює й не видаляє ніхто, поки рахунок не розархівують.';

export const transactionPaths: ZodOpenApiPathsObject = {
  '/transactions': {
    get: {
      tags: ['Transactions'],
      summary: 'Список транзакцій',
      description:
        'Транзакції з усіх рахунків, до яких юзер має доступ: своїх і спільних, де він учасник. ' +
        'З пагінацією, у кожної є author (хто її додав). Діапазони from/to і minAmount/maxAmount включно. ' +
        'type фільтрує за типом категорії, accountIds — за рахунками (чужі й недоступні просто нічого не дають).',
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
        'Категорія має належати власнику рахунку (GET /accounts/{id}/categories). ' +
        'author — поточний юзер.',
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
        '403': viewerForbidden,
        '404': errorResponse(
          'Account or category not found',
          'ACCOUNT_NOT_FOUND',
          'CATEGORY_NOT_FOUND',
        ),
      },
    },
  },

  '/transactions/{id}': {
    get: {
      tags: ['Transactions'],
      summary: 'Одна транзакція',
      requestParams: { path: transactionIdParamsSchema },
      responses: {
        '200': { description: 'OK', content: json(ok(transactionSchema)) },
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
        'Новий рахунок не може бути архівним, має належати тому самому власнику й бути в тій самій валюті. ' +
        'Категорія має належати власнику рахунку (GET /accounts/{id}/categories). ' +
        editRules,
      requestParams: { path: transactionIdParamsSchema },
      requestBody: { content: json(updateTransactionSchema) },
      responses: {
        '200': { description: 'OK', content: json(ok(transactionSchema)) },
        '400': errorResponse(
          'Validation error, the current or the new account is archived, the new one belongs to another owner, or is in another currency',
          'VALIDATION_ERROR',
          'ACCOUNT_ARCHIVED',
          'TRANSACTION_OWNER_MISMATCH',
          'TRANSACTION_CURRENCY_MISMATCH',
        ),
        '401': unauthorized,
        '403': errorResponse(
          "The user is a VIEWER of the current or the new account, or an EDITOR changing someone else's transaction",
          'VIEWER_CANNOT_EDIT',
          'NOT_TRANSACTION_AUTHOR',
        ),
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
      description: editRules,
      requestParams: { path: transactionIdParamsSchema },
      responses: {
        '204': { description: 'Deleted' },
        '400': errorResponse(
          'Invalid id, or the account is archived',
          'VALIDATION_ERROR',
          'ACCOUNT_ARCHIVED',
        ),
        '401': unauthorized,
        '403': errorResponse(
          "The user is a VIEWER of the account, or an EDITOR deleting someone else's transaction",
          'VIEWER_CANNOT_EDIT',
          'NOT_TRANSACTION_AUTHOR',
        ),
        '404': transactionNotFound,
      },
    },
  },
};

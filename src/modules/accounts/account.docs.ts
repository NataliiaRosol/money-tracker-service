import { z } from 'zod';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { CURRENCIES } from '../../config/constants.js';
import { AccountRole, AccountType } from '../../generated/prisma/enums.js';
import { dateTime, decimal, errorResponse, json, ok, unauthorized } from '../../docs/common.js';
import { categorySchema } from '../categories/category.docs.js';
import { listCategoriesQuerySchema } from '../categories/category.schema.js';
import {
  accountIdParamsSchema,
  createAccountSchema,
  listAccountsQuerySchema,
  updateAccountSchema,
} from './account.schema.js';

// OWNER не зберігається в AccountRole (див. AccountAccessRole), тому додається тут
const accessRole = z.enum(['OWNER', ...Object.values(AccountRole)]);

// короткий юзер у owner і members (accountUserSelect у сервісі); name необовʼязкове, тож є email як запасний варіант
const accountUserSchema = z.object({
  id: z.uuid(),
  name: z.string().nullable().meta({ example: 'John Doe' }),
  email: z.email().meta({ example: 'user@example.com' }),
  avatarUrl: z.string().nullable(),
});

// поля рахунку (accountSelect у сервісі) + підраховані суми + прапорці — для списку
export const accountSchema = z
  .object({
    id: z.uuid(),
    ownerId: z.uuid(),
    name: z.string().meta({ example: 'Monobank' }),
    type: z.enum(AccountType),
    currency: z.enum(CURRENCIES),
    initialBalance: decimal,
    icon: z.string().meta({ example: 'wallet' }).nullable(),
    color: z.string().meta({ example: '#4CAF50' }).nullable(),
    archived: z.boolean(),
    includeInTotal: z.boolean(),
    createdAt: dateTime,
    updatedAt: dateTime,
    balance: decimal.meta({
      description: 'initialBalance + all income − all expense',
      example: '12500.75',
    }),
    monthIncome: decimal.meta({ description: 'Income this month (UTC)', example: '30000' }),
    monthExpense: decimal.meta({ description: 'Expense this month (UTC)', example: '18999.75' }),
    isMine: z.boolean().meta({ description: 'The current user is the owner' }),
    isDefault: z.boolean().meta({ description: 'Pre-selected account for new transactions' }),
    role: accessRole.meta({
      description:
        "The current user's role: OWNER for their own account; EDITOR adds transactions and changes their own, VIEWER only reads",
    }),
    owner: accountUserSchema.meta({
      description: 'Whose account it is; for a shared one, who shared it',
    }),
    isShared: z.boolean().meta({
      description: 'The account has at least one member besides the owner',
    }),
    members: z.array(accountUserSchema.extend({ role: z.enum(AccountRole) })).meta({
      description:
        'Who the account is shared with, the owner not included, in the order they joined',
    }),
  })
  .meta({ id: 'Account' });

// один рахунок, створення і оновлення — те саме + hasTransactions для форми редагування.
// У списку його немає, щоб не робити зайвий запит по транзакціях
export const accountDetailsSchema = accountSchema
  .extend({
    hasTransactions: z.boolean().meta({
      description: 'Account has at least one transaction. While false, currency can be changed',
    }),
  })
  .meta({ id: 'AccountDetails' });

const currencyTotalsSchema = z.object({
  currency: z.enum(CURRENCIES),
  balance: decimal,
  monthIncome: decimal,
  monthExpense: decimal,
});

export const totalBalanceSchema = z
  .object({
    currency: z
      .enum(CURRENCIES)
      .meta({ description: "User's base currency, all totals below are in it" }),
    total: decimal.meta({ example: '45210.33' }),
    monthIncome: decimal.meta({ example: '30000' }),
    monthExpense: decimal.meta({ example: '18999.75' }),
    accountsCount: z
      .number()
      .int()
      .meta({ description: 'How many accounts the total is made of', example: 3 }),
    byCurrency: z
      .array(currencyTotalsSchema)
      .meta({ description: 'Sums per currency, before conversion' }),
    rates: z
      .record(z.enum(CURRENCIES), decimal)
      .nullable()
      .meta({
        description:
          'NBU rates: UAH per 1 unit of the currency. ' +
          'null when every account is in the base currency, so nothing was converted',
        example: { UAH: '1', USD: '41.25', EUR: '48.1' },
      }),
    ratesDate: z.iso
      .date()
      .nullable()
      .meta({ description: 'null together with rates', example: '2026-11-16' }),
  })
  .meta({ id: 'TotalBalance' });

// учасник спільного рахунку бачить його, але змінювати, видаляти й керувати доступом може лише власник
export const ownerOnly = errorResponse(
  'The user is a member of the account, not its owner',
  'NOT_ACCOUNT_OWNER',
);

export const accountPaths: ZodOpenApiPathsObject = {
  '/accounts': {
    get: {
      tags: ['Accounts'],
      summary: 'Список рахунків',
      description:
        'Свої рахунки юзера і спільні, де він учасник (їх видно за isMine і role). ' +
        'isShared і members показують, з ким рахунок поділено, owner — чий він. ' +
        'спершу активні, потім архівні, всередині за назвою. ' +
        'Архівні повертаються тільки з includeArchived=true.',
      requestParams: { query: listAccountsQuerySchema },
      responses: {
        '200': { description: 'OK', content: json(ok(z.array(accountSchema))) },
        '400': errorResponse('Validation error', 'VALIDATION_ERROR'),
        '401': unauthorized,
      },
    },
    post: {
      tags: ['Accounts'],
      summary: 'Створити рахунок',
      description:
        'type за замовчуванням CARD. includeInTotal за замовчуванням true, а для SAVINGS false. ' +
        'Назва унікальна в межах юзера без урахування регістру.',
      requestBody: { content: json(createAccountSchema) },
      responses: {
        '201': { description: 'Created', content: json(ok(accountDetailsSchema)) },
        '400': errorResponse('Validation error', 'VALIDATION_ERROR'),
        '401': unauthorized,
        '409': errorResponse('Account with this name already exists', 'ACCOUNT_NAME_TAKEN'),
      },
    },
  },

  '/accounts/total': {
    get: {
      tags: ['Accounts'],
      summary: 'Загальний баланс',
      description:
        'Баланс і доходи/витрати за поточний місяць по неархівних рахунках з includeInTotal=true, ' +
        'переведені в базову валюту юзера за курсом НБУ (кеш на годину). ' +
        'Курси запитуються лише тоді, коли є рахунок у валюті, відмінній від базової; ' +
        'інакше rates і ratesDate — null.',
      responses: {
        '200': { description: 'OK', content: json(ok(totalBalanceSchema)) },
        '401': unauthorized,
        '503': errorResponse(
          'Exchange rates are needed (an account is not in the base currency) but NBU is unavailable and there are no cached rates',
          'RATES_UNAVAILABLE',
        ),
      },
    },
  },

  '/accounts/{id}': {
    get: {
      tags: ['Accounts'],
      summary: 'Один рахунок',
      requestParams: { path: accountIdParamsSchema },
      responses: {
        '200': { description: 'OK', content: json(ok(accountDetailsSchema)) },
        '400': errorResponse('Invalid id', 'VALIDATION_ERROR'),
        '401': unauthorized,
        '404': errorResponse('Account not found', 'ACCOUNT_NOT_FOUND'),
      },
    },
    patch: {
      tags: ['Accounts'],
      summary: 'Оновити рахунок',
      description:
        'Потрібне хоча б одне поле. currency можна змінити, лише поки в рахунку немає транзакцій ' +
        '(hasTransactions: false), інакше 409; та сама валюта проходить завжди. ' +
        'icon або color: null їх прибирає. archived: true знімає рахунок з дефолтного й заморожує його транзакції: ' +
        'нові не додаються, наявні не змінюються й не видаляються.',
      requestParams: { path: accountIdParamsSchema },
      requestBody: { content: json(updateAccountSchema) },
      responses: {
        '200': { description: 'OK', content: json(ok(accountDetailsSchema)) },
        '400': errorResponse('Validation error', 'VALIDATION_ERROR'),
        '401': unauthorized,
        '403': ownerOnly,
        '404': errorResponse('Account not found', 'ACCOUNT_NOT_FOUND'),
        '409': errorResponse(
          'Account with this name already exists, or currency change on an account with transactions',
          'ACCOUNT_NAME_TAKEN',
          'ACCOUNT_CURRENCY_LOCKED',
        ),
      },
    },
    delete: {
      tags: ['Accounts'],
      summary: 'Видалити рахунок',
      description:
        'Видаляє рахунок разом з усіма його транзакціями. У спільного рахунку учасники втрачають доступ, ' +
        'а очікувані запрошення зникають.',
      requestParams: { path: accountIdParamsSchema },
      responses: {
        '204': { description: 'Deleted' },
        '400': errorResponse('Invalid id', 'VALIDATION_ERROR'),
        '401': unauthorized,
        '403': ownerOnly,
        '404': errorResponse('Account not found', 'ACCOUNT_NOT_FOUND'),
      },
    },
  },

  '/accounts/{id}/categories': {
    get: {
      tags: ['Accounts'],
      summary: 'Категорії рахунку',
      description:
        'Категорії, які можна вибрати для транзакції в цьому рахунку: це завжди категорії власника рахунку. ' +
        'У спільному рахунку редактор бере категорію звідси, а не з GET /categories. ' +
        'Доступно кожному учаснику, зокрема VIEWER (для фільтрів). Порядок як у GET /categories.',
      requestParams: { path: accountIdParamsSchema, query: listCategoriesQuerySchema },
      responses: {
        '200': { description: 'OK', content: json(ok(z.array(categorySchema))) },
        '400': errorResponse('Validation error', 'VALIDATION_ERROR'),
        '401': unauthorized,
        '404': errorResponse('Account not found', 'ACCOUNT_NOT_FOUND'),
      },
    },
  },
};

import { z } from 'zod';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { CURRENCIES } from '../../config/constants.js';
import { AccountType } from '../../generated/prisma/enums.js';
import { dateTime, decimal, errorResponse, json, ok, unauthorized } from '../../docs/common.js';
import {
    accountIdParamsSchema,
    createAccountSchema,
    listAccountsQuerySchema,
    updateAccountSchema,
} from './account.schema.js';

// рядок з БД + підраховані суми + прапорці — для списку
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
        balance: decimal.meta({ description: 'initialBalance + all income − all expense', example: '12500.75' }),
        monthIncome: decimal.meta({ description: 'Income this month (UTC)', example: '30000' }),
        monthExpense: decimal.meta({ description: 'Expense this month (UTC)', example: '18999.75' }),
        isMine: z.boolean().meta({ description: 'The current user is the owner' }),
        isDefault: z.boolean().meta({ description: 'Pre-selected account for new transactions' }),
    })
    .meta({ id: 'Account' });

// один рахунок, створення і оновлення — те саме + hasTransactions для форми редагування.
// У списку його немає, щоб не робити зайвий запит по транзакціях
const accountDetailsSchema = accountSchema
    .extend({
        hasTransactions: z.boolean().meta({ description: 'Account has at least one transaction. While false, currency can be changed' }),
    })
    .meta({ id: 'AccountDetails' });

const currencyTotalsSchema = z.object({
    currency: z.enum(CURRENCIES),
    balance: decimal,
    monthIncome: decimal,
    monthExpense: decimal,
});

const totalBalanceSchema = z
    .object({
        currency: z.enum(CURRENCIES).meta({ description: "User's base currency, all totals below are in it" }),
        total: decimal.meta({ example: '45210.33' }),
        monthIncome: decimal.meta({ example: '30000' }),
        monthExpense: decimal.meta({ example: '18999.75' }),
        accountsCount: z.number().int().meta({ description: 'How many accounts the total is made of', example: 3 }),
        byCurrency: z.array(currencyTotalsSchema).meta({ description: 'Sums per currency, before conversion' }),
        rates: z.record(z.enum(CURRENCIES), decimal).meta({
            description: 'NBU rates: UAH per 1 unit of the currency',
            example: { UAH: '1', USD: '41.25', EUR: '48.1' },
        }),
        ratesDate: z.iso.date().meta({ example: '2026-11-16' }),
    })
    .meta({ id: 'TotalBalance' });

export const accountPaths: ZodOpenApiPathsObject = {
    '/accounts': {
        get: {
            tags: ['Accounts'],
            summary: 'Список рахунків',
            description:
                'Рахунки поточного юзера: спершу активні, потім архівні, всередині за назвою. ' +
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
                'переведені в базову валюту юзера за курсом НБУ (кеш на годину).',
            responses: {
                '200': { description: 'OK', content: json(ok(totalBalanceSchema)) },
                '401': unauthorized,
                '503': errorResponse('Exchange rates are temporarily unavailable', 'RATES_UNAVAILABLE'),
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
                'icon або color: null їх прибирає. archived: true знімає рахунок з дефолтного.',
            requestParams: { path: accountIdParamsSchema },
            requestBody: { content: json(updateAccountSchema) },
            responses: {
                '200': { description: 'OK', content: json(ok(accountDetailsSchema)) },
                '400': errorResponse('Validation error', 'VALIDATION_ERROR'),
                '401': unauthorized,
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
            description: 'Видаляє рахунок разом з усіма його транзакціями.',
            requestParams: { path: accountIdParamsSchema },
            responses: {
                '204': { description: 'Deleted' },
                '400': errorResponse('Invalid id', 'VALIDATION_ERROR'),
                '401': unauthorized,
                '404': errorResponse('Account not found', 'ACCOUNT_NOT_FOUND'),
            },
        },
    },
};

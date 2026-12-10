import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { errorResponse, json, ok, unauthorized } from '../../docs/common.js';
import { userSchema } from '../auth/auth.docs.js';
import {
    changeEmailSchema,
    changePasswordSchema,
    setDefaultAccountSchema,
    updateProfileSchema,
} from './settings.schema.js';

const userNotFound = errorResponse('User not found');
const passwordLimit = 'Ліміт: 5 невдалих спроб за 15 хвилин для одного юзера.';
// 400, а не 401: на 401 клієнт вирішив би, що протух access token, і пішов би робити refresh / logout
const wrongPassword = errorResponse(
    'Validation error, password is not set (Google account), or current password is incorrect (INVALID_PASSWORD)',
);

export const settingsPaths: ZodOpenApiPathsObject = {
    '/settings/profile': {
        patch: {
            tags: ['Settings'],
            summary: 'Змінити імʼя',
            description: 'name: null прибирає імʼя.',
            requestBody: { content: json(updateProfileSchema) },
            responses: {
                '200': { description: 'OK', content: json(ok(userSchema)) },
                '400': errorResponse('Validation error'),
                '401': unauthorized,
                '404': userNotFound,
            },
        },
    },

    '/settings/default-account': {
        patch: {
            tags: ['Settings'],
            summary: 'Дефолтний рахунок',
            description:
                'Рахунок, який підставляється в POST /transactions без accountId. ' +
                'accountId: null прибирає дефолтний. Архівний рахунок не може бути дефолтним.',
            requestBody: { content: json(setDefaultAccountSchema) },
            responses: {
                '200': { description: 'OK', content: json(ok(userSchema)) },
                '400': errorResponse('Validation error or the account is archived'),
                '401': unauthorized,
                '404': errorResponse('Account not found'),
            },
        },
    },

    '/settings/email': {
        patch: {
            tags: ['Settings'],
            summary: 'Змінити email',
            description:
                'Потрібен поточний пароль. Новий email стає непідтвердженим, і на нього йде лист. ' +
                'Посилання для скидання пароля перестають працювати, всі інші сесії завершуються (поточна лишається). ' +
                'Якщо email той самий, повертається юзер без змін. ' +
                passwordLimit,
            requestBody: { content: json(changeEmailSchema) },
            responses: {
                '200': { description: 'OK', content: json(ok(userSchema)) },
                '400': wrongPassword,
                '401': unauthorized,
                '404': userNotFound,
                '409': errorResponse('User with this email already exists'),
                '429': errorResponse('Too many attempts'),
            },
        },
    },

    '/settings/password': {
        patch: {
            tags: ['Settings'],
            summary: 'Змінити пароль',
            description:
                'Потрібен поточний пароль, новий має від нього відрізнятися. ' +
                'Усі інші сесії завершуються, поточна лишається. ' +
                passwordLimit,
            requestBody: { content: json(changePasswordSchema) },
            responses: {
                '204': { description: 'Password changed' },
                '400': wrongPassword,
                '401': unauthorized,
                '404': userNotFound,
                '429': errorResponse('Too many attempts'),
            },
        },
    },
};

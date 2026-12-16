import { z } from 'zod';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { CURRENCIES } from '../../config/constants.js';
import { dateTime, errorResponse, json, ok, unauthorized } from '../../docs/common.js';
import { AccountRole, AccountType } from '../../generated/prisma/enums.js';
import { accountDetailsSchema } from '../accounts/account.docs.js';
import { accountIdParamsSchema } from '../accounts/account.schema.js';
import { accountInvitationParamsSchema, createInvitationSchema, invitationIdParamsSchema } from './invitation.schema.js';

// запрошення, як його бачить власник рахунку
const accountInvitationSchema = z
    .object({
        id: z.uuid(),
        accountId: z.uuid(),
        email: z.email().meta({ example: 'friend@example.com' }),
        role: z.enum(AccountRole),
        expiresAt: dateTime,
        createdAt: dateTime,
    })
    .meta({ id: 'AccountInvitation' });

// вхідне запрошення: email не потрібен (він і так юзера), зате є рахунок і хто запросив
const incomingInvitationSchema = z
    .object({
        id: z.uuid(),
        role: z.enum(AccountRole),
        expiresAt: dateTime,
        createdAt: dateTime,
        account: z.object({
            id: z.uuid(),
            name: z.string().meta({ example: 'Сімейний бюджет' }),
            type: z.enum(AccountType),
            currency: z.enum(CURRENCIES),
            icon: z.string().nullable(),
            color: z.string().nullable(),
            archived: z.boolean().meta({ description: 'Accepting an invitation to an archived account cancels it (ACCOUNT_ARCHIVED)' }),
            owner: z.object({
                id: z.uuid(),
                name: z.string().nullable().meta({ example: 'John Doe' }),
                email: z.email().meta({ example: 'owner@example.com' }),
                avatarUrl: z.string().nullable(),
            }),
        }),
    })
    .meta({ id: 'IncomingInvitation' });

const ownerOrNotVerified = errorResponse("The user isn't the account owner, or their email isn't verified");
const notVerified = errorResponse("The user's email isn't verified: invitations are matched by email");
const invitationNotFound = errorResponse('Invitation not found, expired, or sent to another email');

export const invitationPaths: ZodOpenApiPathsObject = {
    '/accounts/{id}/invitations': {
        get: {
            tags: ['Invitations'],
            summary: 'Запрошення до рахунку',
            description: 'Очікувані (не прострочені) запрошення до рахунку, нові спершу. Лише для власника.',
            requestParams: { path: accountIdParamsSchema },
            responses: {
                '200': { description: 'OK', content: json(ok(z.array(accountInvitationSchema))) },
                '400': errorResponse('Invalid id'),
                '401': unauthorized,
                '403': errorResponse("The user isn't the account owner"),
                '404': errorResponse('Account not found'),
            },
        },
        post: {
            tags: ['Invitations'],
            summary: 'Запросити до рахунку',
            description:
                'Лише власник із підтвердженим email. Юзера з таким email може ще не бути: запрошення ' +
                'чекатиме, поки він зареєструється й підтвердить адресу. Повторне запрошення того самого email ' +
                'оновлює роль і термін і надсилає лист знову. Лист best effort: якщо пошта недоступна, ' +
                'запрошення однаково створюється. Ліміт: 20 запрошень на годину для одного юзера.',
            requestParams: { path: accountIdParamsSchema },
            requestBody: { content: json(createInvitationSchema) },
            responses: {
                '201': { description: 'Created', content: json(ok(accountInvitationSchema)) },
                '400': errorResponse('Validation error, the account is archived, or the user invites themselves'),
                '401': unauthorized,
                '403': ownerOrNotVerified,
                '404': errorResponse('Account not found'),
                '409': errorResponse('This user is already a member of the account'),
                '429': errorResponse('Too many invitations'),
            },
        },
    },

    '/accounts/{id}/invitations/{invitationId}': {
        delete: {
            tags: ['Invitations'],
            summary: 'Скасувати запрошення',
            description: 'Лише для власника. Скасоване запрошення вже не можна прийняти.',
            requestParams: { path: accountInvitationParamsSchema },
            responses: {
                '204': { description: 'Canceled' },
                '400': errorResponse('Invalid id'),
                '401': unauthorized,
                '403': errorResponse("The user isn't the account owner"),
                '404': errorResponse('Account or invitation not found'),
            },
        },
    },

    '/invitations': {
        get: {
            tags: ['Invitations'],
            summary: 'Мої запрошення',
            description:
                'Не прострочені запрошення на email поточного юзера, нові спершу. Потрібен підтверджений email. ' +
                'Запрошення до архівних рахунків теж є в списку (account.archived).',
            responses: {
                '200': { description: 'OK', content: json(ok(z.array(incomingInvitationSchema))) },
                '401': unauthorized,
                '403': notVerified,
                '404': errorResponse('User not found'),
            },
        },
    },

    '/invitations/{id}/accept': {
        post: {
            tags: ['Invitations'],
            summary: 'Прийняти запрошення',
            description:
                'Юзер стає учасником рахунку з роллю із запрошення, а запрошення зникає. ' +
                'Відповідь — рахунок, як у GET /accounts/{id}. ' +
                'Якщо рахунок архівний, запрошення скасовується і приходить 400 з кодом ACCOUNT_ARCHIVED. ' +
                'Якщо юзер уже має доступ до рахунку, запрошення теж скасовується (409).',
            requestParams: { path: invitationIdParamsSchema },
            responses: {
                '200': { description: 'OK', content: json(ok(accountDetailsSchema)) },
                '400': errorResponse('Invalid id, or the account is archived (ACCOUNT_ARCHIVED): the invitation was canceled'),
                '401': unauthorized,
                '403': notVerified,
                '404': invitationNotFound,
                '409': errorResponse('The user already has access to the account: the invitation was canceled'),
            },
        },
    },

    '/invitations/{id}/decline': {
        post: {
            tags: ['Invitations'],
            summary: 'Відхилити запрошення',
            description: 'Запрошення видаляється. Власник може запросити ще раз.',
            requestParams: { path: invitationIdParamsSchema },
            responses: {
                '204': { description: 'Declined' },
                '400': errorResponse('Invalid id'),
                '401': unauthorized,
                '403': notVerified,
                '404': errorResponse('Invitation not found or sent to another email'),
            },
        },
    },
};

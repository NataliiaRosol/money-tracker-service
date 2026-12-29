import { z } from 'zod';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { CURRENCIES } from '../../config/constants.js';
import {
  dateTime,
  emailLanguageHeader,
  errorResponse,
  json,
  ok,
  unauthorized,
} from '../../docs/common.js';
import { AccountRole, AccountType } from '../../generated/prisma/enums.js';
import { accountDetailsSchema } from '../accounts/account.docs.js';
import { accountIdParamsSchema } from '../accounts/account.schema.js';
import {
  accountInvitationParamsSchema,
  createInvitationSchema,
  invitationIdParamsSchema,
} from './invitation.schema.js';

// запрошення, як його бачить власник рахунку
export const accountInvitationSchema = z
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
export const incomingInvitationSchema = z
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
      archived: z.boolean().meta({
        description: 'Accepting an invitation to an archived account cancels it (ACCOUNT_ARCHIVED)',
      }),
      owner: z.object({
        id: z.uuid(),
        name: z.string().nullable().meta({ example: 'John Doe' }),
        email: z.email().meta({ example: 'owner@example.com' }),
        avatarUrl: z.string().nullable(),
      }),
    }),
  })
  .meta({ id: 'IncomingInvitation' });

// надіслане запрошення з будь-якого власного рахунку: account.id потрібен, щоб його скасувати
export const sentInvitationSchema = z
  .object({
    id: z.uuid(),
    email: z.email().meta({ example: 'friend@example.com' }),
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
    }),
  })
  .meta({ id: 'SentInvitation' });

const ownerOrNotVerified = errorResponse(
  "The user isn't the account owner, their email isn't verified, or it's the demo user",
  'NOT_ACCOUNT_OWNER',
  'EMAIL_NOT_VERIFIED',
  'DEMO_RESTRICTED',
);
const notOwner = errorResponse("The user isn't the account owner", 'NOT_ACCOUNT_OWNER');
const notVerified = errorResponse(
  "The user's email isn't verified: invitations are matched by email",
  'EMAIL_NOT_VERIFIED',
);
const notVerifiedOrDemo = errorResponse(
  "The user's email isn't verified, or it's the demo user",
  'EMAIL_NOT_VERIFIED',
  'DEMO_RESTRICTED',
);
const invitationNotFound = errorResponse(
  'Invitation not found, expired, or sent to another email',
  'INVITATION_NOT_FOUND',
);
const invalidId = errorResponse('Invalid id', 'VALIDATION_ERROR');
const accountNotFound = errorResponse('Account not found', 'ACCOUNT_NOT_FOUND');

export const invitationPaths: ZodOpenApiPathsObject = {
  '/accounts/{id}/invitations': {
    get: {
      tags: ['Invitations'],
      summary: 'Запрошення до рахунку',
      description:
        'Очікувані (не прострочені) запрошення до рахунку, нові спершу. Лише для власника.',
      requestParams: { path: accountIdParamsSchema },
      responses: {
        '200': { description: 'OK', content: json(ok(z.array(accountInvitationSchema))) },
        '400': invalidId,
        '401': unauthorized,
        '403': notOwner,
        '404': accountNotFound,
      },
    },
    post: {
      tags: ['Invitations'],
      summary: 'Запросити до рахунку',
      description:
        'Лише власник із підтвердженим email. Юзера з таким email може ще не бути: запрошення ' +
        'чекатиме, поки він зареєструється й підтвердить адресу. Повторне запрошення того самого email ' +
        'оновлює роль і термін і надсилає лист знову. Лист best effort: якщо пошта недоступна, ' +
        'запрошення однаково створюється. Мова листа — за Accept-Language того, хто запрошує: ' +
        'мова запрошеного невідома. Ліміт: 20 запрошень на годину для одного юзера.',
      requestParams: { path: accountIdParamsSchema, header: emailLanguageHeader },
      requestBody: { content: json(createInvitationSchema) },
      responses: {
        '201': { description: 'Created', content: json(ok(accountInvitationSchema)) },
        '400': errorResponse(
          'Validation error, the account is archived, or the user invites themselves',
          'VALIDATION_ERROR',
          'ACCOUNT_ARCHIVED',
          'CANNOT_INVITE_SELF',
        ),
        '401': unauthorized,
        '403': ownerOrNotVerified,
        '404': accountNotFound,
        '409': errorResponse(
          'This user is already a member of the account',
          'INVITEE_ALREADY_MEMBER',
        ),
        '429': errorResponse('Too many invitations', 'TOO_MANY_REQUESTS'),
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
        '400': invalidId,
        '401': unauthorized,
        '403': notOwner,
        '404': errorResponse(
          'Account or invitation not found',
          'ACCOUNT_NOT_FOUND',
          'INVITATION_NOT_FOUND',
        ),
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
        '404': errorResponse('User not found', 'USER_NOT_FOUND'),
      },
    },
  },

  '/invitations/sent': {
    get: {
      tags: ['Invitations'],
      summary: 'Надіслані запрошення',
      description:
        'Не прострочені запрошення з усіх власних рахунків поточного юзера, нові спершу. ' +
        'Запрошень до архівних рахунків у списку немає: їх не можна прийняти, а після розархівування вони повертаються. ' +
        'Скасувати — DELETE /accounts/{account.id}/invitations/{id}.',
      responses: {
        '200': { description: 'OK', content: json(ok(z.array(sentInvitationSchema))) },
        '401': unauthorized,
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
        'Якщо юзер уже має доступ до рахунку, запрошення теж скасовується (409 ALREADY_HAS_ACCESS).',
      requestParams: { path: invitationIdParamsSchema },
      responses: {
        '200': { description: 'OK', content: json(ok(accountDetailsSchema)) },
        '400': errorResponse(
          'Invalid id, or the account is archived: the invitation was canceled',
          'VALIDATION_ERROR',
          'ACCOUNT_ARCHIVED',
        ),
        '401': unauthorized,
        '403': notVerifiedOrDemo,
        '404': invitationNotFound,
        '409': errorResponse(
          'The user already has access to the account: the invitation was canceled',
          'ALREADY_HAS_ACCESS',
        ),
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
        '400': invalidId,
        '401': unauthorized,
        '403': notVerifiedOrDemo,
        '404': errorResponse(
          'Invitation not found or sent to another email',
          'INVITATION_NOT_FOUND',
        ),
      },
    },
  },
};

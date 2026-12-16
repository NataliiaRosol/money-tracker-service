import { z } from 'zod';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { dateTime, errorResponse, json, ok, unauthorized } from '../../docs/common.js';
import { AccountRole } from '../../generated/prisma/enums.js';
import { ownerOnly } from '../accounts/account.docs.js';
import { accountIdParamsSchema } from '../accounts/account.schema.js';
import { memberParamsSchema, updateMemberSchema } from './member.schema.js';

// власник і учасники в одному форматі; власник завжди перший
const memberSchema = z
    .object({
        userId: z.uuid(),
        name: z.string().nullable().meta({ example: 'John Doe' }),
        email: z.email().meta({ example: 'friend@example.com' }),
        avatarUrl: z.string().nullable(),
        // OWNER не зберігається в AccountRole (див. AccountAccessRole), тому додається тут
        role: z.enum(['OWNER', ...Object.values(AccountRole)]),
        joinedAt: dateTime.meta({ description: 'When the user got access; for OWNER, when the account was created' }),
    })
    .meta({ id: 'AccountMember' });

const memberNotFound = errorResponse('Account or member not found');

export const memberPaths: ZodOpenApiPathsObject = {
    '/accounts/{id}/members': {
        get: {
            tags: ['Members'],
            summary: 'Учасники рахунку',
            description:
                'Хто має доступ до рахунку: спершу власник, далі учасники в порядку приєднання. ' +
                'Доступно кожному учаснику, зокрема VIEWER.',
            requestParams: { path: accountIdParamsSchema },
            responses: {
                '200': { description: 'OK', content: json(ok(z.array(memberSchema))) },
                '400': errorResponse('Invalid id'),
                '401': unauthorized,
                '404': errorResponse('Account not found'),
            },
        },
    },

    '/accounts/{id}/members/{userId}': {
        patch: {
            tags: ['Members'],
            summary: 'Змінити роль учасника',
            description: 'Лише для власника. Роль власника змінити не можна, передати власність теж.',
            requestParams: { path: memberParamsSchema },
            requestBody: { content: json(updateMemberSchema) },
            responses: {
                '200': { description: 'OK', content: json(ok(memberSchema)) },
                '400': errorResponse("Validation error, or userId is the owner: the owner's role can't be changed"),
                '401': unauthorized,
                '403': ownerOnly,
                '404': memberNotFound,
            },
        },
        delete: {
            tags: ['Members'],
            summary: 'Видалити учасника / вийти з рахунку',
            description:
                'Власник видаляє будь-кого з учасників. Учасник може видалити лише себе (userId = свій id), ' +
                'тобто вийти з рахунку. Власник вийти не може, лише видалити рахунок. ' +
                'Транзакції, які додав учасник, лишаються в рахунку.',
            requestParams: { path: memberParamsSchema },
            responses: {
                '204': { description: 'Removed' },
                '400': errorResponse("Invalid id, or the owner tries to leave their own account"),
                '401': unauthorized,
                '403': errorResponse('A member tries to remove someone else'),
                '404': memberNotFound,
            },
        },
    },
};

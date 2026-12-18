import { createDocument } from 'zod-openapi';
import { authPaths } from '../modules/auth/auth.docs.js';
import { REFRESH_COOKIE } from '../modules/auth/tokens.js';
import { accountPaths } from '../modules/accounts/account.docs.js';
import { transactionPaths } from '../modules/transactions/transactions.docs.js';
import { categoryPaths } from '../modules/categories/category.docs.js';
import { settingsPaths } from '../modules/settings/settings.docs.js';
import { invitationPaths } from '../modules/invitations/invitation.docs.js';
import { memberPaths } from '../modules/members/member.docs.js';
import { ratesPaths } from '../modules/rates/rates.docs.js';

export const openApiDocument = createDocument({
  openapi: '3.1.0',
  info: { title: 'Money Tracker API', version: '1.0.0' },
  servers: [{ url: '/api' }], // відносний шлях, тож порт значення не має
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      refreshCookie: { type: 'apiKey', in: 'cookie', name: REFRESH_COOKIE },
    },
  },
  security: [{ bearerAuth: [] }], // за замовчуванням усе під JWT
  paths: {
    ...authPaths,
    ...accountPaths,
    ...transactionPaths,
    ...categoryPaths,
    ...settingsPaths,
    ...invitationPaths,
    ...memberPaths,
    ...ratesPaths,
  },
});

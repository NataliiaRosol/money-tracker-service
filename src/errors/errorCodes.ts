// Every `error.code` the API can return. The client shows its own (translated) text by the code,
// so a code must name one situation: two different problems never share a code.
// `message` stays in English and is meant for logs and Swagger, not for users.
export const ERROR_CODES = [
  // generic: request format, auth, limits, unexpected failures
  'VALIDATION_ERROR',
  'INVALID_JSON',
  'PAYLOAD_TOO_LARGE', // request body over the express.json() limit (100kb)
  'BAD_REQUEST',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'FK_ERROR',
  'TOO_MANY_REQUESTS',
  'SERVICE_UNAVAILABLE',
  'INTERNAL',

  // auth
  'EMAIL_TAKEN',
  'INVALID_CREDENTIALS',
  'USER_BLOCKED',
  'USER_NOT_FOUND',
  'INVALID_VERIFICATION_LINK',
  'EMAIL_ALREADY_VERIFIED',
  'INVALID_RESET_LINK',
  'EMAIL_SEND_FAILED',
  'DEMO_UNAVAILABLE', // demo login is turned off or the demo user isn't created yet
  'DEMO_RESTRICTED', // the demo user tries something that would affect other visitors or send emails

  // settings
  'PASSWORD_NOT_SET',
  'INVALID_PASSWORD',
  'PASSWORD_UNCHANGED',
  'ARCHIVED_ACCOUNT_AS_DEFAULT',

  // accounts
  'ACCOUNT_NOT_FOUND',
  'ACCOUNT_NAME_TAKEN',
  'ACCOUNT_CURRENCY_LOCKED',
  'ACCOUNT_ARCHIVED',
  'RATES_UNAVAILABLE',
  'NOT_ACCOUNT_OWNER', // a member tries an owner-only action: change or delete the account, manage its access
  'VIEWER_CANNOT_EDIT', // a VIEWER tries to add, change or delete a transaction: they can only read the account

  // invitations
  'EMAIL_NOT_VERIFIED', // invitations are matched by email, so only a verified one can use them
  'INVITATION_NOT_FOUND',
  'CANNOT_INVITE_SELF',
  'INVITEE_ALREADY_MEMBER', // the owner invites someone who already has access
  'ALREADY_HAS_ACCESS', // the invitee accepts, but already has access: the invitation is canceled

  // members
  'MEMBER_NOT_FOUND',
  'OWNER_ROLE_LOCKED',
  'OWNER_CANNOT_LEAVE',

  // categories
  'CATEGORY_NOT_FOUND',
  'CATEGORY_NAME_TAKEN',
  'CATEGORY_HAS_TRANSACTIONS',

  // transactions
  'TRANSACTION_NOT_FOUND',
  'DEFAULT_ACCOUNT_NOT_SET',
  'NOT_TRANSACTION_AUTHOR', // an EDITOR changes or deletes a transaction someone else added
  'TRANSACTION_OWNER_MISMATCH', // a move to an account of another owner: a move stays within one owner's accounts
  'TRANSACTION_CURRENCY_MISMATCH', // a move to an account in another currency: amounts have no currency of their own
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

# Lavio: Money Tracker Service

[![CI](https://github.com/NataliiaRosol/money-tracker-service/actions/workflows/ci.yml/badge.svg)](https://github.com/NataliiaRosol/money-tracker-service/actions/workflows/ci.yml)

REST API for **Lavio**, a personal finance app for tracking accounts, income and expenses in several currencies, alone or together with other people.

- **Live demo:** https://money-tracker-lavio.vercel.app/
- **Demo user:** no sign-up or password needed, see [Demo user](#demo-user)
- **Frontend repository:** [MoneyTrackerLavio](https://github.com/NataliiaRosol/MoneyTrackerLavio)

> **Status:** deployed, in active development.

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)
- [Testing](#testing)
- [API](#api)
- [Project structure](#project-structure)
- [Deployment](#deployment)

## Features

- **Accounts**: cards, cash, savings and other accounts in UAH, USD or EUR, with archiving
- **Shared accounts**: invite people by email as an editor or a viewer
- **Transactions**: income and expenses with filters, text search, sorting and pagination
- **Categories**: a default set for every new user, plus custom ones
- **Total balance**: all of the user's own accounts converted to one base currency at the official [NBU](https://bank.gov.ua/) rates
- **Authentication**: short-lived JWT access tokens, rotating refresh tokens with reuse detection, email verification and password reset
- **Emails** in Ukrainian and English, chosen from the `Accept-Language` header

Screenshots of the app are in the [frontend README](https://github.com/NataliiaRosol/MoneyTrackerLavio#screenshots).

## Tech stack

| Layer      | Technology                                         |
| ---------- | -------------------------------------------------- |
| Runtime    | Node.js, TypeScript (ES modules)                   |
| Framework  | Express 5                                          |
| Database   | PostgreSQL 16, Prisma 7                            |
| Auth       | `jose` (JWT), `argon2`                             |
| Validation | Zod 4                                              |
| API docs   | OpenAPI 3.1 generated from Zod schemas, Swagger UI |
| Email      | [Brevo](https://www.brevo.com/) HTTP API           |
| Logging    | Pino                                               |
| Testing    | Vitest, Supertest                                  |
| Tooling    | ESLint, Prettier, Docker Compose, GitHub Actions   |

## Getting started

### Prerequisites

- Node.js 22.12+, 24 or 26+ (CI runs on 26)
- Docker, for the local PostgreSQL database

### Installation

1. Clone the repository and install dependencies:

   ```bash
   git clone https://github.com/NataliiaRosol/money-tracker-service.git
   cd money-tracker-service
   npm install
   ```

2. Start PostgreSQL on `localhost:5433`:

   ```bash
   docker compose up -d
   ```

3. Create a `.env` file in the project root:

   ```env
   DATABASE_URL=postgresql://postgres:postgres@localhost:5433/mydb
   PORT=4000
   JWT_ACCESS_SECRET=replace-with-a-random-string-of-at-least-32-chars
   ```

   Generate a secret with `openssl rand -base64 48`. The rest is optional, see [Environment variables](#environment-variables).

4. Generate the Prisma client, apply the migrations and add a test user:

   ```bash
   npx prisma generate
   npx prisma migrate dev
   npx prisma db seed
   ```

5. Start the server:

   ```bash
   npm run dev
   ```

6. Check that it works:

   ```bash
   curl http://localhost:4000/api/health
   ```

Swagger UI is at <http://localhost:4000/docs>. Log in there as the seeded user: `test@example.com` / `password123`.

## Environment variables

The variables are validated on startup in [src/config/env.ts](src/config/env.ts). [.env.example](.env.example) lists the main ones. If you copy it, delete the lines you don't fill in: an empty value is not replaced by the default, and most of them fail validation.

| Variable              | Required | Default                 | Description                                                  |
| --------------------- | -------- | ----------------------- | ------------------------------------------------------------ |
| `DATABASE_URL`        | yes      | —                       | PostgreSQL connection string                                 |
| `JWT_ACCESS_SECRET`   | yes      | —                       | Secret for signing access tokens, at least 32 characters     |
| `NODE_ENV`            | no       | `development`           | `development`, `test` or `production`                        |
| `PORT`                | no       | `3000`                  | Port the API listens on                                      |
| `JWT_EXPIRES_IN`      | no       | `15m`                   | Access token lifetime                                        |
| `REFRESH_TTL_DAYS`    | no       | `30`                    | Refresh token lifetime, in days                              |
| `SESSION_MAX_DAYS`    | no       | `90`                    | Maximum session lifetime, in days                            |
| `INVITATION_TTL_DAYS` | no       | `7`                     | Account invitation lifetime, in days                         |
| `FRONTEND_DOMAIN`     | no       | `http://localhost:5173` | Frontend origin: allowed by CORS, used in email links        |
| `BACKEND_DOMAIN`      | no       | `http://localhost:4000` | Public URL of this API; `https://` makes the cookie `Secure` |
| `TRUST_PROXY`         | no       | `0`                     | Exact number of reverse proxies in front of the app          |
| `LOG_LEVEL`           | no       | `info`                  | `debug`, `info`, `warn` or `error`                           |
| `API_DOCS`            | no       | off in `production`     | `true` or `false`: serve `/docs` and `/openapi.json`         |
| `DEMO_ENABLED`        | no       | `false`                 | `true` turns on the demo user, see [Demo user](#demo-user)   |
| `BREVO_API_KEY`       | no       | —                       | Brevo API key. Without it, emails are printed to the log     |
| `EMAIL_FROM`          | no       | `no-reply@example.com`  | Sender address, must be verified in Brevo                    |
| `EMAIL_FROM_NAME`     | no       | `Lavio`                 | Sender name                                                  |

## Scripts

| Command                | Description                             |
| ---------------------- | --------------------------------------- |
| `npm run dev`          | Start the dev server with hot reload    |
| `npm run build`        | Compile TypeScript to `dist/`           |
| `npm start`            | Run the compiled server                 |
| `npm test`             | Run the tests in watch mode             |
| `npm run test:run`     | Run the tests once                      |
| `npm run lint`         | Check the code with ESLint              |
| `npm run lint:fix`     | Fix ESLint problems                     |
| `npm run format`       | Format the code with Prettier           |
| `npm run format:check` | Check formatting without changing files |

## Testing

Unit tests are in `tests/unit`, integration tests in `tests/integration`. Integration tests use a separate database, `mydb_test`, configured in `.env.test`. They wipe it, and refuse to run on a database whose name doesn't end in `_test`.

Create the test database once:

```bash
docker compose exec db createdb -U postgres mydb_test
```

Apply the migrations to it, now and after every new migration:

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:5433/mydb_test npx prisma migrate deploy
```

Run the tests:

```bash
npm run test:run                # everything
npm run test:run -- tests/unit  # unit tests only
```

## API

The full reference with request and response schemas is in Swagger UI (`/docs`) and as an OpenAPI document (`/openapi.json`). Both are off in production by default.

### Conventions

- All endpoints are under `/api`. Those marked with 🔒 need an `Authorization: Bearer <accessToken>` header.
- The refresh token is an `httpOnly` cookie scoped to `/api/auth`, so browser requests to it need `credentials: 'include'`.
- Amounts are always positive. The category type decides whether a transaction is income or an expense.
- Every response has an `X-Request-Id` header, which is also in the logs.

Success (paginated lists also have `meta`; some endpoints return `204` with no body):

```json
{ "success": true, "data": {} }
```

Error (`details` is present for validation errors):

```json
{
  "success": false,
  "error": { "code": "ACCOUNT_NOT_FOUND", "message": "Account not found" }
}
```

### Auth: `/api/auth`

| Method | Path                      | Description                                             |
| ------ | ------------------------- | ------------------------------------------------------- |
| POST   | `/register`               | Create a user; returns an access token, sets the cookie |
| POST   | `/login`                  | Log in; returns an access token, sets the cookie        |
| POST   | `/demo`                   | Log in as the demo user, no body; off by default        |
| POST   | `/refresh`                | Exchange the refresh cookie for a new access token      |
| POST   | `/logout`                 | Revoke the session and clear the cookie                 |
| GET    | `/me` 🔒                  | Current user                                            |
| POST   | `/verify-email`           | Confirm the email with the token from the link          |
| POST   | `/verify-email/resend` 🔒 | Send the verification email again                       |
| POST   | `/forgot-password`        | Send a password reset link                              |
| POST   | `/reset-password`         | Set a new password with the token from the link         |

### Accounts: `/api/accounts` 🔒

| Method | Path              | Description                                               |
| ------ | ----------------- | --------------------------------------------------------- |
| GET    | `/`               | Own and shared accounts. Query: `type`, `includeArchived` |
| POST   | `/`               | Create an account                                         |
| GET    | `/total`          | Total balance of own accounts in the base currency        |
| GET    | `/:id`            | Get an account                                            |
| PATCH  | `/:id`            | Update; the currency is locked once it has transactions   |
| DELETE | `/:id`            | Delete an account with its transactions                   |
| GET    | `/:id/categories` | Categories available for transactions in the account      |

### Shared accounts 🔒

| Method | Path                                          | Description                                    |
| ------ | --------------------------------------------- | ---------------------------------------------- |
| GET    | `/api/accounts/:id/members`                   | The owner and members                          |
| PATCH  | `/api/accounts/:id/members/:userId`           | Change a member's role                         |
| DELETE | `/api/accounts/:id/members/:userId`           | Remove a member, or leave the account yourself |
| GET    | `/api/accounts/:id/invitations`               | Pending invitations to the account             |
| POST   | `/api/accounts/:id/invitations`               | Invite someone by email                        |
| DELETE | `/api/accounts/:id/invitations/:invitationId` | Cancel an invitation                           |
| GET    | `/api/invitations`                            | Invitations the user received                  |
| GET    | `/api/invitations/sent`                       | Invitations the user sent                      |
| POST   | `/api/invitations/:id/accept`                 | Accept an invitation                           |
| POST   | `/api/invitations/:id/decline`                | Decline an invitation                          |

What each role can do in an account:

| Action                              | Owner | Editor | Viewer |
| ----------------------------------- | :---: | :----: | :----: |
| See the account and transactions    |  ✅   |   ✅   |   ✅   |
| Add transactions                    |  ✅   |   ✅   |   —    |
| Change and delete transactions      |  ✅   |  own   |   —    |
| Change, archive, delete the account |  ✅   |   —    |   —    |
| Manage members and invitations      |  ✅   |   —    |   —    |

Transactions of an archived account are read-only for everyone. Sending, seeing received, accepting and declining invitations require a verified email.

### Transactions: `/api/transactions` 🔒

| Method | Path   | Description                                                    |
| ------ | ------ | -------------------------------------------------------------- |
| GET    | `/`    | List transactions                                              |
| POST   | `/`    | Create one; without `accountId` it goes to the default account |
| GET    | `/:id` | Get a transaction                                              |
| PATCH  | `/:id` | Update a transaction                                           |
| DELETE | `/:id` | Delete a transaction                                           |

Query parameters of the list, all optional. Ranges are inclusive:

| Parameter                | Values                                                         |
| ------------------------ | -------------------------------------------------------------- |
| `accountIds`             | Comma-separated ids                                            |
| `categoryIds`            | Comma-separated ids                                            |
| `type`                   | `EXPENSE` or `INCOME`                                          |
| `from`, `to`             | Dates, `YYYY-MM-DD`                                            |
| `minAmount`, `maxAmount` | Numbers                                                        |
| `search`                 | Text in the description, case-insensitive                      |
| `sort`                   | `date_desc` (default), `date_asc`, `amount_desc`, `amount_asc` |
| `page`, `limit`          | Defaults are `1` and `20`; `limit` is at most `100`            |

### Categories: `/api/categories` 🔒

| Method | Path   | Description                                  |
| ------ | ------ | -------------------------------------------- |
| GET    | `/`    | List categories. Query: `type`               |
| POST   | `/`    | Create a category                            |
| GET    | `/:id` | Get a category                               |
| PATCH  | `/:id` | Update a category                            |
| DELETE | `/:id` | Delete a category, if it has no transactions |

### Settings: `/api/settings` 🔒

| Method | Path               | Description                                        |
| ------ | ------------------ | -------------------------------------------------- |
| PATCH  | `/profile`         | Change the name                                    |
| PATCH  | `/default-account` | Set or clear the default account                   |
| PATCH  | `/email`           | Change the email; requires the current password    |
| PATCH  | `/password`        | Change the password; requires the current password |

Changing the email or password logs out all other sessions.

### Other

| Method | Path            | Description                           |
| ------ | --------------- | ------------------------------------- |
| GET    | `/api/rates` 🔒 | Latest saved NBU rates and their date |
| GET    | `/api/health`   | Health check                          |

## Project structure

```
prisma/
  *.prisma          # schema, split by model
  migrations/       # SQL migrations
  seed.ts           # test user for development
src/
  config/           # env validation, constants
  docs/             # OpenAPI document
  errors/           # AppError and error codes
  jobs/             # scheduled tasks
  lib/              # Prisma client, mailer, logger, currency conversion
  middlewares/      # auth, rate limiting, language, error handling
  modules/          # features, see below
  routes/           # API router, health check
  app.ts            # Express app
  server.ts         # entry point: starts the server and the jobs
tests/
  unit/
  integration/
```

Each folder in `modules/` is one feature. A request goes through `*.routes.ts` → `*.controller.ts` (validates input, sends the response) → `*.service.ts` (business logic and database). Most modules also have `*.schema.ts` with input schemas, and `*.docs.ts` describes the responses for OpenAPI. Responses are checked against those schemas, so the docs can't drift from the code.

Three jobs run inside the server process, on startup and on schedule (Kyiv time):

- **Exchange rates**, hourly: saves NBU rates to the database. Requests only read the saved rates, so they keep working when NBU is down.
- **Cleanup**, daily at 04:00: deletes expired tokens, invitations and sessions.
- **Demo reset**, daily at 04:10, only with `DEMO_ENABLED=true`: see below.

### Demo user

With `DEMO_ENABLED=true`, visitors can try the app without signing up: `POST /api/auth/demo` logs them in as one shared user, `demo@example.com`. The user has no password, so this endpoint is the only way in.

- On startup and every day the user's data is reset to three accounts and about six months of transactions, dated relative to today.
- The demo user can't change the email or password, or send, accept or decline invitations (`403 DEMO_RESTRICTED`).
- `isDemo` in the user object lets the frontend hide those actions and show a banner.

### Security decisions

- Passwords are hashed with Argon2. Refresh, verification and reset tokens are stored only as hashes.
- Reusing an old refresh token revokes the whole session.
- Login and password reset don't reveal whether an email is registered. Registration does (`409 EMAIL_TAKEN`), so that users know why they can't sign up; rate limits hold back mass probing.
- Rate limit counters are kept in memory: they reset on restart and aren't shared between instances.

## Deployment

- **Hosting:** [Render](https://render.com/), https://money-tracker-service-7s03.onrender.com/api
- **Database:** [Neon](https://neon.com/) (PostgreSQL)
- **Release process:** Render deploys the `main` branch

Build, including dev dependencies (TypeScript and the Prisma CLI are there):

```bash
npm ci --include=dev
npx prisma generate
npm run build
```

Release:

```bash
npx prisma migrate deploy
npm start
```

Before going live:

- Set `NODE_ENV=production`, `FRONTEND_DOMAIN`, `BACKEND_DOMAIN`, `BREVO_API_KEY` and `EMAIL_FROM`.
- Set `TRUST_PROXY` to the exact number of proxies. Too low, and all users share one rate limit; too high, and clients can fake their IP.
- Serve the frontend and the API from the same site, or proxy `/api` through the frontend: the refresh cookie is `SameSite=Strict`.
- Set `DEMO_ENABLED=true` if you want the demo user.
- Use a host that keeps the process running. The jobs don't run while the server sleeps.

# Money Tracker Service

REST API backend for **Money Tracker**, a personal finance app for tracking accounts, income and expenses across multiple currencies.

> **Status:** in development, not deployed yet.

## Features

- **Authentication**: email/password registration and login, short-lived JWT access tokens, rotating refresh tokens in an `httpOnly` cookie, server-side sessions with revocation and refresh-token reuse detection
- **Accounts**: CRUD for cards, cash, savings and other accounts, with archiving and an "include in total" flag
- **Total balance**: sum across accounts converted to the user's base currency using official [NBU](https://bank.gov.ua/) exchange rates (UAH, USD, EUR). A background job fetches the rates hourly and stores them in the database, so requests never wait for NBU and keep working on the last saved rates while it's down
- **Categories**: income and expense categories, with a default set created for every new user
- **Transactions**: CRUD, plus filtering by account, category, type, date range, amount range and text search, with pagination
- **Security**: Argon2 password hashing, rate limiting on login and registration, request validation with Zod

## Tech stack

| Layer      | Technology                                     |
| ---------- | ---------------------------------------------- |
| Runtime    | Node.js, TypeScript (ES modules)               |
| Framework  | Express 5                                      |
| Database   | PostgreSQL 16, Prisma 7 (`@prisma/adapter-pg`) |
| Auth       | `jose` (JWT), `argon2`, `cookie-parser`        |
| Validation | Zod 4                                          |
| Dev tools  | `tsx`, Docker Compose                          |

## Getting started

### Prerequisites

- Node.js 20+
- npm
- Docker (for the local PostgreSQL database)

### 1. Install dependencies

```bash
npm install
```

### 2. Start the database

```bash
docker compose up -d
```

This starts PostgreSQL 16 on **localhost:5433** (user `postgres`, password `postgres`, database `mydb`).

### 3. Configure environment variables

Copy the example file and fill it in:

```bash
cp .env.example .env
```

| Variable            | Required | Default                 | Description                                              |
| ------------------- | -------- | ----------------------- | -------------------------------------------------------- |
| `DATABASE_URL`      | yes      | —                       | PostgreSQL connection string                             |
| `JWT_ACCESS_SECRET` | yes      | —                       | Secret for signing access tokens, at least 32 characters |
| `PORT`              | no       | `3000`                  | Port the API listens on                                  |
| `NODE_ENV`          | no       | `development`           | `development`, `test` or `production`                    |
| `JWT_EXPIRES_IN`    | no       | `15m`                   | Access token lifetime                                    |
| `REFRESH_TTL_DAYS`  | no       | `30`                    | Refresh token lifetime, in days                          |
| `SESSION_MAX_DAYS`  | no       | `90`                    | Maximum session lifetime, in days                        |
| `FRONTEND_DOMAIN`   | no       | `http://localhost:5173` | Frontend origin, allowed by CORS                         |
| `BACKEND_DOMAIN`    | no       | `http://localhost:4000` | Public URL of this API                                   |
| `LOG_LEVEL`         | no       | `info`                  | `debug`, `info`, `warn` or `error`                       |
| `API_DOCS`          | no       | off in `production`     | `true`/`false`: Swagger UI (`/docs`), `/openapi.json`    |
| `BREVO_API_KEY`     | no       | —                       | Brevo API key; not set: emails are printed to the log    |
| `EMAIL_FROM`        | no       | `no-reply@example.com`  | Sender address, must be verified in Brevo                |
| `EMAIL_FROM_NAME`   | no       | `Money Tracker`         | Sender name                                              |

Example for local development:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5433/mydb
PORT=4000
JWT_ACCESS_SECRET=replace-with-a-random-string-of-at-least-32-chars
FRONTEND_DOMAIN=http://localhost:5173
BACKEND_DOMAIN=http://localhost:4000
```

### 4. Set up the database

```bash
npx prisma migrate dev     # apply migrations and generate the Prisma client
npx prisma db seed         # create default data and a test user (non-production only)
```

The seed creates a test user you can log in with:

- **Email:** `test@example.com`
- **Password:** `password123`

### 5. Run the server

```bash
npm run dev
```

The API is available at `http://localhost:4000/api` (or whichever `PORT` you set). Check it with:

```bash
curl http://localhost:4000/api/health
```

## Scripts

| Command         | Description                                   |
| --------------- | --------------------------------------------- |
| `npm run dev`   | Start the dev server with hot reload (`tsx`)  |
| `npm run build` | Compile TypeScript to `dist/`                 |
| `npm start`     | Run the compiled server from `dist/server.js` |

## API overview

All endpoints are under `/api`. Protected endpoints need an `Authorization: Bearer <accessToken>` header.

Responses use a common shape:

```json
{ "success": true, "data": {} }
```

### Auth: `/api/auth`

| Method | Path        | Auth | Description                                          |
| ------ | ----------- | ---- | ---------------------------------------------------- |
| POST   | `/register` | —    | Register; returns `accessToken`, sets refresh cookie |
| POST   | `/login`    | —    | Log in; returns `accessToken`, sets refresh cookie   |
| POST   | `/refresh`  | —    | Exchange the refresh cookie for a new access token   |
| POST   | `/logout`   | —    | Revoke the session and clear the refresh cookie      |
| GET    | `/me`       | yes  | Current user                                         |

The refresh token is stored in an `httpOnly` cookie scoped to `/api/auth`, so the frontend must send requests with `credentials: "include"`.

Whether an email is registered: login and password reset don't reveal it. Both give the same response for any email and take the same time: login checks the password against a dummy Argon2 hash when there is no real one, and the reset email is sent in the background. Registration reveals it on purpose (`409 EMAIL_TAKEN`), so the user knows why they can't sign up. Mass probing is held back by the per-IP rate limits on login and registration.

### Accounts: `/api/accounts` (auth required)

| Method | Path     | Description                                     |
| ------ | -------- | ----------------------------------------------- |
| GET    | `/`      | List accounts. Query: `type`, `includeArchived` |
| POST   | `/`      | Create an account                               |
| GET    | `/total` | Total balance in the user's base currency       |
| GET    | `/:id`   | Get an account                                  |
| PATCH  | `/:id`   | Update an account (currency can't be changed)   |
| DELETE | `/:id`   | Delete an account                               |

### Categories: `/api/categories` (auth required)

| Method | Path   | Description                    |
| ------ | ------ | ------------------------------ |
| GET    | `/`    | List categories. Query: `type` |
| POST   | `/`    | Create a category              |
| GET    | `/:id` | Get a category                 |
| PATCH  | `/:id` | Update a category              |
| DELETE | `/:id` | Delete a category              |

### Transactions: `/api/transactions` (auth required)

| Method | Path   | Description          |
| ------ | ------ | -------------------- |
| GET    | `/`    | List transactions    |
| POST   | `/`    | Create a transaction |
| GET    | `/:id` | Get a transaction    |
| PATCH  | `/:id` | Update a transaction |
| DELETE | `/:id` | Delete a transaction |

### Rates: `/api/rates` (auth required)

| Method | Path | Description                                            |
| ------ | ---- | ------------------------------------------------------ |
| GET    | `/`  | Latest saved NBU rates (UAH per 1 unit) and their date |

Query parameters for `GET /api/transactions` (all optional, ranges are inclusive):

| Param                    | Example                   |
| ------------------------ | ------------------------- |
| `accountIds`             | `?accountIds=uuid1,uuid2` |
| `categoryIds`            | `?categoryIds=uuid1`      |
| `type`                   | `EXPENSE` or `INCOME`     |
| `from`, `to`             | `2026-11-01`              |
| `minAmount`, `maxAmount` | `100`, `500`              |
| `search`                 | `coffee`                  |
| `page`, `limit`          | `1`, `20` (max 100)       |

Amounts are always positive: whether a transaction is income or expense comes from its category type.

## Project structure

```
prisma/
  *.prisma            # schema, split by model
  migrations/         # SQL migrations
  seed.ts             # seed script
src/
  config/             # env validation, constants
  errors/             # AppError
  jobs/               # scheduled tasks: cleanup of expired records, NBU rates
  lib/                # Prisma client, currency conversion
  middlewares/        # auth, rate limiting, error handling
  modules/
    auth/             # routes, controller, service, schemas
    accounts/
    categories/
    transactions/
  routes/             # API router, health check
  app.ts              # Express app
  server.ts           # entry point
```

## Deployment

Not deployed yet.

## License

ISC

# Contacts REST API

A Node.js REST API for managing contacts in MongoDB, built as part of the GoIT Node.js course.

## Tech stack

- Node.js and Express
- MongoDB Atlas and Mongoose
- bcrypt, cookie-parser, CORS, Pino HTTP, http-errors, and Joi
- ESLint, Prettier, and Nodemon

## Getting started

Requires Node.js 22.16 or later and a MongoDB Atlas database.

```bash
npm ci
cp .env.example .env
npm run dev
```

Set the environment variables in `.env` before starting the server:

| Variable              | Description                                                        |
| --------------------- | ------------------------------------------------------------------ |
| `PORT`                | HTTP port (defaults to `3000`)                                     |
| `MONGODB_USER`        | MongoDB database username                                          |
| `MONGODB_PASSWORD`    | MongoDB database password                                          |
| `MONGODB_URL`         | Atlas cluster hostname, without the URI scheme                     |
| `MONGODB_DB`          | Database name                                                      |
| `MONGODB_DNS_SERVERS` | Optional comma-separated DNS resolver addresses                    |
| `NODE_ENV`            | Use `production` on HTTPS deployment; `development` for local HTTP |

Use a separate database (for example, `contacts_hw5`) for this authentication-enabled version when older public API versions are deployed against `contacts`. This prevents newly created private contacts from being exposed by the older services. The application uses the `users`, `sessions`, and `contacts` collections; new users start with an empty contact list. Never commit the `.env` file.

## Authentication

| Method | Endpoint         | Success | Body / credentials                 |
| ------ | ---------------- | ------- | ---------------------------------- |
| POST   | `/auth/register` | 201     | JSON: name, email, password        |
| POST   | `/auth/login`    | 200     | JSON: email, password              |
| POST   | `/auth/refresh`  | 200     | refreshToken and sessionId cookies |
| POST   | `/auth/logout`   | 204     | refreshToken and sessionId cookies |

Passwords are hashed with bcrypt; registration never returns the password. Duplicate email returns 409, invalid login returns 401. Login replaces the previous session and returns an access token (15 minutes) in the response body; the refresh token and session ID are stored in HTTP-only cookies (30 days). Refresh rotates both tokens and removes the previous session. Logout removes the session and clears both cookies.

All contact endpoints require `Authorization: Bearer <accessToken>`. Use Postman Bearer Token authorization and the cookie jar for refresh/logout. Cookies use SameSite=Lax and Secure under `NODE_ENV=production`; this configuration targets the course API / same-site usage. A cross-site browser frontend requires explicit CORS, cookie and CSRF configuration.

## API endpoints

| Method | Endpoint               | Success       |
| ------ | ---------------------- | ------------- |
| GET    | `/contacts`            | 200           |
| GET    | `/contacts/:contactId` | 200           |
| POST   | `/contacts`            | 201           |
| PATCH  | `/contacts/:contactId` | 200           |
| DELETE | `/contacts/:contactId` | 204 (no body) |

Each contact belongs to the authenticated user. The API sets userId on creation, never accepts it from the body, and scopes all queries (including list counts) to that user. A missing or another user's contact returns 404.

POST expects a JSON body with `name`, `phoneNumber`, and `contactType` (`work`, `home`, or `personal`). Optional fields include `email` and `isFavourite`. PATCH accepts partial changes to those fields.

POST and PATCH validate string lengths (3–20 characters), field types, and allowed contact types. Unknown fields and invalid bodies return HTTP 400. Invalid IDs, missing contacts, and unknown routes return HTTP 404.

### List query parameters

| Parameter     | Description                   | Default |
| ------------- | ----------------------------- | ------- |
| `page`        | Positive page number          | 1       |
| `perPage`     | Positive page size            | 10      |
| `sortBy`      | Contact field, e.g. `name`    | `_id`   |
| `sortOrder`   | `asc` or `desc`               | `asc`   |
| `type`        | `work`, `home`, or `personal` | All     |
| `isFavourite` | `true` or `false`             | All     |

Example: `GET /contacts?page=2&perPage=4&sortBy=name&sortOrder=asc&type=personal&isFavourite=false`.

The response's `data` object contains the contact array in `data`, plus `page`, `perPage`, `totalItems`, `totalPages`, `hasPreviousPage`, and `hasNextPage`. Counts reflect active filters; an empty result has one page and no previous or next page. Invalid query options fall back to defaults or omit the invalid filter.

## Scripts

| Command                | Description                  |
| ---------------------- | ---------------------------- |
| `npm run dev`          | Start the development server |
| `npm start`            | Start the production server  |
| `npm run lint`         | Run ESLint                   |
| `npm run format:check` | Check code formatting        |
| `npm test`             | Run API and model tests      |

The automated tests exercise HTTP endpoints with mocked database operations, real bcrypt hashing, schema validation, session rotation and two-user contact isolation.

## Project structure

```text
src/
├── constants/
├── controllers/
├── db/
│   ├── models/
│   └── initMongoConnection.js
├── middlewares/
├── routers/
├── services/
├── utils/
├── validation/
├── index.js
└── server.js
test/
```

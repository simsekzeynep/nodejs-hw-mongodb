# Contacts REST API

A Node.js REST API for managing contacts in MongoDB, built as part of the GoIT Node.js course.

## Tech stack

- Node.js and Express
- MongoDB Atlas and Mongoose
- bcrypt, cookie-parser, CORS, Pino HTTP, http-errors, and Joi
- Nodemailer, Brevo SMTP, jsonwebtoken, and Handlebars
- Multer, file-type, and Cloudinary
- ESLint, Prettier, and Nodemon

## Getting started

Requires Node.js 22.16 or later and a MongoDB Atlas database.

```bash
npm ci
cp .env.example .env # only if .env does not already exist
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

Use `MONGODB_DB=contacts_hw6` for this version when keeping earlier homework services live. It also separates the HW6 test accounts, sessions, and contacts from HW5. Do not replace an existing .env with the example. Never commit real credentials.

### Email and image environment variables

| Variable        | Description                                                             |
| --------------- | ----------------------------------------------------------------------- |
| `SMTP_HOST`     | Brevo relay host, `smtp-relay.brevo.com`                                |
| `SMTP_PORT`     | `587` locally; try `2525` on Render Free (ports 25, 465, 587 blocked)   |
| `SMTP_USER`     | SMTP login shown in Brevo                                               |
| `SMTP_PASSWORD` | Brevo SMTP key (not account password or REST API key)                   |
| `SMTP_FROM`     | Sender email registered and configured in Brevo                         |
| `JWT_SECRET`    | Independent high-entropy secret for signing reset tokens                |
| `APP_DOMAIN`    | Trusted frontend base URL; course example: `http://localhost:3000/auth` |
| `CLOUD_NAME`    | Cloudinary cloud name                                                   |
| `API_KEY`       | Cloudinary API key                                                      |
| `API_SECRET`    | Cloudinary API secret                                                   |

Generate a strong JWT signing secret locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep it private. Configure provider credentials directly in .env and Render. See [Render outbound connections](https://render.com/docs/outbound-connections), [Brevo SMTP ports](https://help.brevo.com/hc/en-us/articles/10905415650322-Which-SMTP-port-should-I-use-Port-587-465-or-2525) and [Cloudinary Node.js upload](https://cloudinary.com/documentation/node_image_and_video_upload). SMTP delivery on Render must be verified with the actual account.

## Authentication

| Method | Endpoint                 | Success | Body / credentials                 |
| ------ | ------------------------ | ------- | ---------------------------------- |
| POST   | `/auth/register`         | 201     | JSON: name, email, password        |
| POST   | `/auth/login`            | 200     | JSON: email, password              |
| POST   | `/auth/refresh`          | 200     | refreshToken and sessionId cookies |
| POST   | `/auth/logout`           | 204     | refreshToken and sessionId cookies |
| POST   | `/auth/send-reset-email` | 200     | JSON: email                        |
| POST   | `/auth/reset-pwd`        | 200     | JSON: token, password              |

Passwords are hashed with bcrypt; registration never returns the password. Duplicate email returns 409, invalid login returns 401. Login replaces the previous session and returns an access token (15 minutes) in the response body; the refresh token and session ID are stored in HTTP-only cookies (30 days). Refresh rotates both tokens and removes the previous session. Logout removes the session and clears both cookies.

All contact endpoints require `Authorization: Bearer <accessToken>`. Use Postman Bearer Token authorization and the cookie jar for refresh/logout. Cookies use SameSite=Lax and Secure under `NODE_ENV=production`; this configuration targets the course API / same-site usage. A cross-site browser frontend requires explicit CORS, cookie and CSRF configuration.

### Password reset

1. Register an account with an inbox you control.
2. POST `/auth/send-reset-email` with `{"email":"your-test-email@example.com"}`.
3. Open the email; copy the token from the reset link's query parameter (do not share it). The link has the form `APP_DOMAIN/reset-password?token=...`.
4. Within five minutes, POST `/auth/reset-pwd` with `{"token":"<reset JWT>","password":"<new password>"}`.
5. Old sessions are removed; login with the new password.

These routes use Joi, a signed five-minute JWT, bcrypt and Nodemailer/Handlebars. Reset tokens are bound to the current password using an HMAC claim and a conditional DB update, so previously issued links cannot reset the password again after success. Password reset and session deletion are separate DB operations; full transactional session revocation and rate limiting are further production-hardening work. The specified 404 for an unknown email reveals account existence; a generic response would be preferable in production. The exact course messages are returned. The API does not host a frontend reset page, so a backend-only deployment may return 404 for the browser GET to that page; use the POST route in Postman for testing.

## API endpoints

| Method | Endpoint               | Success       |
| ------ | ---------------------- | ------------- |
| GET    | `/contacts`            | 200           |
| GET    | `/contacts/:contactId` | 200           |
| POST   | `/contacts`            | 201           |
| PATCH  | `/contacts/:contactId` | 200           |
| DELETE | `/contacts/:contactId` | 204 (no body) |

Each contact belongs to the authenticated user. The API sets userId on creation, never accepts it from the body, and scopes all queries (including list counts) to that user. A missing or another user's contact returns 404.

POST accepts JSON or multipart/form-data with `name`, `phoneNumber`, and `contactType` (`work`, `home`, or `personal`). Optional fields include `email` and `isFavourite`. PATCH accepts partial changes to those fields. Both routes also accept a single optional file named `photo` in multipart/form-data. The server uploads it to Cloudinary and stores the returned HTTPS URL in `photo`; without a photo it defaults to null. A PATCH without a new file retains the old photo. Supplied JSON photo URLs and userId fields are rejected. Multipart `isFavourite` accepts the exact text `true` or `false` and converts it before Joi validation.

In Postman choose Body → form-data, use Text for contact fields and File for `photo`; keep Bearer Token authentication and let Postman set the multipart boundary. Accepted file formats are JPEG, PNG, WebP, and GIF (up to 5 MiB), checked using both declared MIME and file signature; Cloudinary performs image processing and decoding. Uploads are temporarily stored in ignored `temp/` and cleaned on handled success/failure. A new Cloudinary asset is removed on an unsuccessful database write where possible. Old replaced/deleted assets are not automatically removed; use an asset lifecycle policy for production. Cloudinary's ordinary delivery URLs are public, so private/contact-sensitive images require a different access-control design; use only synthetic photos in this educational project.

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

The automated tests exercise HTTP endpoints with mocked database and provider operations, real bcrypt hashing/JWT verification, real multipart parsing and file signature checks, password reset, session revocation, media URL persistence, error cleanup, schema validation and previous auth/CRUD behavior. Real Brevo and Cloudinary credentials are not needed for automated tests; actual provider delivery and upload must be tested separately.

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
├── templates/
├── utils/
├── validation/
├── index.js
└── server.js
test/
```

## OpenAPI documentation (HW7)

The documentation describes the existing Contacts and Auth HTTP endpoints
without changing their business logic. Source files are split into
`docs/openapi.yaml` and `swagger/components` / `swagger/paths`;
`docs/swagger.json` is the generated bundle served by Swagger UI.

```bash
npm ci
npm run lint-docs
npm run build-docs
npm run dev
```

Open [Swagger UI](http://localhost:3000/api-docs/). The documentation is public;
the contact endpoints are still protected. Expand `POST /auth/login` and
use your own test user credentials. Copy the returned accessToken into
**Authorize** (bearerAuth), then test the contacts endpoints. Select
`multipart/form-data` for photo uploads or `application/json` for requests
without files. Same-origin browser requests send the HTTP-only session cookies
for refresh/logout; they cannot be set manually by JavaScript.

For Redoc's separate preview, run `npm run preview-docs`. The course uses
the Redocly CLI 1.x `preview-docs` command; this version is pinned and the
API alias is passed explicitly so that the command works with our config.
The CLI is a development dependency, while swagger-ui-express is a runtime
dependency. The local development server, current origin, and deployed HW7 URL are listed
as OpenAPI servers. The deployed Swagger UI is available at
[Render /api-docs](https://nodejs-hw7-swagger-h6ik.onrender.com/api-docs/).

Render Build Command: `npm ci --include=dev && npm run build`. The build
must install the dev-only CLI even when NODE_ENV=production.
Start Command: `npm run start`. The app remains JavaScript and does not need
TypeScript compilation. Use the same provider environment variable names
as HW6; create the HW7 deployment separately to preserve earlier homework
URLs. Use a separate contacts_hw7 database and test user so that previous
homework data and sessions are unaffected.

The API retains the HW6 session and password-reset implementation. HW7 does
not add Google OAuth, which is course material but not a homework requirement.

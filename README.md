# Contacts REST API

A Node.js REST API for managing contacts in MongoDB, built as part of the GoIT Node.js course.

## Tech stack

- Node.js and Express
- MongoDB Atlas and Mongoose
- CORS, Pino HTTP, http-errors, and Joi
- ESLint, Prettier, and Nodemon

## Getting started

Requires Node.js 22.16 or later and a MongoDB Atlas database.

```bash
npm ci
cp .env.example .env
npm run dev
```

Set the environment variables in `.env` before starting the server:

| Variable              | Description                                     |
| --------------------- | ----------------------------------------------- |
| `PORT`                | HTTP port (defaults to `3000`)                  |
| `MONGODB_USER`        | MongoDB database username                       |
| `MONGODB_PASSWORD`    | MongoDB database password                       |
| `MONGODB_URL`         | Atlas cluster hostname, without the URI scheme  |
| `MONGODB_DB`          | Database name                                   |
| `MONGODB_DNS_SERVERS` | Optional comma-separated DNS resolver addresses |

Use the `contacts` collection in the configured database. Never commit the `.env` file.

## API endpoints

| Method | Endpoint               | Success       |
| ------ | ---------------------- | ------------- |
| GET    | `/contacts`            | 200           |
| GET    | `/contacts/:contactId` | 200           |
| POST   | `/contacts`            | 201           |
| PATCH  | `/contacts/:contactId` | 200           |
| DELETE | `/contacts/:contactId` | 204 (no body) |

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

The automated tests exercise HTTP endpoints with mocked database operations and validate the contact schema.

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

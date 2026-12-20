# Contacts REST API

A Node.js REST API for managing contacts in MongoDB, built as part of the GoIT Node.js course.

## Tech stack

- Node.js and Express
- MongoDB Atlas and Mongoose
- CORS, Pino HTTP, and http-errors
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

Missing contacts and unknown routes return HTTP 404. Unexpected errors are handled centrally.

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
├── controllers/
├── db/
│   ├── models/
│   └── initMongoConnection.js
├── middlewares/
├── routers/
├── services/
├── utils/
├── index.js
└── server.js
test/
```

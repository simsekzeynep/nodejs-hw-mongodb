# Contacts REST API

A Node.js REST API for retrieving contact records from MongoDB, built as part of the GoIT Node.js course.

## Tech stack

- Node.js and Express
- MongoDB Atlas and Mongoose
- CORS and Pino HTTP
- ESLint, Prettier, and Nodemon

## Getting started

Requires Node.js 22.16 or later and a MongoDB Atlas database.

```bash
npm ci
cp .env.example .env
npm run dev
```

Configure the environment variables in `.env` before starting the application:

| Variable              | Description                                     |
| --------------------- | ----------------------------------------------- |
| `PORT`                | HTTP port (defaults to `3000`)                  |
| `MONGODB_USER`        | MongoDB database username                       |
| `MONGODB_PASSWORD`    | MongoDB database password                       |
| `MONGODB_URL`         | Atlas cluster hostname, without the URI scheme  |
| `MONGODB_DB`          | Database name                                   |
| `MONGODB_DNS_SERVERS` | Optional comma-separated DNS resolver addresses |

Import the provided contact dataset into the `contacts` collection in the configured database. Never commit the `.env` file.

## API endpoints

| Method | Endpoint               | Description              |
| ------ | ---------------------- | ------------------------ |
| GET    | `/contacts`            | Retrieve all contacts    |
| GET    | `/contacts/:contactId` | Retrieve a contact by ID |

Successful requests return HTTP 200 with a JSON response containing `status`, `message`, and `data`. Unknown routes and missing contacts return HTTP 404.

## Scripts

| Command                | Description                  |
| ---------------------- | ---------------------------- |
| `npm run dev`          | Start the development server |
| `npm start`            | Start the production server  |
| `npm run lint`         | Run ESLint                   |
| `npm run format:check` | Check code formatting        |
| `npm test`             | Run API and model tests      |

The automated tests exercise the HTTP endpoints with mocked database queries and validate the contact schema.

## Project structure

```text
src/
├── controllers/
├── db/
│   ├── models/
│   └── initMongoConnection.js
├── services/
├── index.js
└── server.js
test/
```

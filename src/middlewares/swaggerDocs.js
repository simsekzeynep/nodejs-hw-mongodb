import { readFileSync } from 'node:fs';
import createHttpError from 'http-errors';
import swaggerUI from 'swagger-ui-express';
import { SWAGGER_PATH } from '../constants/index.js';

export const swaggerDocs = () => {
  try {
    const swaggerDoc = JSON.parse(readFileSync(SWAGGER_PATH, 'utf8'));
    return [
      ...swaggerUI.serve,
      swaggerUI.setup(swaggerDoc, {
        customSiteTitle: 'Contacts API | Swagger UI',
        swaggerOptions: { persistAuthorization: false },
      }),
    ];
  } catch {
    return (_req, _res, next) =>
      next(createHttpError(500, "Can't load swagger docs", { expose: true }));
  }
};

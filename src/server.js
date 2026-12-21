import express from 'express';
import cors from 'cors';
import pinoHttp from 'pino-http';
import cookieParser from 'cookie-parser';
import router from './routers/index.js';
import { notFoundHandler } from './middlewares/notFoundHandler.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { swaggerDocs } from './middlewares/swaggerDocs.js';

export const setupServer = () => {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(
    pinoHttp({
      serializers: {
        req(request) {
          // Query strings can contain reset links. Log only the path.
          return { ...request, url: request.url?.split('?')[0] };
        },
      },
      redact: [
        'req.query.token',
        'req.headers.referer',
        'req.headers.referrer',
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
      ],
    }),
  );
  app.use(cors());
  app.use(express.json());
  app.use(cookieParser());

  app.use('/api-docs', swaggerDocs());
  app.use(router);
  app.use(notFoundHandler);
  app.use(errorHandler);

  const server = app.listen(PORT, '0.0.0.0', (error) => {
    if (error) throw error;
    console.log(`Server is running on port ${server.address().port}`);
  });

  return server;
};

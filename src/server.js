import express from 'express';
import cors from 'cors';
import pinoHttp from 'pino-http';
import contactsRouter from './routers/contacts.js';
import { notFoundHandler } from './middlewares/notFoundHandler.js';
import { errorHandler } from './middlewares/errorHandler.js';

export const setupServer = () => {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(pinoHttp());
  app.use(cors());
  app.use(express.json());

  app.use('/contacts', contactsRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);

  const server = app.listen(PORT, '0.0.0.0', (error) => {
    if (error) throw error;
    console.log(`Server is running on port ${server.address().port}`);
  });

  return server;
};

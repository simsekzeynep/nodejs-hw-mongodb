import express from 'express';
import cors from 'cors';
import pinoHttp from 'pino-http';
import {
  getContactsController,
  getContactByIdController,
} from './controllers/contacts.js';

export const setupServer = () => {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(cors());
  app.use(pinoHttp());

  app.get('/contacts', getContactsController);
  app.get('/contacts/:contactId', getContactByIdController);

  app.use((req, res) => {
    res.status(404).json({ message: 'Not found' });
  });

  app.use((err, req, res, next) => {
    req.log.error({ err }, 'Request failed');
    if (res.headersSent) return next(err);
    res.status(500).json({ message: 'Internal server error' });
  });

  const server = app.listen(PORT, '0.0.0.0', (error) => {
    if (error) throw error;
    console.log(`Server is running on port ${server.address().port}`);
  });

  return server;
};

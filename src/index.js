import 'dotenv/config';
import { initMongoConnection } from './db/initMongoConnection.js';
import { setupServer } from './server.js';

const bootstrap = async () => {
  await initMongoConnection();
  setupServer();
};

bootstrap().catch((error) => {
  console.error('Application failed to start:', error.message);
  process.exitCode = 1;
});

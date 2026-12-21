import 'dotenv/config';
import { initMongoConnection } from './db/initMongoConnection.js';
import { setupServer } from './server.js';
import { TEMP_UPLOAD_DIR, createDirIfNotExists } from './utils/uploadFiles.js';

const bootstrap = async () => {
  await initMongoConnection();
  await createDirIfNotExists(TEMP_UPLOAD_DIR);
  setupServer();
};

bootstrap().catch((error) => {
  console.error('Application failed to start:', error.message);
  process.exitCode = 1;
});

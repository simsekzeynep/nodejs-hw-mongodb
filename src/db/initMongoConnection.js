import dns from 'node:dns';
import mongoose from 'mongoose';
import { UsersCollection } from './models/user.js';
import { SessionsCollection } from './models/session.js';

export const initMongoConnection = async () => {
  if (process.env.MONGODB_DNS_SERVERS) {
    dns.setServers(process.env.MONGODB_DNS_SERVERS.split(','));
  }
  const { MONGODB_USER, MONGODB_PASSWORD, MONGODB_URL, MONGODB_DB } =
    process.env;

  if (!MONGODB_USER || !MONGODB_PASSWORD || !MONGODB_URL || !MONGODB_DB) {
    throw new Error('Missing MongoDB environment variables');
  }

  const user = encodeURIComponent(MONGODB_USER);
  const password = encodeURIComponent(MONGODB_PASSWORD);
  const database = encodeURIComponent(MONGODB_DB);
  const uri = `mongodb+srv://${user}:${password}@${MONGODB_URL}/${database}?retryWrites=true&w=majority`;

  await mongoose.connect(uri);
  await Promise.all([UsersCollection.init(), SessionsCollection.init()]);
  console.log('Mongo connection successfully established!');
};

import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './config/env.js';

mongoose.set('strictQuery', true);

export async function connectDB(uri = env.MONGODB_URI) {
  if (env.DNS_SERVERS.length) dns.setServers(env.DNS_SERVERS);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  const { host, name } = mongoose.connection;
  console.log(`[db] connected to ${host}/${name}`);
  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.disconnect();
}

/** 'up' when the driver has a live connection, otherwise 'down'. */
export function dbStatus() {
  return mongoose.connection.readyState === 1 ? 'up' : 'down';
}

import mongoose from 'mongoose';
import env from '../config/env.js';

mongoose.set('sanitizeFilter', true);

export async function connectDb(uri = env.MONGODB_URI) {
  await mongoose.connect(uri);
  return mongoose.connection;
}

export async function disconnectDb() {
  await mongoose.disconnect();
}

import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDb, disconnectDb } from '../../src/db/connect.js';

let mongoServer;
let testUri;

async function initModels() {
  await Promise.all(
    mongoose.modelNames().map((name) => mongoose.model(name).init()),
  );
}

export async function startTestDb() {
  mongoServer = await MongoMemoryServer.create();
  testUri = mongoServer.getUri('hisaab_test');
  await connectDb(testUri);
  await initModels();
}

export async function connectTestDb() {
  if (!testUri) throw new Error('Test database has not been started');
  await connectDb(testUri);
  await initModels();
}

export async function disconnectTestDb() {
  if (mongoose.connection.readyState !== 0) {
    await disconnectDb();
  }
}

export async function clearTestDb() {
  const { collections } = mongoose.connection;
  await Promise.all(
    Object.values(collections).map((collection) => collection.deleteMany({})),
  );
}

export async function stopTestDb() {
  await disconnectTestDb();
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = undefined;
    testUri = undefined;
  }
}

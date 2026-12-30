import "server-only";
import { MongoClient, type Db } from "mongodb";

const globalForMongo = globalThis as typeof globalThis & {
  mongoClientPromise?: Promise<MongoClient>;
};

async function getMongoClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error("MONGODB_URI não configurada.");

  globalForMongo.mongoClientPromise ??= new MongoClient(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 8_000,
  }).connect();

  try {
    return await globalForMongo.mongoClientPromise;
  } catch (error) {
    globalForMongo.mongoClientPromise = undefined;
    throw error;
  }
}

export async function getMongoDb(): Promise<Db> {
  const client = await getMongoClient();
  const databaseName = process.env.MONGODB_DB?.trim();
  return databaseName ? client.db(databaseName) : client.db();
}

import { MongoClient, type Collection, type Db } from "mongodb";
import type { ImageDoc, MessageDoc, RoomDoc } from "./types.js";

export interface DbContext {
  client: MongoClient;
  db: Db;
  rooms: Collection<RoomDoc>;
  messages: Collection<MessageDoc>;
  images: Collection<ImageDoc>;
}

/** Connects to MongoDB and returns typed collection handles. */
export async function connectDb(uri: string, dbName: string): Promise<DbContext> {
  const client = new MongoClient(uri, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 5000,
  });
  await client.connect();
  const db = client.db(dbName);
  await db.command({ ping: 1 });
  return createDbContext(client, db);
}

/** Wraps an existing MongoClient and Db into a DbContext (useful in tests). */
export function createDbContext(client: MongoClient, db: Db): DbContext {
  return {
    client,
    db,
    rooms: db.collection<RoomDoc>("rooms"),
    messages: db.collection<MessageDoc>("messages"),
    images: db.collection<ImageDoc>("images"),
  };
}

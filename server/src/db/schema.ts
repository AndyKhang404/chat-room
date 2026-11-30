import type { Db } from "mongodb";

async function ensureCollection(
  db: Db,
  name: string,
  validator: Record<string, unknown>
): Promise<void> {
  const existing = await db.listCollections({ name }).toArray();
  if (existing.length === 0) {
    await db.createCollection(name, {
      validator: { $jsonSchema: validator },
      validationLevel: "strict",
      validationAction: "error",
    });
  } else {
    await db.command({
      collMod: name,
      validator: { $jsonSchema: validator },
      validationLevel: "strict",
      validationAction: "error",
    });
  }
}

/** Ensures collections, $jsonSchema validators, and indexes exist. */
export async function ensureSchema(db: Db): Promise<void> {
  await ensureCollection(db, "rooms", {
    bsonType: "object",
    required: ["_id", "name", "description", "icon", "lastSeq", "createdAt"],
    properties: {
      _id: { bsonType: "string" },
      name: { bsonType: "string" },
      description: { bsonType: "string" },
      icon: { enum: ["hash", "code"] },
      themeId: { bsonType: "string" },
      lastSeq: { bsonType: ["int", "long", "double"] },
      createdAt: { bsonType: "date" },
    },
  });

  await ensureCollection(db, "messages", {
    bsonType: "object",
    required: [
      "_id",
      "roomId",
      "seq",
      "clientMessageId",
      "displayName",
      "content",
      "createdAt",
    ],
    properties: {
      _id: { bsonType: "objectId" },
      roomId: { bsonType: "string" },
      seq: { bsonType: ["int", "long", "double"] },
      clientMessageId: { bsonType: "string" },
      displayName: { bsonType: "string" },
      content: {
        bsonType: "object",
        required: ["format", "version", "doc"],
        properties: {
          format: { enum: ["tiptap-json"] },
          version: { bsonType: ["int", "long", "double"] },
          doc: { bsonType: "object" },
        },
      },
      imageId: { bsonType: "string" },
      createdAt: { bsonType: "date" },
      editedAt: { bsonType: "date" },
      recalledAt: { bsonType: "date" },
    },
  });

  await ensureCollection(db, "images", {
    bsonType: "object",
    required: [
      "_id",
      "storageKey",
      "mimeType",
      "size",
      "width",
      "height",
      "originalName",
      "status",
      "createdAt",
    ],
    properties: {
      _id: { bsonType: "string" },
      storageKey: { bsonType: "string" },
      mimeType: { bsonType: "string" },
      size: { bsonType: ["int", "long", "double"] },
      width: { bsonType: ["int", "long", "double"] },
      height: { bsonType: ["int", "long", "double"] },
      originalName: { bsonType: "string" },
      status: { enum: ["unattached", "attached"] },
      messageId: { bsonType: "objectId" },
      createdAt: { bsonType: "date" },
      attachedAt: { bsonType: "date" },
    },
  });

  const messages = db.collection("messages");
  await messages.createIndex(
    { clientMessageId: 1 },
    { unique: true, name: "uniq_clientMessageId" }
  );
  await messages.createIndex(
    { roomId: 1, seq: 1 },
    { unique: true, name: "uniq_room_seq" }
  );

  const images = db.collection("images");
  await images.createIndex(
    { status: 1, createdAt: 1 },
    { name: "idx_images_cleanup" }
  );
}

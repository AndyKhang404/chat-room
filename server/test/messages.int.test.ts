import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { MongoClient } from "mongodb";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDbContext, type DbContext } from "../src/db/mongo.js";
import { ensureSchema } from "../src/db/schema.js";
import { seedRooms } from "../src/db/seed.js";
import { FaultController } from "../src/dev/faults.js";
import { uploadImage } from "../src/images/service.js";
import { cleanupExpiredImages } from "../src/jobs/cleanupImages.js";
import {
  editMessage,
  getHistoryAfter,
  getHistoryPage,
  recallMessage,
  sendMessage,
} from "../src/messages/service.js";
import { setRoomTheme } from "../src/rooms/service.js";
import { LocalStorageDriver } from "../src/storage/local.js";

const sampleContent = (text: string) => ({
  format: "tiptap-json" as const,
  version: 1,
  doc: {
    type: "doc" as const,
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  },
});

describe("messages & images integration", { timeout: 60000 }, () => {
  let replSet: MongoMemoryReplSet;
  let client: MongoClient;
  let db: DbContext;
  let tmpDir: string;
  let storage: LocalStorageDriver;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    client = new MongoClient(replSet.getUri());
    await client.connect();
    db = createDbContext(client, client.db("roomly_test"));
    await ensureSchema(db.db);
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "roomly-test-"));
    storage = new LocalStorageDriver(tmpDir);
  });

  beforeEach(async () => {
    await db.messages.deleteMany({});
    await db.images.deleteMany({});
    await db.rooms.deleteMany({});
    await seedRooms(db.rooms);
  });

  afterAll(async () => {
    await client.close();
    await replSet.stop();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("deduplicates sequential and concurrent retries with the same clientMessageId", async () => {
    const input = {
      roomId: "chung",
      clientMessageId: "c-dup-1",
      displayName: "An",
      content: sampleContent("Hello"),
    };

    const first = await sendMessage(input, db, storage);
    expect(first.isDuplicate).toBe(false);
    expect(first.message.seq).toBe(1);

    const retry = await sendMessage(input, db, storage);
    expect(retry.isDuplicate).toBe(true);
    expect(retry.message.id).toBe(first.message.id);
    expect(retry.message.seq).toBe(1);

    // Concurrent race with a fresh clientMessageId
    const raceInput = { ...input, clientMessageId: "c-dup-race" };
    const [r1, r2] = await Promise.all([
      sendMessage(raceInput, db, storage),
      sendMessage(raceInput, db, storage),
    ]);
    expect(r1.message.id).toBe(r2.message.id);
    expect(await db.messages.countDocuments({ roomId: "chung" })).toBe(2);
  });

  it("rolls back seq and image attach on injected DB write failure", async () => {
    const faults = new FaultController(true);
    faults.setState({ failWrites: 1 });

    await expect(
      sendMessage(
        {
          roomId: "chung",
          clientMessageId: "c-fail-1",
          displayName: "Binh",
          content: sampleContent("Will fail"),
        },
        db,
        storage,
        faults
      )
    ).rejects.toThrow();

    expect(await db.messages.countDocuments({})).toBe(0);
    const room = await db.rooms.findOne({ _id: "chung" });
    expect(room?.lastSeq).toBe(0);
  });

  it("attaches uploaded image once and rejects reuse", async () => {
    const png = await sharp({
      create: { width: 10, height: 10, channels: 3, background: { r: 0, g: 128, b: 255 } },
    })
      .png()
      .toBuffer();

    const uploaded = await uploadImage({ buffer: png, originalname: "pic.png" }, db, storage);

    const sent = await sendMessage(
      {
        roomId: "web",
        clientMessageId: "c-img-1",
        displayName: "Chi",
        content: sampleContent(""),
        attachment: { id: uploaded.id },
      },
      db,
      storage
    );
    expect(sent.message.attachment?.id).toBe(uploaded.id);
    expect(sent.message.attachment?.width).toBe(10);

    await expect(
      sendMessage(
        {
          roomId: "web",
          clientMessageId: "c-img-2",
          displayName: "Chi",
          content: sampleContent("reuse"),
          attachment: { id: uploaded.id },
        },
        db,
        storage
      )
    ).rejects.toMatchObject({ code: "IMAGE_INVALID" });
  });

  it("returns exact catch-up messages via getHistoryAfter and pages via getHistoryPage", async () => {
    for (let i = 1; i <= 5; i++) {
      await sendMessage(
        {
          roomId: "chung",
          clientMessageId: `c-seq-${i}`,
          displayName: "An",
          content: sampleContent(`Msg ${i}`),
        },
        db,
        storage
      );
    }

    const after2 = await getHistoryAfter("chung", 2, 10, db, storage);
    expect(after2.messages.map((m) => m.seq)).toEqual([3, 4, 5]);
    expect(after2.hasMore).toBe(false);

    const pageBefore4 = await getHistoryPage("chung", 4, 2, db, storage);
    expect(pageBefore4.map((m) => m.seq)).toEqual([2, 3]);
  });

  it("cleans up expired unattached images from DB and storage", async () => {
    const png = await sharp({
      create: { width: 8, height: 8, channels: 3, background: { r: 1, g: 1, b: 1 } },
    })
      .png()
      .toBuffer();

    const uploaded = await uploadImage({ buffer: png, originalname: "old.png" }, db, storage);
    const imgDoc = await db.images.findOne({ _id: uploaded.id });
    expect(imgDoc).not.toBeNull();

    // Backdate createdAt by 48 hours
    await db.images.updateOne(
      { _id: uploaded.id },
      { $set: { createdAt: new Date(Date.now() - 48 * 60 * 60 * 1000) } }
    );

    const count = await cleanupExpiredImages(db, storage, 24);
    expect(count).toBe(1);
    expect(await db.images.findOne({ _id: uploaded.id })).toBeNull();
    await expect(fs.access(storage.resolvePath(imgDoc!.storageKey))).rejects.toThrow();
  });

  it("edits messages with emoji/sanitization, recalls with image cleanup, and persists room theme", async () => {
    const png = await sharp({
      create: { width: 12, height: 12, channels: 3, background: { r: 20, g: 40, b: 60 } },
    })
      .png()
      .toBuffer();

    const uploaded = await uploadImage({ buffer: png, originalname: "att.png" }, db, storage);
    const imgDoc = await db.images.findOne({ _id: uploaded.id });
    expect(imgDoc).not.toBeNull();

    const sent = await sendMessage(
      {
        roomId: "chung",
        clientMessageId: "c-edit-recall",
        displayName: "An",
        content: sampleContent("Hello 👋"),
        attachment: { id: uploaded.id },
      },
      db,
      storage
    );
    expect(sent.message.attachment?.id).toBe(uploaded.id);

    const edited = await editMessage(
      {
        messageId: sent.message.id,
        displayName: "An",
        content: sampleContent("Updated 🎉"),
      },
      db,
      storage
    );
    expect(edited.editedAt).toBeTypeOf("number");
    expect(edited.attachment?.id).toBe(uploaded.id);
    expect(edited.content.doc.content?.[0]?.content?.[0]?.text).toBe("Updated 🎉");

    await expect(
      editMessage(
        {
          messageId: sent.message.id,
          displayName: "Binh",
          content: sampleContent("Nope"),
        },
        db,
        storage
      )
    ).rejects.toMatchObject({ code: "VALIDATION" });

    const recalled = await recallMessage(
      { messageId: sent.message.id, displayName: "An" },
      db,
      storage
    );
    expect(recalled.recalledAt).toBeTypeOf("number");
    expect(recalled.attachment).toBeUndefined();
    expect(recalled.content.doc.content).toEqual([]);
    expect(await db.images.findOne({ _id: uploaded.id })).toBeNull();
    await expect(fs.access(storage.resolvePath(imgDoc!.storageKey))).rejects.toThrow();

    const history = await getHistoryPage("chung", undefined, 10, db, storage);
    expect(history[0]?.recalledAt).toBeTypeOf("number");
    expect(history[0]?.attachment).toBeUndefined();

    const themeResult = await setRoomTheme({ roomId: "chung", themeId: "mint" }, db);
    expect(themeResult).toEqual({ roomId: "chung", themeId: "mint" });
    const roomDoc = await db.rooms.findOne({ _id: "chung" });
    expect(roomDoc?.themeId).toBe("mint");
  });
});


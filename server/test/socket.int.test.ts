import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { MongoClient } from "mongodb";
import { io as ioc, type Socket } from "socket.io-client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDbContext, type DbContext } from "../src/db/mongo.js";
import { ensureSchema } from "../src/db/schema.js";
import { seedRooms } from "../src/db/seed.js";
import { createApp } from "../src/http/app.js";
import { attachSocketServer } from "../src/realtime/socket.js";
import { LocalStorageDriver } from "../src/storage/local.js";

function content(text: string) {
  return {
    format: "tiptap-json" as const,
    version: 1,
    doc: {
      type: "doc" as const,
      content: [{ type: "paragraph", content: [{ type: "text", text }] }],
    },
  };
}

function connectClient(url: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = ioc(url, { transports: ["websocket"] });
    s.once("connect", () => resolve(s));
    s.once("connect_error", reject);
  });
}

describe("socket.io room isolation & acks", { timeout: 60000 }, () => {
  let replSet: MongoMemoryReplSet;
  let client: MongoClient;
  let db: DbContext;
  let tmpDir: string;
  let httpServer: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    client = new MongoClient(replSet.getUri());
    await client.connect();
    db = createDbContext(client, client.db("roomly_sock_test"));
    await ensureSchema(db.db);
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "roomly-sock-"));
    const storage = new LocalStorageDriver(tmpDir);

    const app = createApp({ db, storage });
    httpServer = http.createServer(app);
    attachSocketServer({ httpServer, db, storage });
    await new Promise<void>((resolve) => httpServer.listen(0, () => resolve()));
    const addr = httpServer.address();
    if (!addr || typeof addr === "string") throw new Error("No port");
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  beforeEach(async () => {
    await db.messages.deleteMany({});
    await db.rooms.deleteMany({});
    await seedRooms(db.rooms);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await client.close();
    await replSet.stop();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("broadcasts only to same-room sockets and rejects unjoined room sends", async () => {
    const s1 = await connectClient(baseUrl);
    const s2 = await connectClient(baseUrl);
    const s3 = await connectClient(baseUrl);

    try {
      await s1.emitWithAck("room:join", { roomId: "chung" });
      await s2.emitWithAck("room:join", { roomId: "chung" });
      await s3.emitWithAck("room:join", { roomId: "web" });

      const s2Received: unknown[] = [];
      const s3Received: unknown[] = [];
      s2.on("message:new", (m) => s2Received.push(m));
      s3.on("message:new", (m) => s3Received.push(m));

      const ack = await s1.emitWithAck("message:send", {
        roomId: "chung",
        clientMessageId: "sock-1",
        displayName: "An",
        content: content("Hi chung"),
      });
      expect(ack.ok).toBe(true);
      expect(ack.message.seq).toBe(1);

      await new Promise((r) => setTimeout(r, 80));
      expect(s2Received).toHaveLength(1);
      expect(s3Received).toHaveLength(0);

      // Forged send from s3 (in "web") targeting "chung" must be rejected
      const forged = await s3.emitWithAck("message:send", {
        roomId: "chung",
        clientMessageId: "sock-forged",
        displayName: "Mallory",
        content: content("Forged"),
      });
      expect(forged.ok).toBe(false);

      // Switching s3 to "chung" leaves "web"
      await s3.emitWithAck("room:join", { roomId: "chung" });
      await s1.emitWithAck("message:send", {
        roomId: "chung",
        clientMessageId: "sock-2",
        displayName: "An",
        content: content("Now s3 gets this"),
      });
      await new Promise((r) => setTimeout(r, 80));
      expect(s3Received).toHaveLength(1);
    } finally {
      s1.disconnect();
      s2.disconnect();
      s3.disconnect();
    }
  });

  it("edits/recalls messages and updates room themes with room isolation & join sync", async () => {
    const s1 = await connectClient(baseUrl);
    const s2 = await connectClient(baseUrl);
    const s3 = await connectClient(baseUrl);

    try {
      await s1.emitWithAck("room:join", { roomId: "chung" });
      await s2.emitWithAck("room:join", { roomId: "chung" });
      await s3.emitWithAck("room:join", { roomId: "web" });

      const s2Updates: Array<{ id: string; editedAt?: number; recalledAt?: number }> = [];
      const s3Updates: unknown[] = [];
      const s2Themes: Array<{ roomId: string; themeId: string }> = [];
      const s3Themes: unknown[] = [];
      s2.on("message:updated", (m) => s2Updates.push(m));
      s3.on("message:updated", (m) => s3Updates.push(m));
      s2.on("room:theme", (t) => s2Themes.push(t));
      s3.on("room:theme", (t) => s3Themes.push(t));

      const sent = await s1.emitWithAck("message:send", {
        roomId: "chung",
        clientMessageId: "edit-recall-1",
        displayName: "An",
        content: content("Original"),
      });
      expect(sent.ok).toBe(true);

      // Non-owner edit rejected
      const nonOwnerEdit = await s2.emitWithAck("message:edit", {
        messageId: sent.message.id,
        displayName: "Binh",
        content: content("Tampered"),
      });
      expect(nonOwnerEdit.ok).toBe(false);

      // Cross-room edit rejected even with matching displayName
      const crossRoomEdit = await s3.emitWithAck("message:edit", {
        messageId: sent.message.id,
        displayName: "An",
        content: content("Cross room"),
      });
      expect(crossRoomEdit.ok).toBe(false);

      // Owner edit succeeds & broadcasts to same room only
      const edited = await s1.emitWithAck("message:edit", {
        messageId: sent.message.id,
        displayName: "An",
        content: content("Edited text"),
      });
      expect(edited.ok).toBe(true);
      expect(edited.message.editedAt).toBeTypeOf("number");
      expect(edited.message.content.doc.content[0].content[0].text).toBe("Edited text");

      await new Promise((r) => setTimeout(r, 80));
      expect(s2Updates).toHaveLength(1);
      expect(s2Updates[0]?.editedAt).toBeTypeOf("number");
      expect(s3Updates).toHaveLength(0);

      // Owner recall succeeds & broadcasts tombstone
      const recalled = await s1.emitWithAck("message:recall", {
        messageId: sent.message.id,
        displayName: "An",
      });
      expect(recalled.ok).toBe(true);
      expect(recalled.message.recalledAt).toBeTypeOf("number");
      expect(recalled.message.content.doc.content).toEqual([]);

      await new Promise((r) => setTimeout(r, 80));
      expect(s2Updates).toHaveLength(2);
      expect(s2Updates[1]?.recalledAt).toBeTypeOf("number");
      expect(s3Updates).toHaveLength(0);

      // Editing a recalled message is rejected
      const editAfterRecall = await s1.emitWithAck("message:edit", {
        messageId: sent.message.id,
        displayName: "An",
        content: content("Too late"),
      });
      expect(editAfterRecall.ok).toBe(false);

      // Room theme change persists, broadcasts to same room only, and syncs on room:join
      const invalidTheme = await s1.emitWithAck("room:theme", {
        roomId: "chung",
        themeId: "nonexistent",
      });
      expect(invalidTheme.ok).toBe(false);

      const themeAck = await s1.emitWithAck("room:theme", {
        roomId: "chung",
        themeId: "ocean",
      });
      expect(themeAck).toMatchObject({ ok: true, roomId: "chung", themeId: "ocean" });

      await new Promise((r) => setTimeout(r, 80));
      expect(s2Themes).toEqual([{ roomId: "chung", themeId: "ocean" }]);
      expect(s3Themes).toHaveLength(0);

      // Switching s3 to "chung" receives persisted themeId in room:join ack
      const joinAck = await s3.emitWithAck("room:join", { roomId: "chung" });
      expect(joinAck).toMatchObject({ ok: true, themeId: "ocean" });
    } finally {
      s1.disconnect();
      s2.disconnect();
      s3.disconnect();
    }
  });
});


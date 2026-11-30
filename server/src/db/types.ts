import type { ObjectId } from "mongodb";

export interface ProseMirrorNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: ProseMirrorNode[];
}

export interface ProseMirrorDoc {
  type: "doc";
  content?: ProseMirrorNode[];
}

export interface RichContent {
  format: "tiptap-json";
  version: number;
  doc: ProseMirrorDoc;
}

export interface RoomDoc {
  _id: string;
  name: string;
  description: string;
  icon: "hash" | "code";
  themeId?: string;
  lastSeq: number;
  createdAt: Date;
}

export interface MessageDoc {
  _id: ObjectId;
  roomId: string;
  seq: number;
  clientMessageId: string;
  displayName: string;
  content: RichContent;
  imageId?: string;
  createdAt: Date;
  editedAt?: Date;
  recalledAt?: Date;
}

export interface ImageDoc {
  _id: string;
  storageKey: string;
  mimeType: string;
  size: number;
  width: number;
  height: number;
  originalName: string;
  status: "unattached" | "attached";
  messageId?: ObjectId;
  createdAt: Date;
  attachedAt?: Date;
}

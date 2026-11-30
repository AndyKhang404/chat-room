import type { ImageDoc, MessageDoc, RichContent } from "../db/types.js";
import type { StorageDriver } from "../storage/driver.js";

export interface AttachmentDto {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  width?: number;
  height?: number;
  url: string;
}

export interface MessageDto {
  id: string;
  seq: number;
  roomId: string;
  clientMessageId: string;
  displayName: string;
  content: RichContent;
  attachment?: AttachmentDto;
  createdAt: number;
  editedAt?: number;
  recalledAt?: number;
}

const EMPTY_CONTENT: RichContent = {
  format: "tiptap-json",
  version: 1,
  doc: { type: "doc", content: [] },
};

/** Converts a MongoDB MessageDoc and optional ImageDoc into the client Message DTO. */
export function toMessageDto(
  doc: MessageDoc,
  image: ImageDoc | undefined,
  storage: StorageDriver
): MessageDto {
  const recalledAt = doc.recalledAt ? doc.recalledAt.getTime() : undefined;
  return {
    id: doc._id.toHexString(),
    seq: doc.seq,
    roomId: doc.roomId,
    clientMessageId: doc.clientMessageId,
    displayName: doc.displayName,
    content: recalledAt ? EMPTY_CONTENT : doc.content,
    attachment:
      !recalledAt && image
        ? {
            id: image._id,
            name: image.originalName,
            size: image.size,
            mimeType: image.mimeType,
            width: image.width,
            height: image.height,
            url: storage.publicUrl(image.storageKey),
          }
        : undefined,
    createdAt: doc.createdAt.getTime(),
    ...(doc.editedAt && !recalledAt ? { editedAt: doc.editedAt.getTime() } : {}),
    ...(recalledAt ? { recalledAt } : {}),
  };
}

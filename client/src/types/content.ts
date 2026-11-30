export const CONTENT_FORMAT = "tiptap-json";
export const CONTENT_VERSION = 1;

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

/** Nguồn chuẩn của nội dung message: editor JSON kèm format + version. */
export interface RichContent {
  format: typeof CONTENT_FORMAT;
  version: number;
  doc: ProseMirrorDoc;
}

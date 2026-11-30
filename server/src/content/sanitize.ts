import { z } from "zod";
import { AppError } from "../errors.js";
import type { ProseMirrorDoc, ProseMirrorNode, RichContent } from "../db/types.js";

const MAX_JSON_BYTES = 32 * 1024;
const MAX_TEXT_CHARS = 5000;
const MAX_DEPTH = 8;
const MAX_NODES = 2000;

const ALLOWED_NODES = new Set([
  "doc",
  "paragraph",
  "text",
  "bulletList",
  "orderedList",
  "listItem",
  "hardBreak",
]);
const ALLOWED_MARKS = new Set(["bold", "italic", "link"]);
const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

const envelopeSchema = z.object({
  format: z.literal("tiptap-json"),
  version: z.literal(1),
  doc: z
    .object({
      type: z.literal("doc"),
      content: z.array(z.unknown()).optional(),
    })
    .passthrough(),
});

// Strip ASCII control chars except tab, LF, CR
function stripControlChars(str: string): string {
  // eslint-disable-next-line no-control-regex
  return str.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

function sanitizeHref(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = stripControlChars(raw).trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (!SAFE_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

function sanitizeMarks(
  rawMarks: unknown
): { type: string; attrs?: Record<string, unknown> }[] | undefined {
  if (!Array.isArray(rawMarks)) return undefined;
  const result: { type: string; attrs?: Record<string, unknown> }[] = [];
  for (const m of rawMarks) {
    if (!m || typeof m !== "object") continue;
    const mark = m as Record<string, unknown>;
    if (typeof mark.type !== "string" || !ALLOWED_MARKS.has(mark.type)) {
      continue;
    }
    if (mark.type === "link") {
      const attrs =
        mark.attrs && typeof mark.attrs === "object"
          ? (mark.attrs as Record<string, unknown>)
          : undefined;
      const safeHref = sanitizeHref(attrs?.href);
      if (!safeHref) continue;
      result.push({ type: "link", attrs: { href: safeHref } });
    } else {
      result.push({ type: mark.type });
    }
  }
  return result.length > 0 ? result : undefined;
}

interface WalkState {
  nodeCount: number;
  textParts: string[];
  textLength: number;
}

function walkNode(
  raw: unknown,
  depth: number,
  state: WalkState
): ProseMirrorNode[] {
  if (depth > MAX_DEPTH) {
    throw new AppError("VALIDATION", "Nội dung lồng nhau quá sâu");
  }
  if (!raw || typeof raw !== "object") return [];
  state.nodeCount += 1;
  if (state.nodeCount > MAX_NODES) {
    throw new AppError("VALIDATION", "Nội dung có quá nhiều phần tử");
  }

  const obj = raw as Record<string, unknown>;
  const type = typeof obj.type === "string" ? obj.type : "";

  const children: ProseMirrorNode[] = [];
  if (Array.isArray(obj.content)) {
    for (const child of obj.content) {
      children.push(...walkNode(child, depth + 1, state));
    }
  }

  // Unknown node type: drop the wrapper node, preserve sanitized children
  if (!ALLOWED_NODES.has(type) || type === "doc") {
    return children;
  }

  if (type === "text") {
    const rawText = typeof obj.text === "string" ? obj.text : "";
    const text = stripControlChars(rawText);
    if (!text) return [];
    state.textLength += text.length;
    if (state.textLength > MAX_TEXT_CHARS) {
      throw new AppError(
        "VALIDATION",
        `Nội dung vượt quá ${MAX_TEXT_CHARS} ký tự`
      );
    }
    state.textParts.push(text);
    const marks = sanitizeMarks(obj.marks);
    return marks ? [{ type: "text", text, marks }] : [{ type: "text", text }];
  }

  if (type === "hardBreak") {
    state.textParts.push("\n");
    return [{ type: "hardBreak" }];
  }

  const node: ProseMirrorNode = { type };
  if (type === "orderedList" && obj.attrs && typeof obj.attrs === "object") {
    const start = (obj.attrs as Record<string, unknown>).start;
    if (typeof start === "number" && Number.isInteger(start) && start >= 1 && start <= 10000) {
      node.attrs = { start };
    }
  }
  if (children.length > 0) {
    node.content = children;
  }
  if (type === "paragraph" || type === "listItem") {
    state.textParts.push("\n");
  }
  return [node];
}

/**
 * Validates and sanitizes Tiptap JSON content using an explicit allowlist.
 * Rejects structural violations, oversized payloads, and empty messages (when hasImage is false).
 */
export function sanitizeContent(
  input: unknown,
  hasImage: boolean
): { content: RichContent; plainText: string } {
  let serializedBytes: number;
  try {
    serializedBytes = Buffer.byteLength(JSON.stringify(input ?? null), "utf8");
  } catch {
    throw new AppError("VALIDATION", "Nội dung không hợp lệ");
  }
  if (serializedBytes > MAX_JSON_BYTES) {
    throw new AppError("TOO_LARGE", "Nội dung tin nhắn quá lớn");
  }

  const parsed = envelopeSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError("VALIDATION", "Định dạng nội dung không hợp lệ");
  }

  const state: WalkState = {
    nodeCount: 1,
    textParts: [],
    textLength: 0,
  };

  const sanitizedChildren: ProseMirrorNode[] = [];
  if (Array.isArray(parsed.data.doc.content)) {
    for (const child of parsed.data.doc.content) {
      sanitizedChildren.push(...walkNode(child, 1, state));
    }
  }

  const plainText = state.textParts.join("").trim();
  if (!plainText && !hasImage) {
    throw new AppError("VALIDATION", "Tin nhắn không được để trống");
  }

  const doc: ProseMirrorDoc = {
    type: "doc",
    content: sanitizedChildren,
  };

  return {
    content: {
      format: "tiptap-json",
      version: 1,
      doc,
    },
    plainText,
  };
}

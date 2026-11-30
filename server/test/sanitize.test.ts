import { describe, expect, it } from "vitest";
import { sanitizeContent } from "../src/content/sanitize.js";
import { AppError } from "../src/errors.js";

function docWith(content: unknown[]) {
  return {
    format: "tiptap-json",
    version: 1,
    doc: { type: "doc", content },
  };
}

describe("sanitizeContent", () => {
  it("preserves valid paragraphs, bold/italic/link, and lists", () => {
    const input = docWith([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Đọc " },
          { type: "text", text: "chương 3", marks: [{ type: "bold" }] },
          { type: "text", text: " tại " },
          {
            type: "text",
            text: "MDN",
            marks: [{ type: "link", attrs: { href: "https://developer.mozilla.org" } }],
          },
        ],
      },
      {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [{ type: "paragraph", content: [{ type: "text", text: "Mục 1" }] }],
          },
        ],
      },
    ]);

    const res = sanitizeContent(input, false);
    expect(res.plainText).toContain("Đọc chương 3 tại MDN");
    expect(res.content.doc.content).toHaveLength(2);
  });

  it("strips javascript: and data: links while keeping text", () => {
    const input = docWith([
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "click",
            marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
          },
          {
            type: "text",
            text: "data",
            marks: [{ type: "link", attrs: { href: "data:text/html,<script>1</script>" } }],
          },
        ],
      },
    ]);

    const res = sanitizeContent(input, false);
    const p = res.content.doc.content?.[0];
    expect(p?.content?.[0]?.marks).toBeUndefined();
    expect(p?.content?.[1]?.marks).toBeUndefined();
    expect(res.plainText).toBe("clickdata");
  });

  it("drops unknown node types and unsafe attributes", () => {
    const input = docWith([
      {
        type: "script",
        attrs: { onerror: "alert(1)", style: "color:red" },
        content: [{ type: "text", text: "kept" }],
      },
      {
        type: "paragraph",
        attrs: { onclick: "evil()" },
        content: [{ type: "text", text: "ok", marks: [{ type: "underline" }] }],
      },
    ]);

    const res = sanitizeContent(input, false);
    expect(res.content.doc.content?.[0]).toEqual({ type: "text", text: "kept" });
    expect(res.content.doc.content?.[1]).toEqual({
      type: "paragraph",
      content: [{ type: "text", text: "ok" }],
    });
  });

  it("rejects empty or whitespace-only content when there is no image", () => {
    const empty = docWith([{ type: "paragraph" }]);
    const spaces = docWith([{ type: "paragraph", content: [{ type: "text", text: "   \n  " }] }]);

    expect(() => sanitizeContent(empty, false)).toThrow(AppError);
    expect(() => sanitizeContent(spaces, false)).toThrow(AppError);
    // Allowed when an image is attached
    expect(() => sanitizeContent(empty, true)).not.toThrow();
  });

  it("rejects oversized text (>5000 chars) and deeply nested nodes", () => {
    const bigText = docWith([
      { type: "paragraph", content: [{ type: "text", text: "a".repeat(5001) }] },
    ]);
    expect(() => sanitizeContent(bigText, false)).toThrow(AppError);

    let nested: Record<string, unknown> = { type: "text", text: "deep" };
    for (let i = 0; i < 10; i++) {
      nested = { type: "paragraph", content: [nested] };
    }
    expect(() => sanitizeContent(docWith([nested]), false)).toThrow(AppError);
  });
});

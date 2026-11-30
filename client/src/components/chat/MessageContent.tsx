import type { ReactNode } from "react";
import type { ProseMirrorNode, RichContent } from "../../types/content";
import { CONTENT_FORMAT } from "../../types/content";

/**
 * Render rich content theo allowlist: JSON -> React, KHÔNG dùng
 * dangerouslySetInnerHTML. Node/mark lạ sẽ bị bỏ (unwrap children),
 * link chỉ giữ scheme http/https/mailto. Đây là phần sanitize phía client;
 * server vẫn phải sanitize lại trước khi lưu/phát.
 */

const ALLOWED_NODES = new Set([
  "paragraph",
  "text",
  "bulletList",
  "orderedList",
  "listItem",
  "hardBreak",
]);

const ALLOWED_MARKS = new Set(["bold", "italic", "link"]);

function isSafeLinkHref(href: unknown): href is string {
  if (typeof href !== "string" || href.length > 2048) return false;
  return /^(https?:|mailto:)/i.test(href.trim());
}

function renderNode(node: ProseMirrorNode, key: number): ReactNode {
  if (!node || !ALLOWED_NODES.has(node.type)) {
    // Node không được phép: vẫn render con để không mất text
    return node?.content?.map(renderNode);
  }

  if (node.type === "text") {
    let el: ReactNode = node.text ?? "";
    for (const mark of node.marks ?? []) {
      if (!ALLOWED_MARKS.has(mark.type)) continue;
      if (mark.type === "bold") el = <strong>{el}</strong>;
      if (mark.type === "italic") el = <em>{el}</em>;
      if (mark.type === "link" && isSafeLinkHref(mark.attrs?.href)) {
        el = (
          <a href={mark.attrs.href} target="_blank" rel="noopener noreferrer nofollow">
            {el}
          </a>
        );
      }
    }
    return <span key={key}>{el}</span>;
  }

  const children = node.content?.map(renderNode);
  switch (node.type) {
    case "paragraph":
      return <p key={key}>{children}</p>;
    case "bulletList":
      return <ul key={key}>{children}</ul>;
    case "orderedList":
      return <ol key={key}>{children}</ol>;
    case "listItem":
      return <li key={key}>{children}</li>;
    case "hardBreak":
      return <br key={key} />;
    default:
      return children;
  }
}

interface MessageContentProps {
  content: RichContent;
}

export function MessageContent({ content }: MessageContentProps) {
  if (content.format !== CONTENT_FORMAT || !content.doc) {
    return (
      <p className="text-sm italic text-muted">[Định dạng nội dung không hỗ trợ]</p>
    );
  }
  return (
    <div className="message-content text-[15px] leading-relaxed text-ink">
      {content.doc.content?.map(renderNode)}
    </div>
  );
}

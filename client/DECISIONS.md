# Roomly — Quyết định kỹ thuật (Giai đoạn 1: UI local-first)

## Phạm vi giai đoạn 1

- Chỉ UI + trình soạn thảo rich text chạy **local**. Chưa có backend thật.
- Mọi tích hợp backend đi qua 3 interface trong `src/services/` (`chatApi`, `socketClient`, `uploadApi`). Giai đoạn 1 dùng **stub local** (localStorage + BroadcastChannel); giai đoạn 2 thay bằng HTTP/WebSocket thật tại đúng 1 file `src/services/index.ts`, UI không đổi.

## Editor: Tiptap v3

| Mục | Quyết định |
|---|---|
| Thư viện | `@tiptap/react` + `@tiptap/starter-kit` v3.35.1 |
| License | MIT |
| Lý do chọn | Headless (tự do styling theo design system), output JSON có cấu trúc, hệ sinh thái lớn, được maintain tích cực |
| Lưu ý v3 | StarterKit v3 **đã bao gồm** Link — không cài `@tiptap/extension-link` riêng (lỗi duplicate). Placeholder import từ `@tiptap/extensions` |
| Tắt | heading, code, codeBlock, blockquote, horizontalRule, strike, underline (ngoài scope bài tập) |

### Format lưu trữ nội dung

```json
{ "format": "tiptap-json", "version": 1, "doc": { "type": "doc", "content": [] } }
```

- Lưu **JSON gốc của editor** (ProseMirror document), kèm `format` + `version` để migrate sau này.
- KHÔNG lưu/render HTML thô. Render message bằng **JSON → React theo allowlist** (`src/components/chat/MessageContent.tsx`): chỉ cho `paragraph, text, bulletList, orderedList, listItem, hardBreak` + mark `bold, italic, link`; link chỉ giữ scheme `http/https/mailto`. Không dùng `dangerouslySetInnerHTML`.
- Đây là sanitize phía client để an toàn hiển thị; **server vẫn phải sanitize lại** trước khi lưu/phát (giai đoạn 2).

## Stub local (chỉ giai đoạn 1)

| Thành phần | Cơ chế | Giới hạn đã biết |
|---|---|---|
| Lịch sử message | localStorage, key `roomly:messages:<roomId>`, 50 tin/trang | quota ~5MB; race condition nhẹ giữa các tab ghi cùng lúc |
| Realtime đa tab | BroadcastChannel `roomly-bus` | chỉ cùng trình duyệt |
| File đính kèm | localStorage dạng data URL (`roomly:files`), mọi loại file, ≤2MB, tối đa 1 file/message | data URL chiếm quota nhanh; sẽ thay bằng multipart upload thật |
| Giả lập sự cố | DevPanel (chỉ render khi `import.meta.env.DEV`): mất kết nối, lỗi gửi, lỗi upload, mạng chậm — đồng bộ đa tab qua `roomly-devflags` | chỉ để test UI states, bỏ cùng stub ở giai đoạn 2 |

Cơ chế stub mô phỏng đúng contract server: ack message mang `id`/`seq`/`createdAt` do "server" cấp, chống trùng theo `clientMessageId`, chỉ phát message vào đúng room.

## Dependencies đã thêm (client/)

| Gói | Phiên bản | License | Mục đích |
|---|---|---|---|
| tailwindcss + @tailwindcss/vite | ^4 | MIT | styling |
| @tiptap/react, @tiptap/starter-kit | 3.35.1 | MIT | rich text editor |
| @tiptap/extensions | 3.35.1 | MIT | Placeholder |
| react-router-dom | ^7 | MIT | routing /join, /chat |
| lucide-react | ^1.84.0 | ISC | icons |
| @fontsource-variable/inter | ^5.3.0 | OFL-1.1 | font Inter |
| react-image-crop | ^11.1.2 | MIT | crop trong ImageEditorModal |
| emoji-picker-react | ^5.1.4 | MIT | full Unicode emoji picker |

## Tính năng bổ sung (giai đoạn 1.5)

- **Emoji picker (`emoji-picker-react`)** (`chat/EmojiPicker.tsx`): bộ emoji Unicode đầy đủ kèm tìm kiếm, skin tones, gần đây, đồng bộ light/dark mode; chèn emoji native qua `editor.insertContent` (đi qua schema Tiptap, không cần sanitize thêm).
- **Sửa / thu hồi tin nhắn (giống Messenger)**: hover message của mình → Sửa (Pencil, editor Tiptap inline, Enter lưu / Escape huỷ, nhãn "(đã chỉnh sửa)") / Thu hồi (Undo2, có confirm, tombstone "đã thu hồi một tin nhắn", ẩn cả file đính kèm). Contract mới: `socketClient.editMessage/recallMessage` + `onMessageUpdate`; stub kiểm tra quyền sở hữu bằng displayName, giữ nguyên id/seq, phát `message:updated` qua BroadcastChannel.
- **Image Editor trước khi gửi** (`chat/ImageEditorModal.tsx`): nút bút trên preview ảnh → modal crop (react-image-crop, tỷ lệ tự do) + vẽ pen (6 màu, 3 nét) + thêm chữ (3 cỡ) + xoay 90° + hoàn tác (Ctrl+Z). "Xong" → export PNG → chạy lại flow upload bình thường (giữ contract "upload trước, gửi bằng id").
- **Theme cuộc trò chuyện** (`data/chatThemes.ts` + `hooks/useRoomTheme.ts`): 8 preset màu accent, nút Palette ở ChatHeader; áp dụng cho cả phòng — đồng bộ đa tab qua BroadcastChannel `roomly-bus` + lưu `roomly:room-theme:<roomId>`. Accent đi vào: icon header, tên mình trong message, nút Gửi, focus ring composer, active room sidebar (CSS var `--room-accent`, utility `accent`/`accent-light`).
- **Lightbox fullscreen kiểu Messenger** (`common/Lightbox.tsx`): header avatar + tên + giờ gửi, prev/next qua mọi ảnh trong phòng (nút + phím ←/→), zoom 50–300% (nút +/−, double-click), kéo ảnh khi zoom, nút tải về.
- **Logo thật**: `public/logo-icon.png` (favicon + Topbar + JoinPage dark mode), `public/logo-horizontal.png` (hero JoinPage light mode — logo ngang chữ navy chìm trên nền tối nên dark mode dùng icon + text).
- **DevPanel** chuyển từ góc trái dưới (đè avatar) vào dropdown icon FlaskConical trên Topbar, có badge số toggle đang bật.

## UI states đã implement

- Kết nối: connected / connecting / disconnected / reconnecting (pill trên topbar + toast).
- Message: sending (spinner) / sent (tick, hover hiện) / failed (đỏ + nút Gửi lại, giữ nguyên `clientMessageId`).
- Upload: progress bar %, lỗi (shake + retry, giữ draft text và ảnh), image-only message.
- Phòng rỗng (EmptyState), loading lịch sử (skeleton), pill "N tin nhắn mới" khi đang cuộn lên, date separators (Hôm nay/Hôm qua/dd/MM/yyyy), lightbox xem ảnh, dark mode (class `.dark`, lưu localStorage + theo hệ điều hành).
- Đính kèm file: chọn file, **kéo-thả** vào composer, **dán từ clipboard**; tối đa 1 file/message. Ảnh hiển thị thumbnail + lightbox; file khác hiển thị thẻ file (icon, tên, dung lượng) bấm để tải về. Message chỉ có file (không text) vẫn gửi được.

## Cấu trúc thư mục

```
client/src/
  components/{layout,chat,common}/
  pages/{JoinPage,ChatPage}.tsx
  hooks/{useChat,useConnectionState,useRoomTheme,useTheme,useToast,useUpload}
  services/            # contracts + index.ts (điểm ghép duy nhất)
    local/             # stub giai đoạn 1
  data/                # emoji, chatThemes
  types/               # content, message, room, session
  utils/               # avatarColor, date, format
  styles/globals.css   # design tokens + dark mode + animations
```

## Giai đoạn 2 — Tích hợp backend thật

- Đã chuyển `src/services/index.ts` sang `httpChatApi`, `httpUploadApi` và `socketIoClient` mặc định (vẫn giữ `VITE_BACKEND=local` cho stub).
- Đã sửa 2 race condition trong `src/hooks/useChat.ts` (merge lịch sử với tin nhắn socket đến trong lúc đang tải; dedupe theo cả `id` và `clientMessageId`).
- Đã giới hạn đính kèm trên UI chỉ nhận ảnh JPEG/PNG/WebP/GIF ≤ 5 MB (khớp với server).
- Đã kết nối các tính năng giai đoạn 1.5 với server thật: sửa/thu hồi tin nhắn (`message:edit`, `message:recall`, `message:updated`), theme phòng lưu MongoDB và phát realtime (`room:theme`, `room:join` ack), giữ DevPanel dạng dropdown trên Topbar hỗ trợ `/api/dev/faults`.
- Chi tiết kiến trúc, API và kiểm thử xem tại `../README.md` và `../docs/`.

## Ghi chú xác thực

- Toàn bộ code trong `client/` do coding agent sinh ra.
- Đã verify bằng máy: `npm run build` (tsc + vite) pass, `npm run lint` 0 errors, `vite preview` phục vụ đầy đủ routes và assets.

# Đặc tả giao tiếp & Lược đồ dữ liệu (API & Schema)

## 1. Lược đồ MongoDB (`roomly`)

### `rooms`
| Trường | Kiểu | Mô tả |
|---|---|---|
| `_id` | `string` | Slug cố định (`"chung"`, `"web"`), seed idempotent khi khởi động |
| `name` | `string` | Tên hiển thị |
| `description` | `string` | Mô tả phòng |
| `icon` | `"hash" \| "code"` | Biểu tượng |
| `themeId` | `string?` | Chủ đề màu của phòng (`indigo`, `violet`, `pink`, `ocean`, `sunset`, `lavender`, `mint`, `dark`) |
| `lastSeq` | `number` | Bộ đếm thứ tự tin nhắn tăng đơn điệu theo phòng |
| `createdAt` | `Date` | Thời điểm tạo |

### `messages`
| Trường | Kiểu | Mô tả |
|---|---|---|
| `_id` | `ObjectId` | ID do server cấp |
| `roomId` | `string` | Tham chiếu `rooms._id` (server kiểm tra phòng tồn tại & đã join) |
| `seq` | `number` | Thứ tự trong phòng (tăng nguyên tử trong transaction) |
| `clientMessageId` | `string` | UUID do client sinh; **unique index** chống trùng khi retry |
| `displayName` | `string` | Nhãn hiển thị (1–40 ký tự, không phải danh tính xác thực) |
| `content` | `RichContent` | `{ format: "tiptap-json", version: 1, doc: ProseMirrorDoc }` đã sanitize |
| `imageId` | `string?` | Tham chiếu `images._id` (nếu có) |
| `createdAt` | `Date` | Giờ server |
| `editedAt` | `Date?` | Giờ server khi bị sửa gần nhất |
| `recalledAt` | `Date?` | Giờ server khi bị thu hồi (DTO ẩn nội dung & ảnh đính kèm) |

Indexes: `{ clientMessageId: 1 }` (unique), `{ roomId: 1, seq: 1 }` (unique).

### `images`
| Trường | Kiểu | Mô tả |
|---|---|---|
| `_id` | `string` | `img_` + 128-bit random base64url (khó đoán) |
| `storageKey` | `string` | `images/yyyy/mm/<id>.<ext>` |
| `mimeType` | `string` | MIME thực tế từ magic bytes (`image/jpeg`, `png`, `webp`, `gif`) |
| `size` | `number` | Kích thước bytes sau khi re-encode |
| `width`, `height` | `number` | Kích thước ảnh đo bằng `sharp` |
| `originalName` | `string` | Tên file gốc đã làm sạch (chỉ để hiển thị) |
| `status` | `"unattached" \| "attached"` | Trạng thái gắn với message |
| `messageId` | `ObjectId?` | ID message đã gắn |
| `createdAt`, `attachedAt` | `Date` | Thời điểm tạo / gắn |

Index: `{ status: 1, createdAt: 1 }` (phục vụ job dọn ảnh `unattached` quá 24h).

---

## 2. HTTP API

Mọi lỗi trả cùng định dạng:
```json
{ "error": { "code": "VALIDATION | NOT_FOUND | IMAGE_INVALID | TOO_LARGE | INTERNAL", "message": "..." } }
```

| Method & Path | Mô tả | Request / Query | Response |
|---|---|---|---|
| `GET /api/health` | Kiểm tra server & MongoDB | – | `{ "ok": true, "db": "up" }` |
| `GET /api/rooms` | Danh sách phòng | – | `Room[]` |
| `GET /api/rooms/:roomId/messages` | Tải lịch sử / đồng bộ bỏ lỡ | `before=<seq>&limit=50` hoặc `after=<seq>&limit=200` | `{ messages: Message[] }` hoặc `{ messages, hasMore }` |
| `POST /api/images` | Upload ảnh (multipart field `file`, ≤ 5 MB) | `multipart/form-data` | `201 { id, name, size, mimeType, width, height, url }` |
| `GET /files/<storageKey>` | Tải/xem bytes ảnh | – | Binary + `Content-Type` từ DB + `X-Content-Type-Options: nosniff` |
| `GET /api/dev/faults` | *(Chỉ khi `DEV_FAULTS=1`)* Xem trạng thái tiêm lỗi | – | `{ failWrites, dropAcks, failUploads }` |
| `POST /api/dev/faults` | *(Chỉ khi `DEV_FAULTS=1`)* Tiêm lỗi | `{ failWrites?, dropAcks?, failUploads? }` | `{ failWrites, dropAcks, failUploads }` |

---

## 3. Socket.IO Events (`/socket.io`)

- `maxHttpBufferSize`: 64 KB.
- Một connection chỉ thuộc tối đa **1 phòng** tại một thời điểm.

| Hướng | Event | Payload | Ack |
|---|---|---|---|
| Client → Server | `room:join` | `{ roomId: string }` | `{ ok: true, themeId? } \| { ok: false, error }` |
| Client → Server | `room:leave` | `{ roomId: string }` | – |
| Client → Server | `message:send` | `{ roomId, clientMessageId, displayName, content, attachment?: { id } }` | `{ ok: true, message } \| { ok: false, error }` |
| Client → Server | `message:edit` | `{ messageId, displayName, content }` | `{ ok: true, message } \| { ok: false, error }` |
| Client → Server | `message:recall` | `{ messageId, displayName }` | `{ ok: true, message } \| { ok: false, error }` |
| Client → Server | `room:theme` | `{ roomId, themeId }` | `{ ok: true, roomId, themeId } \| { ok: false, error }` |
| Server → Client | `message:new` | `Message` (cùng DTO với HTTP history) | – |
| Server → Client | `message:updated` | `Message` (bản mới nhất sau sửa/thu hồi) | – |
| Server → Client | `room:theme` | `{ roomId, themeId }` | – |

# Quyết định thiết kế & Giới hạn hệ thống

## 1. Realtime & Đồng bộ (WebSocket / Socket.IO)

| Câu hỏi thiết kế | Quyết định | Lý do |
|---|---|---|
| Thư viện realtime | **Socket.IO v4** | Hỗ trợ sẵn room membership, ack callback kèm timeout và tự reconnect với backoff. |
| Room tạo sẵn hay động | **Tạo sẵn (seed upsert)** | Phù hợp phạm vi bài tập (≥2 phòng), tránh race condition khi tạo phòng và đảm bảo idempotent khi restart. |
| Lịch sử qua HTTP hay WS | **HTTP (`GET /api/rooms/:id/messages`)** | Tận dụng cache/phân trang chuẩn HTTP, tách biệt dữ liệu lâu dài với kênh realtime. |
| Hiển thị gửi tin nhắn | **Lạc quan (optimistic) + chờ ack** | Phản hồi ngay trên UI (`sending` → `sent` khi có ack mang `id`/`seq` từ server, hoặc `failed` + nút Gửi lại). |
| Chống trùng khi retry | **Unique index `clientMessageId`** | Client giữ nguyên `clientMessageId` khi retry; server kiểm tra trước và bắt `11000` để trả lại bản ghi cũ mà không phát lại `message:new`. |
| Thứ tự tin nhắn | **Server `seq` per-room** | Tăng nguyên tử trong transaction cùng lúc ghi message; không phụ thuộc đồng hồ máy client. |
| Lưu trước khi phát | **MongoDB Transaction → Ack → Broadcast** | Đảm bảo tab B không bao giờ nhận message chưa tồn tại trong DB. |
| Đồng bộ sau reconnect | **`room:join` ack trước khi `connected` → `GET ?after=<lastSeq>`** | Đảm bảo socket đã vào room trước khi lấy phần bỏ lỡ; client merge & dedupe theo `id` và `clientMessageId`. |
| Room membership | **In-memory trong Socket.IO (1 instance)** | Đủ cho 1 application server; ghi chú rõ bên dưới cho trường hợp scale nhiều instance. |

## 2. Rich Content & Bảo mật

| Câu hỏi thiết kế | Quyết định | Lý do |
|---|---|---|
| Editor | **Tiptap v3 (`@tiptap/react` 3.35.1, MIT)** | Headless, dễ tích hợp Tailwind, xuất JSON có cấu trúc. |
| Nguồn chuẩn lưu trữ | **Editor JSON (`tiptap-json`, `version: 1`)** | Không lưu HTML thô; dễ kiểm tra cấu trúc và render an toàn bằng React allowlist không dùng `dangerouslySetInnerHTML`. |
| Chính sách làm sạch | **Validate + Allowlist sanitize trên server** | Chỉ giữ `doc, paragraph, text, bulletList, orderedList, listItem, hardBreak` và marks `bold, italic, link` (`http/https/mailto`). Từ chối payload > 32 KB, > 5.000 ký tự, lồng sâu > 8 cấp, hoặc rỗng khi không có ảnh. |

## 3. Ảnh đính kèm & Lưu trữ

| Câu hỏi thiết kế | Quyết định | Lý do |
|---|---|---|
| Kênh upload | **HTTP multipart (`POST /api/images`) → `imageId`** | Không nhồi base64/binary vào message; retry tin nhắn không phải gửi lại bytes ảnh. |
| Lưu trữ bytes | **`StorageDriver` (`S3StorageDriver` với SeaweedFS/R2/S3, fallback `LocalStorageDriver`)** | DB chỉ lưu `storageKey`, URL sinh khi trả DTO nên chuyển đổi giữa SeaweedFS local, Cloudflare R2 và local disk không phải sửa bản ghi cũ. |
| Xác thực & chuẩn hóa ảnh | **`file-type` (magic bytes) + `sharp`** | Chỉ nhận JPEG/PNG/WebP/GIF thực sự; giới hạn ≤ 5 MB, ≤ 8000×8000 px; re-encode để loại bỏ EXIF/GPS và chặn file giả mạo/polyglot. |
| Ảnh chưa gắn message | **Job dọn dẹp mỗi giờ (`IMAGE_TTL_HOURS=24`)** | Xóa nguyên tử bản ghi `unattached` quá hạn bằng `findOneAndDelete` rồi xóa file trên storage. |

## 4. Tính năng mở rộng ngoài phạm vi cốt lõi

Ngoài các yêu cầu bắt buộc của đề bài, ứng dụng bổ sung một số tính năng trải nghiệm người dùng (tất cả vẫn tuân thủ ranh giới tin cậy và lưu trữ trên server):

- **Sửa & thu hồi tin nhắn (`message:edit`, `message:recall`, `message:updated`)**: Cập nhật nội dung đã sanitize hoặc thu hồi (ẩn nội dung, xóa ảnh đính kèm khỏi DB và storage), phát realtime trong đúng phòng.
- **Chủ đề màu phòng (`room:theme`)**: Lưu `themeId` vào `rooms` trên MongoDB và đồng bộ realtime khi đổi hoặc khi `room:join` ack.
- **Trình chỉnh sửa ảnh trước khi upload (`ImageEditorModal`)**, **Emoji picker tự build**, và **Lightbox xem ảnh**: Xử lý hoàn toàn trên client trước khi đi qua pipeline upload/sanitize chuẩn.

## 5. Phần được sinh bằng Coding Agent & Tự rà soát

- **Giai đoạn 1 (`client/`)** và **Giai đoạn 2 (`server/`, tích hợp HTTP/Socket.IO trên `client/`, tài liệu & test)**: được triển khai với hỗ trợ của coding agent, dựa trên đặc tả kiến trúc và hợp đồng API đã chốt.
- Toàn bộ test tự động (`vitest` unit + integration với `mongodb-memory-server`), typecheck và build/lint đã được chạy và xác nhận sau khi hoàn tất.

## 6. Giới hạn còn tồn tại

1. **Không có xác thực danh tính**: `displayName` là nhãn tự nhập; hai tab có thể dùng cùng tên. Hệ quả:
   - `imageId` chỉ được bảo vệ bằng tính khó đoán (128-bit random); nếu biết `imageId` của người khác trước khi gắn, người dùng khác có thể gắn vào tin nhắn của mình.
   - Quyền sửa/thu hồi tin nhắn (`message:edit`, `message:recall`) chỉ đối chiếu `displayName`, nên người dùng khác đặt trùng `displayName` có thể sửa hoặc thu hồi tin nhắn của người trước đó.
2. **Đơn instance**: Room membership nằm trong bộ nhớ của một tiến trình Socket.IO; muốn chạy nhiều server instance cần thêm Redis Adapter.
3. **Allowlist lịch sử**: Nội dung đã bị cắt theo allowlist tại thời điểm gửi; nếu mở rộng allowlist sau này, tin nhắn cũ không tự khôi phục phần đã cắt.
4. **Phân trang cuộn ngược & tải lịch sử khi đổi phòng**: API `GET ?before=<seq>` đã sẵn sàng nhưng UI chưa gắn infinite scroll tải trang cũ hơn. Ngoài ra, khi đổi phòng trong lúc socket đang kết nối, hook `useChat` có thể gọi thêm `GET ?after=0` song song với `GET ?limit=50` (tải toàn bộ lịch sử phòng).

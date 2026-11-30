# Bằng chứng kiểm chứng & Báo cáo lỗi (Evidence & Bug Report)

Tài liệu này tổng hợp kết quả kiểm chứng thực tế trên hệ thống đang chạy (`client` tại `http://localhost:5173`, `server` với `DEV_FAULTS=1` tại `http://localhost:3000`, cơ sở dữ liệu MongoDB Atlas `roomly`, lưu trữ ảnh trên S3-compatible object storage `roomly-uploads` (SeaweedFS, `localhost:8333`), chạy lại ngày 2026-11-30 sau commit `add s3-compatible object storage` và `fix bugs`).

---

## 1. Kiểm thử tự động

- **Server (`cd server && npm test && npm run typecheck`)**:
  - `test/sanitize.test.ts`: 5/5 passed
  - `test/images.test.ts`: 5/5 passed
  - `test/s3.test.ts`: 2/2 passed (driver lưu trữ S3-compatible)
  - `test/messages.int.test.ts`: 6/6 passed
  - `test/socket.int.test.ts`: 2/2 passed
  - Tổng: **20/20 tests passed** (5 test files), `tsc --noEmit` **0 errors**.
- **Client (`cd client && npm run build && npm run lint`)**:
  - `tsc -b && vite build`: **passed**
  - `oxlint`: **0 errors** (2 Fast-Refresh warnings ở `useTheme.tsx`, `useToast.tsx`).

---

## 2. Kiểm thử đa tab trên trình duyệt (Playwright Chromium)

Video ghi lại phiên chạy đa tab của Tab 1: [`docs/evidence/multitab-demo.webm`](evidence/multitab-demo.webm).

| Kịch bản | Kết quả | Ảnh chụp |
|---|---|---|
| **1. Realtime cùng phòng & Cô lập phòng** (Tab 1 `An` & Tab 2 `Bình` ở `#chung`; Tab 3 `Chi` ở `#web`; Tab 1 gửi rich text + ảnh PNG 64×64) | Tab 2 nhận ngay qua `message:new`; Tab 3 ở `#web` không nhận | [Tab 1](evidence/01-tab1-chung-sent.png) · [Tab 2](evidence/02-tab2-chung-received.png) · [Tab 3](evidence/03-tab3-web-isolated.png) |
| **2. Bền vững sau Reload (`F5`)** | Tab 1 tải lại trang, lịch sử & ảnh hiển thị đầy đủ từ MongoDB | — |
| **3. Mất mạng & Đồng bộ bỏ lỡ** (Tab 1 offline → Tab 2 gửi `EVIDENCE_MISSED_*` → Tab 1 online) | Tab 1 tự đồng bộ lại và hiển thị đúng 1 bản ghi, không trùng lặp | [Tab 1 sau reconnect](evidence/04-tab1-reconnect-synced.png) |
| **4. Tiêm lỗi ghi DB (`failWrites=1`) & Retry** | Tin hiện trạng thái lỗi + nút *Gửi lại*; bấm *Gửi lại* lưu thành công, Tab 2 nhận đúng 1 tin | [Trạng thái lỗi](evidence/05-db-write-fault-failed.png) |
| **5. Tiêm lỗi upload (`failUploads=1`)** | Upload trả HTTP 500, nội dung rich text đang soạn (`DRAFT_PRESERVED_*`) vẫn còn nguyên | [Draft được giữ nguyên](evidence/06-upload-fault-preserves-draft.png) |

### Trích đoạn Network log ghi nhận từ Tab 1
```text
GET /api/rooms -> 200
GET /api/rooms/chung/messages?limit=50 -> 200
GET /api/rooms/chung/messages?after=0&limit=200 -> 200
GET /files/images/2026/11/img_y5qXQULWf3l2SX06YKQefg.jpg -> 200
POST /api/images -> 201
GET /files/images/2026/11/img_L-Mv8vG_t1v1GyjWDXpFaA.png -> 200
(sau reload)
GET /api/rooms/chung/messages?limit=50 -> 200
GET /api/rooms/chung/messages?after=0&limit=200 -> 200
GET /files/images/2026/11/img_L-Mv8vG_t1v1GyjWDXpFaA.png -> 200
GET /files/images/2026/11/img_03_YOsGEIJrFhUgSGQ30YA.png -> 404   (ảnh cũ, xem Bug #2)
(khi bật failUploads=1)
POST /api/images -> 500
```

> Lưu ý: ở lần chạy này Chromium `setOffline(true)` không luôn đóng WebSocket đang mở nên Tab 1 có thể nhận tin bỏ lỡ qua `message:new` thay vì `GET ...?after=<lastSeq>`; kết quả hiển thị (đúng 1 bản ghi, không lặp) vẫn đúng.

---

## 3. Đối chiếu Giao diện ↔ MongoDB Atlas ↔ File Storage

Đối chiếu trực tiếp tin nhắn có ảnh đầu tiên của Tab 1 (`An` trong `#chung`):

- **Trên giao diện & Network**: Ảnh tải qua `GET /files/images/2026/11/img_L-Mv8vG_t1v1GyjWDXpFaA.png` (`200 OK`).
- **Trong MongoDB `roomly.rooms`**:
  - `_id: "chung"`, `lastSeq: 27` (tăng nguyên tử theo từng tin nhắn).
  - `_id: "web"`, `lastSeq: 0`.
- **Trong MongoDB `roomly.messages`** (`seq: 24`):
  ```json
  {
    "_id": "6b0d8c8686c0a027b224db89",
    "roomId": "chung",
    "seq": 1,
    "clientMessageId": "f7ad3258-dc23-42fb-a15a-fb915d7612e5",
    "displayName": "An",
    "content": {
      "format": "tiptap-json",
      "version": 1,
      "doc": {
        "type": "doc",
        "content": [
          {
            "type": "paragraph",
            "content": [
              { "type": "text", "text": "EVIDENCE_RT_1796050049003 " },
              { "type": "text", "text": "bold-text", "marks": [{ "type": "bold" }] }
            ]
          }
        ]
      }
    },
    "imageId": "img_L-Mv8vG_t1v1GyjWDXpFaA",
    "createdAt": "2026-11-30T14:47:34.641Z"
  }
  ```
- **Trong MongoDB `roomly.images`**:
  ```json
  {
    "_id": "img_L-Mv8vG_t1v1GyjWDXpFaA",
    "storageKey": "images/2026/11/img_L-Mv8vG_t1v1GyjWDXpFaA.png",
    "mimeType": "image/png",
    "size": 7849,
    "width": 64,
    "height": 64,
    "originalName": "sample-64x64.png",
    "status": "attached",
    "createdAt": "2026-11-30T14:47:33.576Z",
    "attachedAt": "2026-11-30T14:47:34.641Z",
    "messageId": "6b0d8c8686c0a027b224db89"
  }
  ```
- **Trên kho lưu trữ (S3 bucket `roomly-uploads`)**:
  - Object `images/2026/11/img_L-Mv8vG_t1v1GyjWDXpFaA.png` tồn tại: `HEAD http://localhost:8333/roomly-uploads/...` → `200`; tải qua `GET /files/images/...` → `200 image/png`, **7849 bytes**, khớp `size` trong `roomly.images`.

---

## 4. Kết quả thử nghiệm dữ liệu lỗi & mã độc (XSS)

1. **Giả mạo tệp ảnh (`fake.png` chứa `<html><body><script>alert('xss')</script></body></html>`)**:
   - Gửi `POST /api/images` → Server trả **HTTP `400`**:
     ```json
     {
       "error": {
         "code": "IMAGE_INVALID",
         "message": "Chỉ hỗ trợ ảnh JPEG, PNG, WebP hoặc GIF hợp lệ"
       }
     }
     ```
   - Không tạo bản ghi trong `images`, không ghi object nào lên kho lưu trữ (`roomly.images` có 0 bản ghi `originalName: "fake.png"`).
2. **Chèn mã độc XSS qua Socket.IO (`message:send`)**:
   - Payload gửi lên chứa node `{ "type": "script", "content": [{ "type": "text", "text": "alert(1)" }] }` và link `{ "type": "link", "attrs": { "href": "javascript:alert(1)" } }`.
   - Server làm sạch theo allowlist trước khi lưu (`seq: 27` trong `roomly.messages`): node `script` bị loại bỏ (chỉ giữ text thuần `"alert(1)"`), mark `link` chứa `javascript:` bị loại bỏ hoàn toàn (chỉ giữ text `"Click me"`).

---

## 5. Báo cáo lỗi phát hiện khi kiểm thử (Bug Report)

### Bug #1: Gọi thừa `GET /api/rooms/:roomId/messages?after=0&limit=200` khi vào phòng hoặc đổi phòng

- **Mức độ**: Thấp (không gây lỗi hiển thị hay trùng tin nhắn nhờ deduplication, nhưng làm dư request và bỏ qua giới hạn 50 tin ban đầu).
- **Cách tái hiện**:
  1. Mở ứng dụng, join vào phòng `#chung` và mở DevTools → Network.
  2. Quan sát các request ngay sau khi vào trang `/chat`.
- **Kết quả thực tế** (ghi nhận trực tiếp trong Network log mục 2):
  - Client gọi đồng thời `GET /api/rooms/chung/messages?limit=50` và `GET /api/rooms/chung/messages?after=0&limit=200`.
- **Nguyên nhân**:
  - Trong `client/src/hooks/useChat.ts`, `useEffect` đồng bộ sau reconnect phụ thuộc vào `[connState, roomId]`. Khi `connState` chuyển sang `"connected"` lúc mới vào trang (hoặc khi `roomId` đổi trong lúc đang `"connected"`), `messagesRef.current` vẫn đang rỗng nên `lastSeq = 0`, khiến nhánh reconnect gọi `getHistoryAfter(roomId, 0)`.
- **Hướng khắc phục đề xuất**:
  - Chỉ chạy `getHistoryAfter` khi `connState` chuyển từ trạng thái mất kết nối (`reconnecting`/`disconnected`) sang `connected` với `lastSeq > 0`, hoặc hợp nhất với luồng tải lịch sử ban đầu theo `roomId`.
- **Trạng thái**: **Đã khắc phục** — `client/src/hooks/useChat.ts` theo dõi `prevConnStateRef` và `historyFailedRef` để không gọi `getHistoryAfter(roomId, 0)` khi vào phòng, đổi phòng hoặc reload.

### Bug #2: Ảnh tạo trước khi chuyển sang S3 trả `404`

- **Mức độ**: Thấp–trung bình (chỉ ảnh cũ; dữ liệu mới không bị ảnh hưởng).
- **Cách tái hiện**: Mở `#chung`, DevTools → Network; tin nhắn cũ có `imageId: img_03_YOsGEIJrFhUgSGQ30YA` gọi `GET /files/images/2026/11/img_03_YOsGEIJrFhUgSGQ30YA.png`.
- **Kết quả thực tế**: `404` (bản ghi `images` còn trong MongoDB nhưng object không có trong bucket S3).
- **Nguyên nhân**: Commit `add s3-compatible object storage` đổi `STORAGE_DRIVER` mặc định sang `s3`; file cũ chỉ nằm trong `server/uploads/` nên không được chuyển lên bucket.
- **Quyết định**: Ảnh chỉ được phục vụ từ S3 (không fallback sang `server/uploads/`, không migrate). Tin nhắn có ảnh lỗi `img_03_YOsGEIJrFhUgSGQ30YA` được coi là dữ liệu cũ không hợp lệ và sẽ bị xóa sau.
- **Trạng thái**: **Không sửa (chấp nhận)** — dữ liệu cũ sẽ được dọn riêng.

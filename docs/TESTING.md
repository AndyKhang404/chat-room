# Kịch bản kiểm thử & Bằng chứng đối chiếu

## 1. Kiểm thử tự động

```bash
cd server && npm test
cd client && npm run build && npm run lint
```

## 2. Kịch bản kiểm thử thủ công (quay video + đối chiếu DB/Storage)

1. **Realtime & Cô lập phòng (3 tab, mở DevTools → Network → WS & Fetch/XHR)**:
   - Tab 1, Tab 2 vào `#Chung`; Tab 3 vào `#Web`.
   - Gửi tin nhắn từ Tab 1 → Tab 2 nhận ngay qua frame `message:new`; Tab 3 không nhận frame nào.
   - Đổi Tab 3 sang `#Chung` → nhận lịch sử của `#Chung` và tin nhắn mới từ Tab 1.

2. **Bền vững sau Reload & Restart Server**:
   - Tải lại trang (F5) ở cả 3 tab → lịch sử giữ nguyên.
   - Tắt server (`Ctrl+C`) → các tab hiện trạng thái *Đang kết nối lại*.
   - Bật lại server → các tab tự vào lại phòng, tải phần bỏ lỡ. Đối chiếu bản ghi trong MongoDB Atlas (`roomly.messages`).

3. **Mất mạng giữa chừng & Đồng bộ phần bỏ lỡ**:
   - Ở Tab 1, chuyển Network sang `Offline` (hoặc dùng DevPanel → *Ngắt Socket.IO client*).
   - Tab 2 gửi 3 tin nhắn mới.
   - Bật lại mạng ở Tab 1 → Tab 1 gọi `GET /api/rooms/chung/messages?after=<lastSeq>` và hiển thị đủ 3 tin nhắn, đúng thứ tự `seq`, không lặp.

4. **Sự cố ghi DB, Mất Ack & Lỗi Upload (dùng nút Flask góc dưới trái — `DEV_FAULTS=1`)**:
   - Bật **Lỗi ghi DB (1 lần)** → gửi tin → tin hiện trạng thái *Lỗi* (`failed`), DB không có bản ghi mới, Tab 2 không nhận gì. Bấm **Gửi lại** → lưu thành công, Tab 2 nhận đúng 1 tin.
   - Bật **Mất ack sau khi lưu (1 lần)** → gửi tin → sau 8s hiện *Lỗi* (dù DB đã lưu). Bấm **Gửi lại** (giữ nguyên `clientMessageId`) → chuyển *Đã gửi*, DB chỉ có **1** document duy nhất, Tab 2 không bị lặp.
   - Bật **Lỗi upload ảnh (1 lần)** + gõ sẵn nội dung text → chọn ảnh → upload báo lỗi, **nội dung text đang soạn vẫn còn nguyên**. Tắt lỗi và bấm thử lại upload → thành công.

5. **Giả mạo tệp ảnh & Đối chiếu kho lưu trữ**:
   - Đổi tên một file `.html` hoặc `.txt` thành `fake.png` và upload (hoặc gửi qua `curl -F file=@fake.png http://localhost:3000/api/images`) → server trả `400 IMAGE_INVALID`.
   - Upload ảnh hợp lệ và gửi tin nhắn → đối chiếu `images` (`status: "attached"`, `width`, `height`, `storageKey`) với tệp thực tế trong `server/uploads/images/yyyy/mm/`.

6. **Chèn mã độc (XSS)**:
   - Từ Console trình duyệt hoặc script, gửi frame `message:send` chứa link `javascript:alert(1)` hoặc node `script` → server làm sạch trước khi lưu DB; mọi tab hiển thị an toàn dạng text thuần.

7. **Dọn ảnh `unattached` quá hạn**:
   - Upload 1 ảnh nhưng không bấm gửi → trong `images` có bản ghi `status: "unattached"`.
   - Khởi động server với `IMAGE_TTL_HOURS=0.001` (hoặc chạy hàm cleanup) → bản ghi DB và file trong `server/uploads/` đều bị xóa.

# Roomly — Realtime Chat Room

Ứng dụng chat nhiều phòng thời gian thực (React + Tiptap + Node.js + Express 5 + Socket.IO + MongoDB Atlas), hỗ trợ soạn thảo rich text an toàn và đính kèm ảnh.

## Kiến trúc tổng quan

- **`client/`**: React 19 + TypeScript + Vite + Tailwind CSS v4 + Tiptap v3 (`tiptap-json`).
- **`server/`**: Node.js 24 + Express 5 + Socket.IO 4 + MongoDB official driver (`mongodb`) + `zod` + `sharp` + `file-type`.
- **Database (MongoDB Atlas, db `roomly`)**: 3 collections `rooms`, `messages`, `images` với `$jsonSchema` validator và unique index trên `clientMessageId` + `(roomId, seq)`.
- **Storage**: `StorageDriver` abstraction (`S3StorageDriver` mặc định với SeaweedFS/S3/Cloudflare R2, hoặc `LocalStorageDriver` lưu tại `server/uploads/`).

## Cài đặt & khởi chạy

### 1. Object Storage (SeaweedFS qua Docker)

```bash
docker compose up -d
```

Khởi chạy container SeaweedFS (S3 API tại `http://localhost:8333`). Server sẽ tự tạo bucket `roomly-uploads` khi khởi động.

### 2. Server

```bash
cd server
npm install
cp .env.example .env
# Điền MONGODB_URI (MongoDB Atlas replica set) vào server/.env
npm run dev
```

Server chạy mặc định tại `http://localhost:3000`. Khi khởi động, server tự kiểm tra schema/indexes, tạo bucket S3 (nếu chưa có) và seed 2 phòng mặc định (`chung`, `web`).

### 2. Client

```bash
cd client
npm install
npm run dev
```

Vite dev server chạy tại `http://localhost:5173` và proxy `/api`, `/files`, `/socket.io` tới `http://localhost:3000`.

> Để chạy UI ở chế độ stub local (không cần server): `VITE_BACKEND=local npm run dev`.

## Kiểm thử tự động

```bash
# Server (unit + integration với mongodb-memory-server)
cd server && npm test && npm run typecheck

# Client (build + lint)
cd client && npm run build && npm run lint
```

## Tài liệu chi tiết

- [docs/API.md](docs/API.md) — Đặc tả HTTP API, sự kiện Socket.IO và lược đồ MongoDB
- [docs/DECISIONS.md](docs/DECISIONS.md) — Các quyết định thiết kế, lý do chọn và giới hạn còn lại
- [docs/TESTING.md](docs/TESTING.md) — Kịch bản kiểm thử thủ công & checklist bằng chứng
- [docs/EVIDENCE.md](docs/EVIDENCE.md) — Bằng chứng kiểm chứng đa tab, đối chiếu DB/Storage & báo cáo lỗi

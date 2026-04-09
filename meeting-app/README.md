# Meeting App (MVP)

Stack: **Next.js** (frontend), **Express** + **MongoDB** + **Socket.io** (backend), **LiveKit** (video), sẵn sàng gắn **MediaPipe** (client) gọi `POST /ai/status`.

## Yêu cầu

- Node.js ≥ 20
- MongoDB: **MongoDB Atlas** (khuyến nghị) hoặc MongoDB local

### MongoDB Atlas

1. Tạo cluster tại [MongoDB Atlas](https://cloud.mongodb.com).
2. **Database Access**: tạo user + mật khẩu (ghi để dùng trong URI).
3. **Network Access**: **Add IP Address** — dev có thể dùng `0.0.0.0/0` (cho phép mọi IP); production nên thu hẹp IP.
4. **Database** → **Connect** → **Drivers** → copy chuỗi `mongodb+srv://...`.
5. Đặt vào `backend/.env` biến `MONGODB_URI`, ví dụ:
   `mongodb+srv://user:pass@cluster0.xxx.mongodb.net/meeting-app?retryWrites=true&w=majority`  
   Nếu mật khẩu có `@`, `#`, v.v. → [URL-encode](https://developer.mozilla.org/en-US/docs/Glossary/Percent-encoding) (ví dụ `@` → `%40`).

Mongoose sẽ tự dùng TLS với URI `mongodb+srv://` — không cần sửa code `db.js`.

#### Lỗi `querySrv ENOTFOUND` (DNS / SRV)

Chuỗi `mongodb+srv://` cần máy bạn **resolve được DNS kiểu SRV** (`_mongodb._tcp.<cluster>...`). Nếu báo ENOTFOUND:

- Copy lại **hostname cluster** từ Atlas (Database → **Connect** → Drivers) — tránh gõ nhầm.
- Thử **đổi DNS** (ví dụ 8.8.8.8), mạng khác, hoặc tắt VPN/proxy chặn DNS.
- Trên màn Connect, chọn tùy chọn **không dùng SRV** (nếu Atlas hiển thị) để lấy chuỗi `mongodb://host1:27017,host2:27017,...` — dán vào `MONGODB_URI` thay cho `mongodb+srv://`.

## Chạy backend

```bash
cd backend
cp .env.example .env
# Sửa MONGODB_URI (Atlas hoặc local), JWT_SECRET; điền LIVEKIT_* khi test video
npm run dev
```

API mặc định: http://localhost:4000  

**Endpoints:** `POST /auth/register`, `POST /auth/login`, `POST /rooms/create`, `POST /rooms/join`, `GET /rooms/:id`, `POST /livekit/token`, `POST /ai/status`, Socket: `join-room`, `leave-room`, `participants-updated`.

## Chạy frontend

```bash
cd frontend
cp .env.local.example .env.local
npm run dev
```

App: http://localhost:3000  

Đăng ký → Dashboard → tạo phòng → trong phòng bật **Bắt đầu cuộc gọi** (cần cấu hình LiveKit trên backend).

## LiveKit

1. Tạo project trên [LiveKit Cloud](https://cloud.livekit.io) (hoặc self-host).
2. Điền `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_URL` (dạng `wss://...`) vào `backend/.env`.

Nếu chưa cấu hình, endpoint token trả 503 — phần Socket và phòng vẫn dùng được.

## Ghi chú

- JWT lưu ở `localStorage` (MVP); production nên cân nhắc httpOnly cookie + HTTPS.
- Socket.io xác thực bằng JWT trong `handshake.auth.token`.

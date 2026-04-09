require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const { connectDb } = require('./config/db');
const authRoutes = require('./routes/auth');
const roomsRoutes = require('./routes/rooms');
const livekitRoutes = require('./routes/livekit');
const aiRoutes = require('./routes/ai');
const usersRoutes = require('./routes/users');
const notificationsRoutes = require('./routes/notifications');
const invitesRoutes = require('./routes/invites');
const interviewRoutes = require('./routes/interview');
const { attachSocketIO } = require('./socket');

const app = express();
const server = http.createServer(app);
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:3000';

app.use(
  cors({
    origin: clientOrigin,
    credentials: true,
  })
);
app.use(express.json());

app.get('/health', (_req, res) => res.json({ ok: true }));

app.use('/auth', authRoutes);
app.use('/rooms', roomsRoutes);
app.use('/livekit', livekitRoutes);
app.use('/ai', aiRoutes);
app.use('/users', usersRoutes);
app.use('/notifications', notificationsRoutes);
app.use('/invites', invitesRoutes);
app.use('/interview', interviewRoutes);

const io = new Server(server, {
  cors: { origin: clientOrigin, credentials: true },
});
app.set('io', io);
attachSocketIO(io);

const port = Number(process.env.PORT) || 4000;

connectDb()
  .then(() => {
    server
      .listen(port, () => {
        console.log(`API + Socket http://localhost:${port}`);
      })
      .on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          console.error(
            `Cổng ${port} đang được dùng. Tắt process cũ (Ctrl+C ở terminal đang chạy server) hoặc đặt PORT khác trong .env, ví dụ PORT=4001`
          );
        } else {
          console.error(err);
        }
        process.exit(1);
      });
  })
  .catch((err) => {
    console.error('MongoDB:', err.message);
    process.exit(1);
  });

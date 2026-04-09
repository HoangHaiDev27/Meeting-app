const jwt = require('jsonwebtoken');
const Room = require('./models/Room');

function attachSocketIO(io) {
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Thiếu token'));
      const secret = process.env.JWT_SECRET;
      if (!secret) return next(new Error('JWT_SECRET chưa cấu hình'));
      const payload = jwt.verify(token, secret);
      socket.userId = payload.sub;
      next();
    } catch {
      next(new Error('Token không hợp lệ'));
    }
  });

  io.on('connection', (socket) => {
    const uid = socket.userId.toString();
    socket.join(`user:${uid}`);

    socket.on('join-room', async ({ roomId }, cb) => {
      try {
        if (!roomId) {
          cb?.({ error: 'Thiếu roomId' });
          return;
        }
        const room = await Room.findById(roomId);
        if (!room) {
          cb?.({ error: 'Không tìm thấy phòng' });
          return;
        }
        const uid = socket.userId.toString();
        const allowed = room.participants.some((p) => p.toString() === uid);
        if (!allowed) {
          cb?.({ error: 'Không được phép vào phòng' });
          return;
        }
        socket.join(roomId);
        socket.data.roomId = roomId;
        const populated = await Room.findById(roomId).populate(
          'participants',
          'email'
        );
        io.to(roomId).emit('participants-updated', {
          participants: populated?.participants ?? [],
        });
        cb?.({ ok: true });
      } catch (e) {
        console.error(e);
        cb?.({ error: 'join-room lỗi' });
      }
    });

    socket.on('leave-room', async ({ roomId } = {}, cb) => {
      try {
        const rid = roomId || socket.data.roomId;
        if (!rid) {
          cb?.({ ok: true });
          return;
        }
        socket.leave(rid);
        socket.data.roomId = undefined;
        const populated = await Room.findById(rid).populate(
          'participants',
          'email'
        );
        io.to(rid).emit('participants-updated', {
          participants: populated?.participants ?? [],
        });
        cb?.({ ok: true });
      } catch (e) {
        console.error(e);
        cb?.({ error: 'leave-room lỗi' });
      }
    });

    socket.on('disconnect', async () => {
      const rid = socket.data.roomId;
      if (!rid) return;
      try {
        const populated = await Room.findById(rid).populate(
          'participants',
          'email'
        );
        io.to(rid).emit('participants-updated', {
          participants: populated?.participants ?? [],
        });
      } catch (e) {
        console.error(e);
      }
    });
  });
}

module.exports = { attachSocketIO };

const express = require('express');
const mongoose = require('mongoose');
const Room = require('../models/Room');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

/**
 * POST /invites/room
 * body: { roomId, targetUserId }
 */
router.post('/room', async (req, res) => {
  try {
    const { roomId, targetUserId } = req.body;
    if (!roomId || !targetUserId) {
      return res.status(400).json({ error: 'Cần roomId và targetUserId' });
    }
    if (!mongoose.isValidObjectId(roomId) || !mongoose.isValidObjectId(targetUserId)) {
      return res.status(400).json({ error: 'ID không hợp lệ' });
    }

    if (targetUserId === req.userId.toString()) {
      return res.status(400).json({ error: 'Không thể mời chính mình' });
    }

    const room = await Room.findById(roomId);
    if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng' });

    const uid = req.userId.toString();
    const isMember = room.participants.some((p) => p.toString() === uid);
    if (!isMember) {
      return res.status(403).json({ error: 'Bạn không ở trong phòng này' });
    }

    const target = await User.findById(targetUserId).select('email');
    if (!target) return res.status(404).json({ error: 'Không tìm thấy user' });

    if ((room.kind || 'meeting') === 'interview') {
      const existingInvite = room.inviteOnlyUserId?.toString();
      if (existingInvite && existingInvite !== targetUserId) {
        return res.status(400).json({
          error:
            'Phòng phỏng vấn 1:1 đã chọn ứng viên — không mời thêm người khác.',
        });
      }
      if (!existingInvite) {
        room.inviteOnlyUserId = targetUserId;
        await room.save();
      }
    }

    const already = room.participants.some((p) => p.toString() === targetUserId);
    if (already) {
      return res.status(400).json({ error: 'Người này đã trong phòng' });
    }

    const dup = await Notification.findOne({
      toUserId: targetUserId,
      roomId,
      type: 'room_invite',
      read: false,
    });
    if (dup) {
      const io = req.app.get('io');
      if (io) {
        io.to(`user:${targetUserId}`).emit('notification', {
          id: dup._id.toString(),
          type: 'room_invite',
          roomId: room._id.toString(),
          roomName: room.name,
          fromEmail: (await User.findById(req.userId).select('email').lean())?.email,
          createdAt: dup.createdAt,
        });
      }
      return res.json({
        ok: true,
        message: 'Đã gửi lại thông báo (lời mời trước chưa đọc)',
        notificationId: dup._id.toString(),
      });
    }

    const notif = await Notification.create({
      toUserId: targetUserId,
      type: 'room_invite',
      roomId: room._id,
      fromUserId: req.userId,
      read: false,
    });

    const fromUser = await User.findById(req.userId).select('email').lean();

    const io = req.app.get('io');
    if (io) {
      io.to(`user:${targetUserId}`).emit('notification', {
        id: notif._id.toString(),
        type: 'room_invite',
        roomId: room._id.toString(),
        roomName: room.name,
        fromEmail: fromUser?.email ?? '?',
        createdAt: notif.createdAt,
      });
    }

    return res.status(201).json({
      ok: true,
      notificationId: notif._id.toString(),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Gửi lời mời thất bại' });
  }
});

module.exports = router;

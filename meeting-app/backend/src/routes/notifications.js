const express = require('express');
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const Room = require('../models/Room');
const User = require('../models/User');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    const list = await Notification.find({ toUserId: req.userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('roomId', 'name')
      .populate('fromUserId', 'email')
      .lean();

    const notifications = list.map((n) => ({
      id: n._id.toString(),
      type: n.type,
      read: n.read,
      createdAt: n.createdAt,
      roomId: n.roomId?._id?.toString(),
      roomName: n.roomId?.name ?? 'Phòng',
      fromEmail: n.fromUserId?.email ?? '?',
      fromUserId: n.fromUserId?._id?.toString(),
    }));

    const unread = notifications.filter((n) => !n.read).length;

    return res.json({ notifications, unread });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Không tải được thông báo' });
  }
});

router.patch('/:id/read', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'ID không hợp lệ' });
    }
    const n = await Notification.findOneAndUpdate(
      { _id: id, toUserId: req.userId },
      { read: true },
      { new: true }
    );
    if (!n) return res.status(404).json({ error: 'Không tìm thấy' });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Cập nhật thất bại' });
  }
});

router.patch('/read-all', async (req, res) => {
  try {
    await Notification.updateMany(
      { toUserId: req.userId, read: false },
      { read: true }
    );
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Cập nhật thất bại' });
  }
});

module.exports = router;

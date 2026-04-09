const express = require('express');
const mongoose = require('mongoose');
const AiStatusLog = require('../models/AiStatusLog');
const Room = require('../models/Room');
const { authMiddleware } = require('../middleware/auth');
const openai = require('../services/openai');

const router = express.Router();
router.use(authMiddleware);

router.post('/status', async (req, res) => {
  try {
    const { roomId, status, meta } = req.body;
    if (!roomId || !status) {
      return res.status(400).json({ error: 'Cần roomId và status' });
    }
    const allowed = ['focused', 'away', 'sleepy'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'status không hợp lệ' });
    }

    const room = await Room.findById(roomId);
    if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng' });

    const uid = req.userId.toString();
    const isMember = room.participants.some((p) => p.toString() === uid);
    if (!isMember) {
      return res.status(403).json({ error: 'Bạn không ở trong phòng' });
    }

    await AiStatusLog.create({
      userId: req.userId,
      roomId,
      status,
      meta: meta ?? undefined,
    });

    return res.status(204).send();
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Ghi trạng thái AI thất bại' });
  }
});

/**
 * Giám sát camera ứng viên (Vision) — chỉ chủ phòng, phòng interview, khuyến nghị bật monitor trong session.
 * body: { roomId, imageBase64 } — JPEG/PNG base64 không có tiền tố data:
 */
router.post('/interview/vision', async (req, res) => {
  try {
    const { roomId, imageBase64 } = req.body ?? {};
    if (!roomId || !imageBase64) {
      return res.status(400).json({ error: 'Cần roomId và imageBase64' });
    }
    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({ error: 'roomId không hợp lệ' });
    }

    const room = await Room.findById(roomId);
    if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng' });
    if ((room.kind || 'meeting') !== 'interview') {
      return res.status(400).json({ error: 'Chỉ dùng cho phòng phỏng vấn' });
    }
    if (room.hostId.toString() !== req.userId.toString()) {
      return res.status(403).json({ error: 'Chỉ chủ phòng dùng giám sát AI' });
    }

    const b64 =
      typeof imageBase64 === 'string'
        ? imageBase64.replace(/^data:image\/\w+;base64,/, '')
        : '';
    if (b64.length < 100) {
      return res.status(400).json({ error: 'Ảnh không hợp lệ' });
    }

    const rules = room.interview?.monitorRules || '';
    const result = await openai.analyzeInterviewFrame(b64, rules);
    return res.json(result);
  } catch (err) {
    const code = err.statusCode || 500;
    console.error(err);
    return res.status(code).json({ error: err.message || 'Phân tích ảnh thất bại' });
  }
});

module.exports = router;

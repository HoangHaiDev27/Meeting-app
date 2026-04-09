const express = require('express');
const { AccessToken } = require('livekit-server-sdk');
const Room = require('../models/Room');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

router.post('/token', async (req, res) => {
  try {
    const { roomId } = req.body;
    if (!roomId) return res.status(400).json({ error: 'Cần roomId' });

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const livekitUrl = process.env.LIVEKIT_URL;

    if (!apiKey || !apiSecret || !livekitUrl) {
      return res.status(503).json({
        error:
          'LiveKit chưa cấu hình (LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_URL)',
      });
    }

    const room = await Room.findById(roomId);
    if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng' });

    const uid = req.userId.toString();
    const allowed = room.participants.some((p) => p.toString() === uid);
    if (!allowed) {
      return res.status(403).json({ error: 'Bạn chưa tham gia phòng này' });
    }

    const at = new AccessToken(apiKey, apiSecret, { identity: uid });
    at.addGrant({
      room: room.livekitRoomName,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
    });
    const token = await at.toJwt();

    return res.json({ token, livekitUrl, roomName: room.livekitRoomName });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Tạo token LiveKit thất bại' });
  }
});

module.exports = router;

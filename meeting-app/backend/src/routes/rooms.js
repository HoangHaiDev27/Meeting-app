const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const AiStatusLog = require('../models/AiStatusLog');
const Notification = require('../models/Notification');
const Room = require('../models/Room');
const interviewRouter = require('./interview');
const {
  sanitizeRuleIds,
  compileMonitorRuleIds,
} = require('../config/interviewRulePresets');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.use(authMiddleware);

function roomPayload(room, userId) {
  const uid = userId?.toString();
  const isHost = room.hostId.toString() === uid;
  const interview = interviewRouter.serializeInterview(room.interview, isHost);
  return {
    id: room._id,
    name: room.name,
    hostId: room.hostId,
    participants: room.participants,
    livekitRoomName: room.livekitRoomName,
    isHost,
    kind: room.kind || 'meeting',
    inviteOnlyUserId: room.inviteOnlyUserId ?? null,
    interview,
  };
}

router.post('/create', async (req, res) => {
  try {
    const { name, kind } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Cần tên phòng' });

    const roomKind = kind === 'interview' ? 'interview' : 'meeting';

    const hostId = req.userId;

    let interviewPayload;
    if (roomKind === 'interview') {
      const rawQs = req.body.interviewQuestions;
      const questions = Array.isArray(rawQs)
        ? rawQs.map((q) => String(q ?? '').trim()).filter(Boolean)
        : [];
      if (questions.length === 0) {
        return res.status(400).json({
          error:
            'Phỏng vấn cần ít nhất một câu hỏi — chọn số câu và điền nội dung khi tạo phòng.',
        });
      }
      const monitorRuleIds = sanitizeRuleIds(req.body.monitorRuleIds);
      const monitorRules = compileMonitorRuleIds(monitorRuleIds);

      interviewPayload = {
        questions,
        currentIndex: -1,
        awaitingAnswer: false,
        aiInterviewerEnabled: !!req.body.aiInterviewerEnabled,
        hostJoinsCall: req.body.hostJoinsCall !== false,
        monitorEnabled: !!req.body.monitorEnabled,
        monitorRuleIds,
        monitorRules,
        lastAiInterviewerLine: '',
        sessionPhase: 'idle',
        readinessReply: '',
        replies: [],
        aiSummaryForHost: '',
        aiSummaryUpdatedAt: null,
        aiSummaryError: '',
      };
    }

    const createDoc = {
      name: name.trim(),
      hostId,
      participants: [hostId],
      livekitRoomName: `room_${crypto.randomBytes(12).toString('hex')}`,
      kind: roomKind,
      inviteOnlyUserId: null,
    };
    if (interviewPayload) {
      createDoc.interview = interviewPayload;
    }

    const room = await Room.create(createDoc);

    return res.status(201).json({
      room: roomPayload(room, req.userId),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Tạo phòng thất bại' });
  }
});

router.post('/join', async (req, res) => {
  try {
    const raw = req.body?.roomId;
    const roomId = typeof raw === 'string' ? raw.trim() : '';
    if (!roomId) return res.status(400).json({ error: 'Cần roomId' });

    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({
        error:
          'roomId không hợp lệ — dán đúng ID phòng (24 ký tự hex), không phải tên LiveKit hay URL.',
      });
    }

    const room = await Room.findById(roomId);
    if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng' });

    if (!mongoose.isValidObjectId(req.userId)) {
      return res.status(401).json({ error: 'Token user không hợp lệ' });
    }

    const userOid = new mongoose.Types.ObjectId(req.userId);
    const idStr = userOid.toString();
    const hostStr = room.hostId.toString();

    if ((room.kind || 'meeting') === 'interview') {
      if (idStr !== hostStr) {
        const inviteId = room.inviteOnlyUserId?.toString();
        if (!inviteId) {
          return res.status(403).json({
            error:
              'Phòng phỏng vấn chỉ dành cho người được chủ phòng mời. Vui lòng chờ lời mời qua thông báo.',
          });
        }
        if (idStr !== inviteId) {
          return res.status(403).json({
            error: 'Bạn không phải ứng viên được mời vào phòng phỏng vấn này.',
          });
        }
      }

      const alreadyIn = room.participants.some((p) => p.toString() === idStr);
      if (!alreadyIn && room.participants.length >= 2) {
        return res.status(403).json({ error: 'Phòng phỏng vấn 1:1 đã đủ người.' });
      }
    }

    const has = room.participants.some((p) => p.toString() === idStr);
    if (!has) {
      room.participants.push(userOid);
      await room.save();
    }

    const populated = await Room.findById(roomId).populate('participants', 'email');

    return res.json({
      room: roomPayload(populated, req.userId),
    });
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ error: 'roomId hoặc dữ liệu không hợp lệ' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Vào phòng thất bại' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'ID phòng không hợp lệ' });
    }
    const room = await Room.findById(id).populate('participants', 'email');
    if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng' });

    return res.json({
      room: roomPayload(room, req.userId),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Lấy thông tin phòng thất bại' });
  }
});

/** Chủ phòng kết thúc cuộc họp: xóa phòng + thông báo socket cho mọi người */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'ID phòng không hợp lệ' });
    }

    const room = await Room.findById(id);
    if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng' });

    if (room.hostId.toString() !== req.userId.toString()) {
      return res.status(403).json({ error: 'Chỉ chủ phòng mới kết thúc cuộc họp' });
    }

    const io = req.app.get('io');
    if (io) {
      io.to(id).emit('room-ended', { roomId: id, reason: 'host_ended' });
    }

    await Notification.deleteMany({ roomId: id });
    await AiStatusLog.deleteMany({ roomId: id });
    await Room.findByIdAndDelete(id);

    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Không xóa được phòng' });
  }
});

module.exports = router;

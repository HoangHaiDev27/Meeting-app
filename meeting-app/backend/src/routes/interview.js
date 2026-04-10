const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const Room = require('../models/Room');
const { authMiddleware } = require('../middleware/auth');
const openai = require('../services/openai');
const {
  compileMonitorRuleIds,
  sanitizeRuleIds,
  READINESS_QUESTION_VI,
} = require('../config/interviewRulePresets');

const router = express.Router();
router.use(authMiddleware);

const uploadVoice = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
});

function normalizePhase(inv) {
  const p = inv?.sessionPhase;
  if (p && ['idle', 'readiness', 'running', 'finished'].includes(p)) return p;
  const idx = inv?.currentIndex ?? -1;
  if (idx >= 0) return 'running';
  return 'idle';
}

function serializeInterview(inv, opts = {}) {
  const forHost = opts.forHost === true;
  if (!inv) {
    return {
      questions: [],
      currentIndex: -1,
      awaitingAnswer: false,
      aiInterviewerEnabled: false,
      hostJoinsCall: true,
      monitorEnabled: false,
      monitorRules: '',
      monitorRuleIds: [],
      lastAiInterviewerLine: '',
      sessionPhase: 'idle',
      readinessReply: '',
      replies: [],
      aiSummaryForHost: '',
      aiSummaryUpdatedAt: null,
      aiSummaryError: '',
      workflow: null,
      workflowGeneratedAt: null,
      transcripts: [],
      voiceReportForHost: '',
      voiceReportUpdatedAt: null,
      voiceReportError: '',
    };
  }
  const base = {
    questions: inv.questions || [],
    currentIndex: inv.currentIndex ?? -1,
    awaitingAnswer: !!inv.awaitingAnswer,
    aiInterviewerEnabled: !!inv.aiInterviewerEnabled,
    hostJoinsCall: inv.hostJoinsCall !== false,
    monitorEnabled: !!inv.monitorEnabled,
    monitorRules: inv.monitorRules || '',
    monitorRuleIds: inv.monitorRuleIds || [],
    lastAiInterviewerLine: inv.lastAiInterviewerLine || '',
    sessionPhase: normalizePhase(inv),
    readinessReply: inv.readinessReply || '',
    replies: inv.replies || [],
    workflow: inv.workflow ?? null,
    workflowGeneratedAt: inv.workflowGeneratedAt || null,
  };
  if (forHost) {
    base.aiSummaryForHost = inv.aiSummaryForHost || '';
    base.aiSummaryUpdatedAt = inv.aiSummaryUpdatedAt || null;
    base.aiSummaryError = inv.aiSummaryError || '';
    base.transcripts = inv.transcripts || [];
    base.voiceReportForHost = inv.voiceReportForHost || '';
    base.voiceReportUpdatedAt = inv.voiceReportUpdatedAt || null;
    base.voiceReportError = inv.voiceReportError || '';
  } else {
    base.aiSummaryForHost = '';
    base.aiSummaryUpdatedAt = null;
    base.aiSummaryError = '';
    base.transcripts = [];
    base.voiceReportForHost = '';
    base.voiceReportUpdatedAt = null;
    base.voiceReportError = '';
  }
  return base;
}

/** Sinh lời AI cho câu hiện tại (readiness hoặc running); bỏ qua nếu tắt AI PV */
async function applyAiInterviewerLine(room) {
  const inv = room.interview;
  if (!inv?.aiInterviewerEnabled) return;
  const phase = normalizePhase(inv);
  if (phase === 'finished') {
    inv.lastAiInterviewerLine = '';
    return;
  }
  const qs = inv.questions || [];
  const idx = inv.currentIndex ?? -1;
  let qtext;
  if (phase === 'readiness') {
    qtext = READINESS_QUESTION_VI;
  } else if (phase === 'running' && idx >= 0 && idx < qs.length) {
    qtext = qs[idx];
  } else {
    inv.lastAiInterviewerLine = '';
    return;
  }
  try {
    inv.lastAiInterviewerLine = await openai.buildInterviewerLine(qtext);
  } catch (e) {
    inv.lastAiInterviewerLine = '';
    console.error(e);
  }
}

async function refreshAiSummary(room) {
  const inv = room.interview;
  if (!inv) return;
  const qs = inv.questions || [];
  try {
    const summary = await openai.summarizeInterviewAnswersForHost({
      roomName: room.name,
      readinessQuestion: READINESS_QUESTION_VI,
      questions: qs,
      readinessReply: inv.readinessReply || '',
      replies: inv.replies || [],
    });
    inv.aiSummaryForHost = summary;
    inv.aiSummaryUpdatedAt = new Date();
    inv.aiSummaryError = '';
  } catch (e) {
    inv.aiSummaryError = e.message || 'OpenAI lỗi';
    inv.aiSummaryUpdatedAt = new Date();
  }
}

function stepIdForInterview(inv) {
  const phase = normalizePhase(inv);
  if (phase === 'readiness') return 'readiness';
  if (phase === 'running') return `question_${inv.currentIndex ?? 0}`;
  if (phase === 'finished') return 'finished';
  return 'idle';
}

async function refreshVoiceReport(room) {
  const inv = room.interview;
  if (!inv) return;
  if (!openai.voiceInterviewEnabled()) {
    return;
  }
  try {
    const report = await openai.buildVoiceInterviewReportForHost({
      roomName: room.name,
      questions: inv.questions || [],
      readinessQuestion: READINESS_QUESTION_VI,
      readinessReply: inv.readinessReply || '',
      replies: inv.replies || [],
      transcripts: inv.transcripts || [],
      workflow: inv.workflow || null,
    });
    inv.voiceReportForHost = report;
    inv.voiceReportUpdatedAt = new Date();
    inv.voiceReportError = '';
  } catch (e) {
    inv.voiceReportError = e.message || 'OpenAI lỗi';
    inv.voiceReportUpdatedAt = new Date();
  }
}

/**
 * Lưu trả lời (text hoặc sau Whisper), chuyển bước, AI line + tóm tắt + báo cáo voice.
 * @param {'manual'|'whisper'} transcriptSource
 */
async function submitInterviewAnswer(room, replyText, transcriptSource = 'manual') {
  if (!room.interview) room.interview = {};
  const inv = room.interview;
  const phase = normalizePhase(inv);
  const qs = inv.questions ?? [];

  if (!inv.awaitingAnswer) {
    const err = new Error('Không có câu đang chờ xác nhận');
    err.statusCode = 400;
    throw err;
  }

  const stepId = stepIdForInterview(inv);
  const trimmed =
    typeof replyText === 'string' ? replyText.slice(0, 8000).trim() : '';

  if (phase === 'readiness') {
    inv.readinessReply = trimmed;
    inv.sessionPhase = 'running';
    inv.currentIndex = 0;
    inv.awaitingAnswer = true;
    inv.lastAiInterviewerLine = '';
  } else if (phase === 'running') {
    const i = inv.currentIndex ?? 0;
    if (i < 0 || i >= qs.length) {
      const err = new Error('Trạng thái câu hỏi không hợp lệ');
      err.statusCode = 400;
      throw err;
    }
    if (!inv.replies) inv.replies = [];
    while (inv.replies.length <= i) {
      inv.replies.push('');
    }
    inv.replies[i] = trimmed;

    const next = i + 1;
    if (next >= qs.length) {
      inv.sessionPhase = 'finished';
      inv.currentIndex = -1;
      inv.awaitingAnswer = false;
      inv.lastAiInterviewerLine = '';
    } else {
      inv.currentIndex = next;
      inv.awaitingAnswer = true;
      inv.lastAiInterviewerLine = '';
    }
  } else {
    const err = new Error('Buổi phỏng vấn không đang diễn ra');
    err.statusCode = 400;
    throw err;
  }

  if (trimmed) {
    if (!inv.transcripts) inv.transcripts = [];
    inv.transcripts.push({
      stepId,
      text: trimmed,
      source: transcriptSource === 'whisper' ? 'whisper' : 'manual',
      at: new Date(),
    });
  }

  await room.save();

  await applyAiInterviewerLine(room);
  await refreshAiSummary(room);
  await refreshVoiceReport(room);
  await room.save();
}

function emitInterview(io, roomId, room) {
  if (!io) return;
  io.to(roomId).emit('interview-updated', {
    roomId,
    interview: serializeInterview(room.interview, { forHost: false }),
  });
}

function emitSummaryToHost(io, roomId, room) {
  if (!io) return;
  const hostId = room.hostId.toString();
  const inv = room.interview || {};
  io.to(`user:${hostId}`).emit('interview-summary-host', {
    roomId,
    aiSummaryForHost: inv.aiSummaryForHost || '',
    aiSummaryUpdatedAt: inv.aiSummaryUpdatedAt || null,
    aiSummaryError: inv.aiSummaryError || '',
    voiceReportForHost: inv.voiceReportForHost || '',
    voiceReportUpdatedAt: inv.voiceReportUpdatedAt || null,
    voiceReportError: inv.voiceReportError || '',
    transcripts: inv.transcripts || [],
  });
}

function requireInterviewRoom(room) {
  if (!room) return { error: 'Không tìm thấy phòng', status: 404 };
  if ((room.kind || 'meeting') !== 'interview') {
    return { error: 'Phòng này không phải phỏng vấn 1:1', status: 400 };
  }
  return null;
}

/** Chủ phòng: cập nhật (AI, giám sát, rule id — khi đổi rule thì biên dịch lại) */
router.put('/session/:roomId', async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({ error: 'roomId không hợp lệ' });
    }

    const room = await Room.findById(roomId);
    const verr = requireInterviewRoom(room);
    if (verr) return res.status(verr.status).json({ error: verr.error });

    if (room.hostId.toString() !== req.userId.toString()) {
      return res.status(403).json({ error: 'Chỉ chủ phòng chỉnh được buổi phỏng vấn' });
    }

    const {
      questions,
      aiInterviewerEnabled,
      hostJoinsCall,
      monitorEnabled,
      monitorRules,
      monitorRuleIds,
    } = req.body ?? {};

    if (!room.interview) room.interview = {};

    if (Array.isArray(questions)) {
      room.interview.questions = questions
        .map((q) => (typeof q === 'string' ? q.trim() : ''))
        .filter(Boolean);
    }
    if (typeof aiInterviewerEnabled === 'boolean') {
      room.interview.aiInterviewerEnabled = aiInterviewerEnabled;
    }
    if (typeof hostJoinsCall === 'boolean') {
      room.interview.hostJoinsCall = hostJoinsCall;
    }
    if (typeof monitorEnabled === 'boolean') {
      room.interview.monitorEnabled = monitorEnabled;
    }
    if (typeof monitorRules === 'string') {
      room.interview.monitorRules = monitorRules;
    }
    if (monitorRuleIds !== undefined) {
      room.interview.monitorRuleIds = sanitizeRuleIds(monitorRuleIds);
      room.interview.monitorRules = compileMonitorRuleIds(room.interview.monitorRuleIds);
    }

    await room.save();
    const io = req.app.get('io');
    emitInterview(io, roomId, room);
    emitSummaryToHost(io, roomId, room);

    return res.json({ interview: serializeInterview(room.interview, { forHost: true }) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Lưu buổi phỏng vấn thất bại' });
  }
});

/** Chủ phòng: bắt đầu — bước đầu là câu “sẵn sàng phỏng vấn” */
router.post('/session/:roomId/start', async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({ error: 'roomId không hợp lệ' });
    }

    const room = await Room.findById(roomId);
    const verr = requireInterviewRoom(room);
    if (verr) return res.status(verr.status).json({ error: verr.error });

    if (room.hostId.toString() !== req.userId.toString()) {
      return res.status(403).json({ error: 'Chỉ chủ phòng' });
    }

    const qs = room.interview?.questions ?? [];
    if (qs.length === 0) {
      return res.status(400).json({ error: 'Chưa có câu hỏi (đã cấu hình lúc tạo phòng)' });
    }

    if (!room.interview) room.interview = {};
    room.interview.sessionPhase = 'readiness';
    room.interview.currentIndex = -1;
    room.interview.awaitingAnswer = true;
    room.interview.lastAiInterviewerLine = '';
    room.interview.readinessReply = '';
    room.interview.replies = [];
    room.interview.aiSummaryForHost = '';
    room.interview.aiSummaryError = '';
    room.interview.aiSummaryUpdatedAt = null;
    room.interview.transcripts = [];
    room.interview.voiceReportForHost = '';
    room.interview.voiceReportError = '';
    room.interview.voiceReportUpdatedAt = null;

    await room.save();

    if (room.interview.aiInterviewerEnabled) {
      await applyAiInterviewerLine(room);
      await room.save();
    }

    const io = req.app.get('io');
    emitInterview(io, roomId, room);
    emitSummaryToHost(io, roomId, room);

    return res.json({ interview: serializeInterview(room.interview, { forHost: true }) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Không bắt đầu được' });
  }
});

/** Ứng viên: đã trả lời xong — lưu nội dung, chuyển câu, AI tổng hợp cho chủ phòng */
router.post('/session/:roomId/answer-done', async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({ error: 'roomId không hợp lệ' });
    }

    const room = await Room.findById(roomId);
    const verr = requireInterviewRoom(room);
    if (verr) return res.status(verr.status).json({ error: verr.error });

    const uid = req.userId.toString();
    if (room.hostId.toString() === uid) {
      return res.status(400).json({ error: 'Chỉ ứng viên xác nhận được' });
    }

    const inviteId = room.inviteOnlyUserId?.toString();
    if (!inviteId || inviteId !== uid) {
      return res.status(403).json({ error: 'Bạn không phải ứng viên của phòng này' });
    }

    const replyText =
      typeof req.body?.replyText === 'string'
        ? req.body.replyText.slice(0, 8000).trim()
        : '';

    try {
      await submitInterviewAnswer(room, replyText, 'manual');
    } catch (e) {
      if (e.statusCode) {
        return res.status(e.statusCode).json({ error: e.message });
      }
      throw e;
    }

    const io = req.app.get('io');
    emitInterview(io, roomId, room);
    emitSummaryToHost(io, roomId, room);

    return res.json({ interview: serializeInterview(room.interview, { forHost: false }) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Không cập nhật được' });
  }
});

/** Chủ phòng: ép chuyển câu — cập nhật lại tóm tắt nếu có dữ liệu */
router.post('/session/:roomId/next', async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({ error: 'roomId không hợp lệ' });
    }

    const room = await Room.findById(roomId);
    const verr = requireInterviewRoom(room);
    if (verr) return res.status(verr.status).json({ error: verr.error });

    if (room.hostId.toString() !== req.userId.toString()) {
      return res.status(403).json({ error: 'Chỉ chủ phòng' });
    }

    if (!room.interview) room.interview = {};
    const qs = room.interview.questions ?? [];
    const phase = normalizePhase(room.interview);

    if (phase === 'readiness') {
      room.interview.sessionPhase = 'running';
      room.interview.currentIndex = 0;
      room.interview.awaitingAnswer = true;
      room.interview.lastAiInterviewerLine = '';
    } else if (phase === 'running') {
      const i = room.interview.currentIndex ?? 0;
      if (i < 0 || i >= qs.length) {
        return res.status(400).json({ error: 'Không có câu đang chạy' });
      }
      const next = i + 1;
      if (next >= qs.length) {
        room.interview.sessionPhase = 'finished';
        room.interview.currentIndex = -1;
        room.interview.awaitingAnswer = false;
        room.interview.lastAiInterviewerLine = '';
      } else {
        room.interview.currentIndex = next;
        room.interview.awaitingAnswer = true;
        room.interview.lastAiInterviewerLine = '';
      }
    } else {
      return res.status(400).json({ error: 'Không thể chuyển câu lúc này' });
    }

    await room.save();

    await applyAiInterviewerLine(room);
    await refreshAiSummary(room);
    await refreshVoiceReport(room);
    await room.save();

    const io = req.app.get('io');
    emitInterview(io, roomId, room);
    emitSummaryToHost(io, roomId, room);

    return res.json({ interview: serializeInterview(room.interview, { forHost: true }) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Không chuyển câu được' });
  }
});

/** Chủ phòng: sinh workflow từ danh sách câu hỏi (JSON) */
router.post('/session/:roomId/workflow', async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({ error: 'roomId không hợp lệ' });
    }

    const room = await Room.findById(roomId);
    const verr = requireInterviewRoom(room);
    if (verr) return res.status(verr.status).json({ error: verr.error });

    if (room.hostId.toString() !== req.userId.toString()) {
      return res.status(403).json({ error: 'Chỉ chủ phòng' });
    }

    const qs = room.interview?.questions ?? [];
    if (qs.length === 0) {
      return res.status(400).json({ error: 'Chưa có câu hỏi' });
    }

    if (!room.interview) room.interview = {};
    const workflow = await openai.generateInterviewWorkflow(qs);
    room.interview.workflow = workflow;
    room.interview.workflowGeneratedAt = new Date();

    await room.save();

    const io = req.app.get('io');
    emitInterview(io, roomId, room);
    emitSummaryToHost(io, roomId, room);

    return res.json({
      workflow,
      interview: serializeInterview(room.interview, { forHost: true }),
    });
  } catch (err) {
    const code = err.statusCode || 500;
    console.error(err);
    return res.status(code).json({ error: err.message || 'Không tạo workflow được' });
  }
});

/** Metadata bước voice (ứng viên / chủ) */
router.get('/session/:roomId/voice/current', async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({ error: 'roomId không hợp lệ' });
    }

    const room = await Room.findById(roomId);
    const verr = requireInterviewRoom(room);
    if (verr) return res.status(verr.status).json({ error: verr.error });

    const uid = req.userId.toString();
    const isHost = room.hostId.toString() === uid;
    const inviteId = room.inviteOnlyUserId?.toString();
    if (!isHost && inviteId !== uid) {
      return res.status(403).json({ error: 'Không có quyền xem' });
    }

    const inv = room.interview || {};
    const phase = normalizePhase(inv);
    return res.json({
      voiceInterviewEnabled: openai.voiceInterviewEnabled(),
      sessionPhase: phase,
      awaitingAnswer: !!inv.awaitingAnswer,
      currentIndex: inv.currentIndex ?? -1,
      lastAiInterviewerLine: inv.lastAiInterviewerLine || '',
      aiInterviewerEnabled: !!inv.aiInterviewerEnabled,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Lỗi server' });
  }
});

/** TTS — lời phỏng vấn AI hiện tại (mp3) */
router.get('/session/:roomId/voice/tts', async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({ error: 'roomId không hợp lệ' });
    }

    const room = await Room.findById(roomId);
    const verr = requireInterviewRoom(room);
    if (verr) return res.status(verr.status).json({ error: verr.error });

    const uid = req.userId.toString();
    const isHost = room.hostId.toString() === uid;
    const inviteId = room.inviteOnlyUserId?.toString();
    if (!isHost && inviteId !== uid) {
      return res.status(403).json({ error: 'Không có quyền' });
    }

    if (!openai.voiceInterviewEnabled()) {
      return res.status(503).json({ error: 'Tính năng giọng nói tắt (VOICE_INTERVIEW_ENABLED=0)' });
    }

    const inv = room.interview || {};
    if (!inv.aiInterviewerEnabled) {
      return res.status(400).json({ error: 'Bật AI phỏng vấn để dùng TTS' });
    }

    const line = (inv.lastAiInterviewerLine || '').trim();
    if (!line) {
      return res.status(400).json({
        error: 'Chưa có lời phỏng vấn — chờ AI sinh lời hoặc bấm Tạo lời AI',
      });
    }

    const buf = await openai.textToSpeechMp3(line);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(buf);
  } catch (err) {
    const code = err.statusCode || 500;
    console.error(err);
    return res.status(code).json({ error: err.message || 'TTS lỗi' });
  }
});

/** Ứng viên: upload audio → Whisper → cùng luồng answer-done */
router.post(
  '/session/:roomId/voice/answer',
  uploadVoice.single('audio'),
  async (req, res) => {
    try {
      const { roomId } = req.params;
      if (!mongoose.isValidObjectId(roomId)) {
        return res.status(400).json({ error: 'roomId không hợp lệ' });
      }

      const room = await Room.findById(roomId);
      const verr = requireInterviewRoom(room);
      if (verr) return res.status(verr.status).json({ error: verr.error });

      const uid = req.userId.toString();
      if (room.hostId.toString() === uid) {
        return res.status(400).json({ error: 'Chỉ ứng viên gửi được' });
      }

      const inviteId = room.inviteOnlyUserId?.toString();
      if (!inviteId || inviteId !== uid) {
        return res.status(403).json({ error: 'Bạn không phải ứng viên của phòng này' });
      }

      if (!openai.voiceInterviewEnabled()) {
        return res.status(503).json({ error: 'Tính năng giọng nói tắt (VOICE_INTERVIEW_ENABLED=0)' });
      }

      if (!req.file?.buffer) {
        return res.status(400).json({ error: 'Thiếu file audio (field: audio)' });
      }

      const text = await openai.transcribeAudio(
        req.file.buffer,
        req.file.originalname || 'audio.webm',
        req.file.mimetype
      );

      try {
        await submitInterviewAnswer(room, text, 'whisper');
      } catch (e) {
        if (e.statusCode) {
          return res.status(e.statusCode).json({ error: e.message });
        }
        throw e;
      }

      const io = req.app.get('io');
      emitInterview(io, roomId, room);
      emitSummaryToHost(io, roomId, room);

      return res.json({
        transcript: text,
        interview: serializeInterview(room.interview, { forHost: false }),
      });
    } catch (err) {
      const code = err.statusCode || 500;
      console.error(err);
      return res.status(code).json({ error: err.message || 'Không xử lý được audio' });
    }
  }
);

/** Sinh lời AI — chủ phòng; ứng viên được phép khi chủ không tham gia video + bật AI PV */
router.post('/session/:roomId/ai-line', async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({ error: 'roomId không hợp lệ' });
    }

    const room = await Room.findById(roomId);
    const verr = requireInterviewRoom(room);
    if (verr) return res.status(verr.status).json({ error: verr.error });

    const uid = req.userId.toString();
    const isHost = room.hostId.toString() === uid;
    const inviteId = room.inviteOnlyUserId?.toString();
    const isInvitee = inviteId && inviteId === uid;
    if (!room.interview) room.interview = {};
    const inv = room.interview;
    const canInviteeAi =
      isInvitee &&
      inv.hostJoinsCall === false &&
      inv.aiInterviewerEnabled;

    if (!isHost && !canInviteeAi) {
      return res.status(403).json({
        error: isInvitee
          ? 'Chỉ chủ phòng hoặc ứng viên (khi chủ không tham gia video) mới tạo lời AI'
          : 'Chỉ chủ phòng',
      });
    }

    if (!inv.aiInterviewerEnabled) {
      return res.status(400).json({ error: 'Chưa bật AI phỏng vấn' });
    }
    const phase = normalizePhase(inv);
    const qs = inv.questions ?? [];
    const idx = inv.currentIndex ?? -1;
    const hasQuestion =
      phase === 'readiness' ||
      (phase === 'running' && idx >= 0 && idx < qs.length);
    if (!hasQuestion) {
      return res.status(400).json({ error: 'Không có câu hiện tại để tạo lời AI' });
    }
    await applyAiInterviewerLine(room);

    await room.save();

    const io = req.app.get('io');
    emitInterview(io, roomId, room);
    emitSummaryToHost(io, roomId, room);

    const line = inv.lastAiInterviewerLine || '';
    const forHost = isHost;
    return res.json({
      line,
      interview: serializeInterview(room.interview, { forHost }),
    });
  } catch (err) {
    const code = err.statusCode || 500;
    console.error(err);
    return res.status(code).json({ error: err.message || 'OpenAI lỗi' });
  }
});

/** `isHost` = trả về đủ trường tóm tắt AI cho chủ phòng */
router.serializeInterview = (inv, isHost) =>
  serializeInterview(inv, { forHost: !!isHost });

router.emitInterview = emitInterview;
module.exports = router;

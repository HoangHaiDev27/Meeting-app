const mongoose = require('mongoose');

const interviewSchema = new mongoose.Schema(
  {
    /** Danh sách câu hỏi do chủ phòng nhập */
    questions: { type: [String], default: [] },
    /** -1 = chưa bắt đầu; 0..n-1 = câu đang hỏi */
    currentIndex: { type: Number, default: -1 },
    /** Đang chờ ứng viên bấm "đã trả lời xong" */
    awaitingAnswer: { type: Boolean, default: false },
    /** Bật chế độ AI đọc câu hỏi (lời người PV) */
    aiInterviewerEnabled: { type: Boolean, default: false },
    /** false = chủ phòng chỉ điều phối / xem tóm tắt, không bắt buộc vào LiveKit */
    hostJoinsCall: { type: Boolean, default: true },
    /** Bật giám sát khung hình camera ứng viên */
    monitorEnabled: { type: Boolean, default: false },
    /** Rule tùy chỉnh cho vision (tiếng Việt) */
    monitorRules: { type: String, default: '' },
    /** Dòng lời AI gần nhất (hiển thị cho cả hai) */
    lastAiInterviewerLine: { type: String, default: '' },
    /** idle → readiness (câu sẵn sàng) → running (câu hỏi) → finished */
    sessionPhase: {
      type: String,
      enum: ['idle', 'readiness', 'running', 'finished'],
      default: 'idle',
    },
    /** Id rule chọn lúc tạo phòng (interviewRulePresets) */
    monitorRuleIds: { type: [String], default: [] },
    /** Nội dung ứng viên gửi ở bước “sẵn sàng” */
    readinessReply: { type: String, default: '' },
    /** Trả lời theo từng câu (index khớp questions) */
    replies: { type: [String], default: [] },
    /** AI tổng hợp cho chủ phòng (cập nhật sau mỗi lần có trả lời mới) */
    aiSummaryForHost: { type: String, default: '' },
    aiSummaryUpdatedAt: { type: Date, default: null },
    aiSummaryError: { type: String, default: '' },
    /** Workflow JSON do AI sinh từ danh sách câu hỏi (bước readiness → câu hỏi → closing) */
    workflow: { type: mongoose.Schema.Types.Mixed, default: null },
    workflowGeneratedAt: { type: Date, default: null },
    /** Bản ghi nhận dạng giọng (Whisper) + nguồn */
    transcripts: {
      type: [
        {
          stepId: { type: String, default: '' },
          text: { type: String, default: '' },
          source: {
            type: String,
            enum: ['whisper', 'manual'],
            default: 'whisper',
          },
          at: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    /** Báo cáo chi tiết buổi PV (voice + transcript) — chỉ chủ xem */
    voiceReportForHost: { type: String, default: '' },
    voiceReportUpdatedAt: { type: Date, default: null },
    voiceReportError: { type: String, default: '' },
  },
  { _id: false }
);

const roomSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    hostId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    /** Tên phòng dùng khi join LiveKit (ổn định, không đổi) */
    livekitRoomName: { type: String, required: true, unique: true },
    /** meeting = nhiều người; interview = chỉ chủ phòng + 1 người được mời */
    kind: {
      type: String,
      enum: ['meeting', 'interview'],
      default: 'meeting',
    },
    /** Phòng interview: user được phép vào (ngoài host). Gán khi gửi lời mời lần đầu */
    inviteOnlyUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    interview: { type: interviewSchema, default: () => ({}) },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Room', roomSchema);

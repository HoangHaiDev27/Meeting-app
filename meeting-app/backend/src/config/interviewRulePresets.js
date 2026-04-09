/**
 * Rule giám sát chọn khi tạo phòng — biên dịch thành prompt gửi OpenAI Vision.
 */

const PRESETS = {
  face_visible: {
    label: 'Luôn có mặt trong khung hình',
    prompt:
      'Cảnh báo nếu không thấy khuôn mặt rõ ràng hoặc người ra khỏi khung camera.',
  },
  no_extra_person: {
    label: 'Không có người thứ hai trong khung',
    prompt:
      'Cảnh báo nếu có từ hai người trở lên trong khung hình (gian lận có thể).',
  },
  no_phone: {
    label: 'Không dùng điện thoại / che mặt bằng tay',
    prompt:
      'Cảnh báo nếu đang cầm điện thoại trước mặt, hoặc che mặt lâu bằng tay.',
  },
  no_reading_paper: {
    label: 'Không đọc tài liệu giấy lớn / sách',
    prompt:
      'Cảnh báo nếu có vẻ đang đọc trang giấy tài liệu lớn hoặc sách mở trước mặt (gợi ý gian lận).',
  },
  eyes_forward: {
    label: 'Nhìn về phía camera / màn hình phỏng vấn',
    prompt:
      'Cảnh báo nhẹ nếu liên tục quay mặt đi hoặc nhìn sang hẳn một phía khác (không nhìn về hướng trò chuyện).',
  },
  desk_clear: {
    label: 'Bàn làm việc gọn (không nhiều giấy tờ lạ)',
    prompt:
      'Cảnh báo nếu bàn có quá nhiều giấy tờ có thể dùng để tra cứu trong lúc phỏng vấn.',
  },
};

const VALID_IDS = new Set(Object.keys(PRESETS));

/** Câu “sẵn sàng” — bước đầu trước các câu hỏi thật */
const READINESS_QUESTION_VI =
  'Bạn đã sẵn sàng cho phần phỏng vấn chưa?';

function compileMonitorRuleIds(ids) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return '';
  }
  const lines = [];
  for (const id of ids) {
    if (VALID_IDS.has(id) && PRESETS[id]) {
      lines.push(`- ${PRESETS[id].prompt}`);
    }
  }
  return lines.join('\n');
}

function sanitizeRuleIds(ids) {
  if (!Array.isArray(ids)) return [];
  return [...new Set(ids.filter((id) => VALID_IDS.has(id)))];
}

module.exports = {
  PRESETS,
  VALID_IDS,
  compileMonitorRuleIds,
  sanitizeRuleIds,
  READINESS_QUESTION_VI,
  presetList: () =>
    Object.entries(PRESETS).map(([id, v]) => ({ id, label: v.label })),
};

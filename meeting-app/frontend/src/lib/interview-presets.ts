/** Khớp id với backend `interviewRulePresets.js` */
export const READINESS_QUESTION_VI =
  "Bạn đã sẵn sàng cho phần phỏng vấn chưa?";

export const MONITOR_RULE_OPTIONS: {
  id: string;
  label: string;
  description: string;
}[] = [
  {
    id: "face_visible",
    label: "Luôn có mặt trong khung hình",
    description: "Cảnh báo khi không thấy mặt hoặc ra khỏi khung.",
  },
  {
    id: "no_extra_person",
    label: "Không có người thứ hai trong khung",
    description: "Cảnh báo khi có từ hai người trở lên.",
  },
  {
    id: "no_phone",
    label: "Không dùng điện thoại / che mặt lâu",
    description: "Cảnh báo khi cầm điện thoại hoặc che mặt.",
  },
  {
    id: "no_reading_paper",
    label: "Không đọc tài liệu giấy lớn",
    description: "Cảnh báo khi đọc sách/giấy lớn trước mặt.",
  },
  {
    id: "eyes_forward",
    label: "Nhìn về phía camera",
    description: "Nhắc nhẹ khi quay mặt đi liên tục.",
  },
  {
    id: "desk_clear",
    label: "Bàn gọn (ít giấy tờ lạ)",
    description: "Cảnh báo khi bàn có quá nhiều giấy có thể tra cứu.",
  },
];

export function labelForRuleId(id: string): string {
  return MONITOR_RULE_OPTIONS.find((r) => r.id === id)?.label ?? id;
}

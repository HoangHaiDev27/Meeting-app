/**
 * Gọi OpenAI Chat Completions (fetch) — không cần package openai.
 * Biến môi trường: OPENAI_API_KEY, OPENAI_MODEL (tùy chọn, mặc định gpt-4o-mini).
 */

function requireKey() {
  const key = process.env.OPENAI_API_KEY;
  if (!key?.trim()) {
    const err = new Error('OPENAI_API_KEY chưa cấu hình trên server');
    err.statusCode = 503;
    throw err;
  }
  return key.trim();
}

function model() {
  return process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';
}

/**
 * @param {Array<{role: string, content: string | Array}>} messages
 * @param {{ json?: boolean }} opts
 */
async function chat(messages, opts = {}) {
  const key = requireKey();
  const body = {
    model: model(),
    messages,
    temperature: 0.4,
    max_tokens: 2048,
  };
  if (opts.json) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data?.error?.message ||
      data?.error ||
      `OpenAI HTTP ${res.status}`;
    const err = new Error(msg);
    err.statusCode = res.status >= 500 ? 502 : 400;
    throw err;
  }

  const text = data?.choices?.[0]?.message?.content;
  if (typeof text !== 'string') {
    const err = new Error('Phản hồi OpenAI không hợp lệ');
    err.statusCode = 502;
    throw err;
  }
  return text;
}

/**
 * Người phỏng vấn AI: diễn đạt lại câu hỏi của chủ phòng thành lời hỏi lịch sự.
 */
async function buildInterviewerLine(questionText, contextExtra = '') {
  const system = `Bạn là người phỏng vấn chuyên nghiệp trong buổi phỏng vấn 1:1 (video).
Chủ phòng đã đưa câu hỏi gốc. Bạn chỉ viết MỘT đoạn ngắn (2-4 câu tiếng Việt) để ĐẶT câu hỏi đó một cách rõ ràng, trang trọng — không thêm yêu cầu ngoài nội dung câu hỏi gốc.
Không chào hỏi dài dòng. Không đánh giá ứng viên.`;

  const user = `Câu hỏi gốc từ chủ phòng:\n"""${questionText}"""\n${contextExtra ? `Gợi ý thêm:\n${contextExtra}\n` : ''}`;

  const text = await chat([
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]);
  return text.trim();
}

/**
 * Phân tích khung hình camera ứng viên theo rule — trả JSON.
 */
async function analyzeInterviewFrame(imageBase64, rulesText) {
  const rules =
    rulesText?.trim() ||
    `Quan sát hình ảnh camera trong bối cảnh phỏng vấn trực tuyến.
Cảnh báo nếu: không có mặt người trong khung hình; nhiều người thay vì một; màn hình điện thoại/che mặt rõ ràng; có vẻ đang đọc tài liệu giấy lớn trước mặt (gian lận có thể).
Không cảnh báo về trang phục trừ khi không phù hợp nghiêm trọng.`;

  const system = `Bạn là trợ lý giám sát phỏng vấn. Trả lời CHỈ bằng JSON hợp lệ với cấu trúc:
{"ok":boolean,"warnings":[{"text":"string","severity":"low"|"medium"|"high"}],"summary":"một dòng tiếng Việt"}
ok=true nếu không có vi phạm đáng kể. warnings có thể rỗng.`;

  const userContent = [
    { type: 'text', text: `Quy tắc giám sát:\n${rules}` },
    {
      type: 'image_url',
      image_url: {
        url: `data:image/jpeg;base64,${imageBase64}`,
        detail: 'low',
      },
    },
  ];

  const text = await chat(
    [
      { role: 'system', content: system },
      { role: 'user', content: userContent },
    ],
    { json: true }
  );

  try {
    return JSON.parse(text);
  } catch {
    return {
      ok: false,
      warnings: [{ text: 'Không phân tích được kết quả AI', severity: 'low' }],
      summary: text.slice(0, 200),
    };
  }
}

/**
 * Tổng hợp câu trả lời của ứng viên cho chủ phòng (tiếng Việt).
 */
async function summarizeInterviewAnswersForHost({
  roomName = 'Buổi phỏng vấn',
  readinessQuestion,
  questions = [],
  readinessReply = '',
  replies = [],
}) {
  const system = `Bạn tổng hợp câu trả lời của ứng viên cho CHỦ PHÒNG phỏng vấn.
Viết tiếng Việt, rõ ràng, có thể dùng gạch đầu dòng hoặc đánh số.
Nêu điểm chính theo từng phần, không bóp méo nội dung.
Không cho điểm, không khuyên tuyển hay loại — chỉ tóm tắt nội dung đã trả lời (hoặc ghi rõ nếu ứng viên không nhập nội dung).`;

  let user = `Tên buổi: ${roomName}\n\n`;
  user += `--- Câu khởi động ---\n${readinessQuestion}\n`;
  user += `Trả lời ứng viên: ${readinessReply?.trim() || '(ứng viên không ghi nội dung)'}\n\n`;

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const a =
      replies[i] != null && String(replies[i]).trim()
        ? String(replies[i]).trim()
        : '(chưa có hoặc không ghi)';
    user += `--- Câu ${i + 1} ---\n${q}\nTrả lời: ${a}\n\n`;
  }

  const text = await chat([
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]);
  return text.trim();
}

module.exports = {
  buildInterviewerLine,
  analyzeInterviewFrame,
  summarizeInterviewAnswersForHost,
  requireKey,
  model,
};

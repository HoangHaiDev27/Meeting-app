"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { getToken } from "@/lib/auth-storage";
import {
  READINESS_QUESTION_VI,
  labelForRuleId,
} from "@/lib/interview-presets";

export type InterviewTranscriptEntry = {
  stepId?: string;
  text?: string;
  source?: "whisper" | "manual" | string;
  at?: string;
};

export type InterviewState = {
  questions: string[];
  currentIndex: number;
  awaitingAnswer: boolean;
  aiInterviewerEnabled: boolean;
  /** false = chủ không bắt buộc vào LiveKit; chỉ điều phối + tóm tắt */
  hostJoinsCall?: boolean;
  monitorEnabled: boolean;
  monitorRules: string;
  monitorRuleIds: string[];
  lastAiInterviewerLine: string;
  sessionPhase: "idle" | "readiness" | "running" | "finished";
  readinessReply?: string;
  replies?: string[];
  aiSummaryForHost?: string;
  aiSummaryUpdatedAt?: string | null;
  aiSummaryError?: string;
  workflow?: unknown;
  workflowGeneratedAt?: string | null;
  transcripts?: InterviewTranscriptEntry[];
  voiceReportForHost?: string;
  voiceReportUpdatedAt?: string | null;
  voiceReportError?: string;
};

type Props = {
  roomId: string;
  interview: InterviewState;
  isHost: boolean;
  isInterviewee: boolean;
  openAiConfigured?: boolean;
  onInterviewChange: (next: InterviewState) => void;
};

export function InterviewPanel({
  roomId,
  interview,
  isHost,
  isInterviewee,
  openAiConfigured = true,
  onInterviewChange,
}: Props) {
  const [loading, setLoading] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [voiceBusy, setVoiceBusy] = useState<string | null>(null);
  const [voiceErr, setVoiceErr] = useState<string | null>(null);
  const [lastTranscript, setLastTranscript] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    setReplyDraft("");
    setLastTranscript(null);
  }, [interview.sessionPhase, interview.currentIndex]);

  useEffect(() => {
    return () => {
      recordStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const refresh = useCallback(
    async (body?: InterviewState) => {
      if (body) onInterviewChange(body);
      else {
        const data = await apiFetch<{ room: { interview: InterviewState } }>(
          `/rooms/${roomId}`
        );
        onInterviewChange(data.room.interview);
      }
    },
    [roomId, onInterviewChange]
  );

  async function saveToggles(patch: Partial<InterviewState>) {
    setLoading("toggle");
    setErr(null);
    try {
      const data = await apiFetch<{ interview: InterviewState }>(
        `/interview/session/${roomId}`,
        {
          method: "PUT",
          body: JSON.stringify(patch),
        }
      );
      await refresh(data.interview);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi");
    } finally {
      setLoading(null);
    }
  }

  async function startInterview() {
    setLoading("start");
    setErr(null);
    try {
      const data = await apiFetch<{ interview: InterviewState }>(
        `/interview/session/${roomId}/start`,
        { method: "POST" }
      );
      await refresh(data.interview);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi");
    } finally {
      setLoading(null);
    }
  }

  async function answerDone() {
    setLoading("answer");
    setErr(null);
    try {
      const data = await apiFetch<{ interview: InterviewState }>(
        `/interview/session/${roomId}/answer-done`,
        {
          method: "POST",
          body: JSON.stringify({ replyText: replyDraft }),
        }
      );
      await refresh(data.interview);
      setReplyDraft("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi");
    } finally {
      setLoading(null);
    }
  }

  async function hostSkipNext() {
    setLoading("next");
    setErr(null);
    try {
      const data = await apiFetch<{ interview: InterviewState }>(
        `/interview/session/${roomId}/next`,
        { method: "POST" }
      );
      await refresh(data.interview);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi");
    } finally {
      setLoading(null);
    }
  }

  async function aiLine() {
    setLoading("ai");
    setErr(null);
    try {
      await apiFetch<{ interview: InterviewState }>(
        `/interview/session/${roomId}/ai-line`,
        { method: "POST" }
      );
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi OpenAI");
    } finally {
      setLoading(null);
    }
  }

  async function generateWorkflow() {
    setLoading("workflow");
    setErr(null);
    try {
      const data = await apiFetch<{
        interview: InterviewState;
        workflow: unknown;
      }>(`/interview/session/${roomId}/workflow`, { method: "POST" });
      await refresh(data.interview);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi workflow");
    } finally {
      setLoading(null);
    }
  }

  async function playTts() {
    setVoiceBusy("tts");
    setVoiceErr(null);
    try {
      const token = getToken();
      const res = await fetch(
        `${API_URL}/interview/session/${roomId}/voice/tts`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(
          (j as { error?: string }).error || `TTS HTTP ${res.status}`
        );
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      await new Promise<void>((resolve, reject) => {
        audio.onended = () => {
          URL.revokeObjectURL(url);
          resolve();
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error("Không phát được audio"));
        };
        void audio.play().catch(reject);
      });
    } catch (e) {
      setVoiceErr(e instanceof Error ? e.message : "Lỗi TTS");
    } finally {
      setVoiceBusy(null);
    }
  }

  async function postVoiceBlob(blob: Blob) {
    setVoiceBusy("upload");
    setVoiceErr(null);
    setLastTranscript(null);
    try {
      const token = getToken();
      const fd = new FormData();
      fd.append("audio", blob, "answer.webm");
      const res = await fetch(
        `${API_URL}/interview/session/${roomId}/voice/answer`,
        {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: fd,
        }
      );
      const text = await res.text();
      let data: {
        error?: string;
        transcript?: string;
        interview?: InterviewState;
      } = {};
      if (text) {
        try {
          data = JSON.parse(text) as typeof data;
        } catch {
          throw new Error("Phản hồi không hợp lệ");
        }
      }
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      if (data.transcript) setLastTranscript(data.transcript);
      if (data.interview) await refresh(data.interview);
      else await refresh();
    } catch (e) {
      setVoiceErr(e instanceof Error ? e.message : "Lỗi gửi giọng nói");
    } finally {
      setVoiceBusy(null);
    }
  }

  async function startRecording() {
    setVoiceErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;
      recordChunksRef.current = [];
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      mediaRecorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data.size) recordChunksRef.current.push(ev.data);
      };
      rec.start(200);
      setRecording(true);
    } catch (e) {
      setVoiceErr(
        e instanceof Error ? e.message : "Không mở được microphone"
      );
    }
  }

  function stopRecordingAndSend() {
    setRecording(false);
    const rec = mediaRecorderRef.current;
    const stream = recordStreamRef.current;
    mediaRecorderRef.current = null;
    recordStreamRef.current = null;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
    if (!rec || rec.state === "inactive") {
      setVoiceErr("Chưa ghi âm");
      return;
    }
    const mime = rec.mimeType || "audio/webm";
    rec.onstop = () => {
      const blob = new Blob(recordChunksRef.current, { type: mime });
      recordChunksRef.current = [];
      if (blob.size < 256) {
        setVoiceErr("Bản ghi quá ngắn");
        return;
      }
      void postVoiceBlob(blob);
    };
    rec.stop();
  }

  const q = interview.questions;
  const phase = interview.sessionPhase ?? "idle";
  const idx = interview.currentIndex;

  let currentLabel = "";
  let currentText: string | null = null;
  if (phase === "readiness") {
    currentLabel = "Câu khởi động";
    currentText = READINESS_QUESTION_VI;
  } else if (phase === "running" && idx >= 0 && idx < q.length) {
    currentLabel = `Câu hỏi ${idx + 1}/${q.length}`;
    currentText = q[idx];
  } else if (phase === "finished") {
    currentLabel = "Kết thúc";
    currentText = "Đã hoàn thành các câu hỏi phỏng vấn.";
  }

  const showAnswerBtn =
    isInterviewee &&
    interview.awaitingAnswer &&
    (phase === "readiness" || phase === "running");

  return (
    <section className="rounded-2xl border border-violet-200/90 bg-gradient-to-b from-violet-50/90 to-white/90 p-5 shadow-sm backdrop-blur-sm dark:border-violet-800/50 dark:from-violet-950/30 dark:to-slate-900/80">
      <h2 className="mb-1 text-sm font-semibold text-violet-900 dark:text-violet-200">
        Phỏng vấn 1:1
      </h2>
      <p className="mb-3 text-xs leading-relaxed text-violet-900/85 dark:text-violet-300/90">
        Câu hỏi và rule đã chọn lúc <strong>tạo phòng</strong>. Sau khi bắt đầu: câu
        “sẵn sàng” trước, rồi từng câu — ứng viên bấm <strong>Đã trả lời xong</strong>{" "}
        để chuyển tiếp.
        {interview.aiInterviewerEnabled && (
          <span className="mt-1 block text-violet-800/90 dark:text-violet-200/95">
            Lời phỏng vấn (AI) được <strong>tạo tự động</strong> khi bắt đầu và sau
            mỗi lần ứng viên xác nhận xong.
          </span>
        )}
      </p>

      {q.length > 0 && (
        <div className="mb-4 rounded-xl border border-slate-200/80 bg-white/80 p-3 text-xs shadow-sm dark:border-slate-700/60 dark:bg-slate-950/50">
          <p className="mb-2 font-medium text-violet-900 dark:text-violet-200">
            Câu hỏi đã cấu hình ({q.length})
          </p>
          <ol className="list-decimal space-y-1 pl-4 text-slate-700 dark:text-slate-300">
            {q.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        </div>
      )}

      {isHost && interview.workflow != null && (
        <div className="mb-4 rounded-xl border border-sky-200/90 bg-sky-50/50 p-3 text-xs shadow-sm dark:border-sky-800/50 dark:bg-sky-950/30">
          <p className="mb-1 font-medium text-sky-900 dark:text-sky-200">
            Workflow phỏng vấn (JSON)
          </p>
          {interview.workflowGeneratedAt && (
            <p className="mb-2 text-[10px] text-sky-700/80 dark:text-sky-400/80">
              Sinh lúc:{" "}
              {new Date(interview.workflowGeneratedAt).toLocaleString("vi-VN")}
            </p>
          )}
          <pre className="max-h-48 overflow-auto rounded-lg bg-white/90 p-2 text-[11px] text-slate-800 dark:bg-slate-900/80 dark:text-slate-200">
            {JSON.stringify(interview.workflow, null, 2)}
          </pre>
        </div>
      )}

      {(interview.monitorRuleIds?.length ?? 0) > 0 && (
        <div className="mb-4 rounded-xl border border-slate-200/80 bg-white/80 p-3 text-xs shadow-sm dark:border-slate-700/60 dark:bg-slate-950/50">
          <p className="mb-2 font-medium text-violet-900 dark:text-violet-200">
            Rule giám sát đã chọn
          </p>
          <ul className="list-inside list-disc space-y-0.5 text-slate-700 dark:text-slate-300">
            {interview.monitorRuleIds!.map((rid) => (
              <li key={rid}>{labelForRuleId(rid)}</li>
            ))}
          </ul>
        </div>
      )}

      {isHost &&
        (interview.aiSummaryForHost ||
          interview.aiSummaryError ||
          interview.sessionPhase !== "idle") && (
          <div className="mb-4 rounded-xl border-2 border-emerald-400/50 bg-emerald-50/90 p-3 text-sm dark:border-emerald-700/50 dark:bg-emerald-950/40">
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-emerald-900 dark:text-emerald-200">
              Tóm tắt câu trả lời (AI — chỉ chủ phòng)
            </p>
            {interview.aiSummaryError && (
              <p className="mb-2 text-xs text-amber-800 dark:text-amber-200">
                Lỗi AI: {interview.aiSummaryError}
              </p>
            )}
            {interview.aiSummaryForHost ? (
              <div className="whitespace-pre-wrap text-emerald-950 dark:text-emerald-50">
                {interview.aiSummaryForHost}
              </div>
            ) : (
              !interview.aiSummaryError && (
                <p className="text-xs text-emerald-800/70 dark:text-emerald-200/70">
                  Chưa có tóm tắt — chờ ứng viên gửi nội dung trả lời.
                </p>
              )
            )}
            {interview.aiSummaryUpdatedAt && (
              <p className="mt-2 text-[10px] text-emerald-800/60 dark:text-emerald-300/60">
                Cập nhật:{" "}
                {new Date(interview.aiSummaryUpdatedAt).toLocaleString("vi-VN")}
              </p>
            )}
          </div>
        )}

      {isHost &&
        (interview.voiceReportForHost ||
          interview.voiceReportError ||
          interview.sessionPhase !== "idle") && (
          <div className="mb-4 rounded-xl border-2 border-sky-400/50 bg-sky-50/90 p-3 text-sm dark:border-sky-700/50 dark:bg-sky-950/40">
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-sky-900 dark:text-sky-200">
              Báo cáo phỏng vấn giọng nói (AI — chỉ chủ phòng)
            </p>
            {interview.voiceReportError && (
              <p className="mb-2 text-xs text-amber-800 dark:text-amber-200">
                Lỗi: {interview.voiceReportError}
              </p>
            )}
            {interview.voiceReportForHost ? (
              <div className="whitespace-pre-wrap text-sky-950 dark:text-sky-50">
                {interview.voiceReportForHost}
              </div>
            ) : (
              !interview.voiceReportError && (
                <p className="text-xs text-sky-800/70 dark:text-sky-200/70">
                  Chưa có báo cáo — chờ ứng viên gửi trả lời (text hoặc ghi âm).
                </p>
              )
            )}
            {interview.voiceReportUpdatedAt && (
              <p className="mt-2 text-[10px] text-sky-800/60 dark:text-sky-300/60">
                Cập nhật:{" "}
                {new Date(interview.voiceReportUpdatedAt).toLocaleString(
                  "vi-VN"
                )}
              </p>
            )}
            {(interview.transcripts?.length ?? 0) > 0 && (
              <details className="mt-2 text-xs text-sky-900/90 dark:text-sky-100/90">
                <summary className="cursor-pointer font-medium">
                  Transcript ({interview.transcripts?.length})
                </summary>
                <ul className="mt-1 list-inside list-disc space-y-0.5">
                  {interview.transcripts?.map((t, i) => (
                    <li key={i}>
                      <span className="text-sky-700/80 dark:text-sky-300/80">
                        [{t.source}]{" "}
                      </span>
                      {t.text}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}

      {isHost && (
        <>
          <div className="mb-3 flex flex-col gap-3">
            <div className="flex flex-wrap gap-4">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-violet-900 dark:text-violet-200">
                <input
                  type="checkbox"
                  checked={interview.aiInterviewerEnabled}
                  onChange={(e) =>
                    saveToggles({ aiInterviewerEnabled: e.target.checked })
                  }
                  disabled={!!loading}
                />
                AI phỏng vấn (OpenAI đọc lời hỏi)
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-violet-900 dark:text-violet-200">
                <input
                  type="checkbox"
                  checked={interview.monitorEnabled}
                  onChange={(e) =>
                    saveToggles({ monitorEnabled: e.target.checked })
                  }
                  disabled={!!loading}
                />
                Giám sát camera (AI Vision)
              </label>
            </div>
            <label className="flex cursor-pointer items-start gap-2 text-sm text-violet-900 dark:text-violet-200">
              <input
                type="checkbox"
                checked={interview.hostJoinsCall !== false}
                onChange={(e) =>
                  saveToggles({ hostJoinsCall: e.target.checked })
                }
                disabled={!!loading}
                className="mt-0.5 accent-violet-600"
              />
              <span>
                Chủ phòng tham gia cuộc gọi video (LiveKit). Bỏ chọn nếu bạn{" "}
                <strong>chỉ điều phối</strong> — ứng viên + AI phỏng vấn; bạn xem
                tóm tắt tại đây.
              </span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!!loading || q.length === 0}
              onClick={generateWorkflow}
              className="rounded-full border border-sky-500/70 bg-sky-50 px-4 py-2 text-sm font-medium text-sky-900 hover:bg-sky-100 disabled:opacity-50 dark:bg-sky-950/40 dark:text-sky-100 dark:hover:bg-sky-900/50"
              title="Sinh JSON workflow từ danh sách câu hỏi (OpenAI)"
            >
              {loading === "workflow" ? "…" : "Tạo workflow (AI)"}
            </button>
            <button
              type="button"
              disabled={
                !!loading || phase !== "idle" || q.length === 0
              }
              onClick={startInterview}
              className="rounded-full bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700 disabled:opacity-50"
            >
              {loading === "start" ? "…" : "Bắt đầu phỏng vấn"}
            </button>
            {interview.aiInterviewerEnabled &&
              (phase === "readiness" || phase === "running") && (
                <button
                  type="button"
                  disabled={!!loading || !openAiConfigured}
                  onClick={aiLine}
                  className="rounded-full border border-violet-400 px-4 py-2 text-sm text-violet-900 disabled:opacity-50 dark:text-violet-100"
                  title="Thường không cần — lời AI đã sinh tự động"
                >
                  {loading === "ai" ? "…" : "Tạo lại lời AI (câu hiện tại)"}
                </button>
              )}
            {(phase === "readiness" || phase === "running") && (
              <button
                type="button"
                disabled={!!loading}
                onClick={hostSkipNext}
                title="Ép chuyển câu (khi ứng viên không bấm xác nhận)"
                className="rounded-full border border-amber-500/60 px-4 py-2 text-sm text-amber-900 disabled:opacity-50 dark:text-amber-200"
              >
                {loading === "next" ? "…" : "Ép chuyển câu (chủ phòng)"}
              </button>
            )}
          </div>
        </>
      )}

      {(isHost || isInterviewee) && phase !== "idle" && (
        <div className="mt-4 rounded-xl border border-slate-200/80 bg-white/90 p-3 shadow-sm dark:border-slate-700/60 dark:bg-slate-950/50">
          <p className="mb-1 text-xs font-medium text-slate-600 dark:text-slate-400">
            {currentLabel}
          </p>
          {currentText && (
            <p className="text-sm text-slate-900 dark:text-slate-100">{currentText}</p>
          )}
          {interview.lastAiInterviewerLine && (
            <div className="mt-2 border-t border-slate-200 pt-2 dark:border-slate-700">
              <p className="text-xs text-slate-500">Lời phỏng vấn (AI)</p>
              <p className="text-sm italic text-slate-800 dark:text-slate-200">
                {interview.lastAiInterviewerLine}
              </p>
            </div>
          )}
        </div>
      )}

      {isInterviewee &&
        interview.aiInterviewerEnabled &&
        interview.hostJoinsCall === false &&
        (phase === "readiness" || phase === "running") && (
          <div className="mt-3">
            <button
              type="button"
              disabled={!!loading || !openAiConfigured}
              onClick={aiLine}
              className="rounded-full border border-emerald-500/70 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-900 disabled:opacity-50 dark:bg-emerald-950/50 dark:text-emerald-100"
            >
              {loading === "ai"
                ? "…"
                : "Tạo / làm mới lời AI (chủ phòng không vào video)"}
            </button>
          </div>
        )}

      {showAnswerBtn && (
        <div className="mt-4 flex flex-col gap-2">
          {interview.aiInterviewerEnabled && openAiConfigured && (
            <div className="mb-2 rounded-xl border border-sky-200/80 bg-sky-50/80 p-3 dark:border-sky-800/50 dark:bg-sky-950/40">
              <p className="mb-2 text-xs font-medium text-sky-900 dark:text-sky-200">
                Chế độ giọng nói (theo lượt)
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!!voiceBusy || !interview.lastAiInterviewerLine}
                  onClick={() => void playTts()}
                  className="rounded-full bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50"
                  title={
                    interview.lastAiInterviewerLine
                      ? "Phát lời phỏng vấn (TTS)"
                      : "Chờ lời AI hiện tại"
                  }
                >
                  {voiceBusy === "tts" ? "Đang tải…" : "Nghe câu hỏi (TTS)"}
                </button>
                {!recording ? (
                  <button
                    type="button"
                    disabled={!!voiceBusy}
                    onClick={() => void startRecording()}
                    className="rounded-full border border-sky-600 px-3 py-1.5 text-xs font-medium text-sky-900 hover:bg-sky-100 disabled:opacity-50 dark:text-sky-100 dark:hover:bg-sky-900/50"
                  >
                    Ghi âm trả lời
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopRecordingAndSend}
                    className="rounded-full bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-500"
                  >
                    Dừng &amp; gửi (Whisper)
                  </button>
                )}
              </div>
              {voiceBusy === "upload" && (
                <p className="mt-2 text-xs text-sky-800 dark:text-sky-300">
                  Đang nhận dạng giọng nói…
                </p>
              )}
              {lastTranscript && (
                <p className="mt-2 text-xs text-slate-700 dark:text-slate-300">
                  Vừa nhận: {lastTranscript}
                </p>
              )}
              {voiceErr && (
                <p className="mt-2 text-xs text-amber-800 dark:text-amber-200">
                  {voiceErr}
                </p>
              )}
            </div>
          )}
          <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Nội dung trả lời của bạn (gửi kèm khi bấm xong — AI tổng hợp cho chủ
            phòng)
          </label>
          <textarea
            value={replyDraft}
            onChange={(e) => setReplyDraft(e.target.value)}
            rows={4}
            placeholder="Gõ câu trả lời ngắn gọn… (không bắt buộc nhưng nên điền để chủ phòng theo dõi)"
            className="ui-textarea"
          />
          <button
            type="button"
            disabled={!!loading}
            onClick={answerDone}
            className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-emerald-500 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            {loading === "answer"
              ? "…"
              : "Tôi đã trả lời xong — chuyển câu tiếp"}
          </button>
        </div>
      )}

      {err && (
        <p className="mt-3 text-sm text-red-600 dark:text-red-400">{err}</p>
      )}
    </section>
  );
}

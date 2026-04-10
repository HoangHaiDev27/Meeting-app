"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { apiFetch } from "@/lib/api";
import { clearToken, getToken } from "@/lib/auth-storage";
import { MONITOR_RULE_OPTIONS } from "@/lib/interview-presets";

type RoomBrief = {
  id: string;
  name: string;
  livekitRoomName: string;
  kind?: "meeting" | "interview";
};

export default function DashboardPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [joinId, setJoinId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastCreated, setLastCreated] = useState<RoomBrief | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [roomKind, setRoomKind] = useState<"meeting" | "interview">("meeting");

  const [questionCount, setQuestionCount] = useState(3);
  const [questionInputs, setQuestionInputs] = useState<string[]>(() =>
    Array.from({ length: 3 }, () => "")
  );
  const [selectedRuleIds, setSelectedRuleIds] = useState<Set<string>>(
    () => new Set(["face_visible", "no_extra_person"])
  );
  const [createAiPv, setCreateAiPv] = useState(true);
  const [createMonitor, setCreateMonitor] = useState(true);
  /** true = chủ chỉ điều phối ngoài, không tham gia video */
  const [delegateOnly, setDelegateOnly] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    setSessionReady(true);
  }, [router]);

  useEffect(() => {
    setQuestionInputs((prev) => {
      const n = Math.min(15, Math.max(1, questionCount));
      const next = [...prev];
      while (next.length < n) next.push("");
      return next.slice(0, n);
    });
  }, [questionCount]);

  const ruleToggle = (id: string) => {
    setSelectedRuleIds((prev) => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return s;
    });
  };

  const interviewPayload = useMemo(() => {
    const n = Math.min(15, Math.max(1, questionCount));
    const interviewQuestions = questionInputs
      .slice(0, n)
      .map((t) => t.trim())
      .filter(Boolean);
    return {
      interviewQuestions,
      monitorRuleIds: Array.from(selectedRuleIds),
      aiInterviewerEnabled: createAiPv,
      monitorEnabled: createMonitor,
    };
  }, [
    questionCount,
    questionInputs,
    selectedRuleIds,
    createAiPv,
    createMonitor,
  ]);

  function logout() {
    clearToken();
    router.replace("/login");
  }

  async function createRoom(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const body: Record<string, unknown> = { name, kind: roomKind };
      if (roomKind === "interview") {
        if (interviewPayload.interviewQuestions.length === 0) {
          setError("Nhập ít nhất một câu hỏi (ô không được để trống hết).");
          setLoading(false);
          return;
        }
        body.interviewQuestions = interviewPayload.interviewQuestions;
        body.monitorRuleIds = interviewPayload.monitorRuleIds;
        body.aiInterviewerEnabled = interviewPayload.aiInterviewerEnabled;
        body.monitorEnabled = interviewPayload.monitorEnabled;
        body.hostJoinsCall = !delegateOnly;
      }

      const data = await apiFetch<{ room: RoomBrief }>("/rooms/create", {
        method: "POST",
        body: JSON.stringify(body),
      });
      setLastCreated(data.room);
      router.push(`/room/${data.room.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tạo phòng thất bại");
    } finally {
      setLoading(false);
    }
  }

  async function joinRoom(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!joinId.trim()) return;
    setLoading(true);
    try {
      await apiFetch("/rooms/join", {
        method: "POST",
        body: JSON.stringify({ roomId: joinId.trim() }),
      });
      router.push(`/room/${joinId.trim()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Vào phòng thất bại");
    } finally {
      setLoading(false);
    }
  }

  if (!sessionReady) {
    return (
      <>
        <AppHeader />
        <p className="app-page-shell py-12 text-sm text-slate-500 dark:text-slate-400">
          Đang kiểm tra phiên…
        </p>
      </>
    );
  }

  return (
    <>
      <AppHeader />
      <main className="app-page-shell flex flex-col gap-8 py-12 sm:py-14 lg:py-16">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Dashboard
            </h1>
            <p className="mt-2 max-w-2xl text-base text-slate-600 dark:text-slate-400">
              Tạo phòng mới hoặc tham gia bằng ID
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="shrink-0 self-start text-sm font-medium text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
          >
            Đăng xuất
          </button>
        </div>

        <div className="grid gap-8 lg:grid-cols-2 lg:items-start lg:gap-10">
        <section className="ui-card">
          <h2 className="mb-4 text-base font-semibold text-slate-800 dark:text-slate-100">
            Tạo phòng
          </h2>
          <form onSubmit={createRoom} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Loại phòng
              </span>
              <div className="flex flex-wrap gap-6 text-sm text-slate-800 dark:text-slate-200">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="kind"
                    checked={roomKind === "meeting"}
                    onChange={() => setRoomKind("meeting")}
                    className="accent-sky-600"
                  />
                  Cuộc họp thường
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="kind"
                    checked={roomKind === "interview"}
                    onChange={() => setRoomKind("interview")}
                    className="accent-sky-600"
                  />
                  Phỏng vấn 1:1
                </label>
              </div>
            </div>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Tên phòng
              </span>
              <input
                placeholder="Ví dụ: Sprint planning"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="ui-input"
              />
            </label>

            {roomKind === "interview" && (
              <div className="flex flex-col gap-4 rounded-xl border border-violet-200/90 bg-gradient-to-b from-violet-50/90 to-white/80 p-4 dark:border-violet-800/50 dark:from-violet-950/40 dark:to-slate-900/60">
                <p className="text-xs font-semibold text-violet-900 dark:text-violet-200">
                  Cấu hình phỏng vấn (một lần khi tạo phòng)
                </p>

                <div>
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    Rule giám sát camera (chọn nhiều)
                  </span>
                  <ul className="mt-2 flex max-h-48 flex-col gap-2 overflow-y-auto text-sm">
                    {MONITOR_RULE_OPTIONS.map((r) => (
                      <li key={r.id}>
                        <label className="flex cursor-pointer gap-2 rounded-lg border border-transparent px-2 py-1.5 transition hover:bg-white/70 dark:hover:bg-slate-800/60">
                          <input
                            type="checkbox"
                            checked={selectedRuleIds.has(r.id)}
                            onChange={() => ruleToggle(r.id)}
                            className="mt-0.5 accent-violet-600"
                          />
                          <span>
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {r.label}
                            </span>
                            <span className="block text-xs text-slate-500 dark:text-slate-400">
                              {r.description}
                            </span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Số câu hỏi
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={questionCount}
                    onChange={(e) =>
                      setQuestionCount(
                        Math.min(
                          15,
                          Math.max(1, Number(e.target.value) || 1)
                        )
                      )
                    }
                    className="w-20 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm dark:border-slate-600 dark:bg-slate-950"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  {questionInputs
                    .slice(0, Math.min(15, Math.max(1, questionCount)))
                    .map((val, i) => (
                      <label key={i} className="block text-xs">
                        <span className="text-slate-600 dark:text-slate-400">
                          Câu {i + 1}
                        </span>
                        <input
                          value={val}
                          onChange={(e) => {
                            const next = [...questionInputs];
                            next[i] = e.target.value;
                            setQuestionInputs(next);
                          }}
                          placeholder={`Nội dung câu ${i + 1}…`}
                          className="ui-input mt-1"
                        />
                      </label>
                    ))}
                </div>

                <div className="flex flex-wrap gap-6 text-sm text-slate-800 dark:text-slate-200">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={createAiPv}
                      onChange={(e) => setCreateAiPv(e.target.checked)}
                      className="accent-violet-600"
                    />
                    Bật AI phỏng vấn (OpenAI)
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={createMonitor}
                      onChange={(e) => setCreateMonitor(e.target.checked)}
                      className="accent-violet-600"
                    />
                    Bật giám sát camera (Vision)
                  </label>
                </div>

                <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={delegateOnly}
                    onChange={(e) => setDelegateOnly(e.target.checked)}
                    className="mt-0.5 accent-violet-600"
                  />
                  <span>
                    Chỉ điều phối — <strong>không tham gia</strong> cuộc gọi video
                    (ứng viên + AI phỏng vấn; bạn xem tóm tắt trên trang phòng)
                  </span>
                </label>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="ui-btn-primary w-full sm:w-auto"
            >
              Tạo và vào phòng
            </button>
          </form>
        </section>

        <section className="ui-card">
          <h2 className="mb-4 text-base font-semibold text-slate-800 dark:text-slate-100">
            Vào phòng có sẵn
          </h2>
          <form onSubmit={joinRoom} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                ID phòng (Mongo ObjectId)
              </span>
              <input
                placeholder="Dán ID phòng…"
                value={joinId}
                onChange={(e) => setJoinId(e.target.value)}
                className="ui-input font-mono text-xs sm:text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="ui-btn-secondary w-full sm:w-auto"
            >
              Tham gia
            </button>
          </form>
        </section>
        </div>

        {lastCreated && (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Phòng vừa tạo:{" "}
            <Link
              href={`/room/${lastCreated.id}`}
              className="font-mono font-medium text-sky-700 underline-offset-2 hover:underline dark:text-sky-400"
            >
              {lastCreated.id}
            </Link>
          </p>
        )}

        {error && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </p>
        )}
      </main>
    </>
  );
}

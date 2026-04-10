"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { io, Socket } from "socket.io-client";
import {
  InterviewPanel,
  type InterviewState,
} from "@/components/InterviewPanel";
import { InviteUsersPanel } from "@/components/InviteUsersPanel";
import { LiveKitMeeting, type VisionMonitorPayload } from "@/components/LiveKitMeeting";
import { NotificationBell } from "@/components/NotificationBell";
import { UserEmailLabel } from "@/components/UserEmailLabel";
import { apiFetch } from "@/lib/api";
import { getToken, clearToken } from "@/lib/auth-storage";
import { SOCKET_URL } from "@/lib/config";

type Participant = { _id?: string; email?: string };

const emptyInterview = (): InterviewState => ({
  questions: [],
  currentIndex: -1,
  awaitingAnswer: false,
  aiInterviewerEnabled: false,
  hostJoinsCall: true,
  monitorEnabled: false,
  monitorRules: "",
  monitorRuleIds: [],
  lastAiInterviewerLine: "",
  sessionPhase: "idle",
  readinessReply: "",
  replies: [],
  aiSummaryForHost: "",
  aiSummaryUpdatedAt: null,
  aiSummaryError: "",
  workflow: null,
  workflowGeneratedAt: null,
  transcripts: [],
  voiceReportForHost: "",
  voiceReportUpdatedAt: null,
  voiceReportError: "",
});

type RoomDetail = {
  id: string;
  name: string;
  hostId: string;
  participants: Participant[];
  livekitRoomName: string;
  isHost?: boolean;
  kind?: "meeting" | "interview";
  inviteOnlyUserId?: string | null;
  interview?: InterviewState;
};

export default function RoomPage() {
  const params = useParams();
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  const id = params.id as string;
  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [socketParticipants, setSocketParticipants] = useState<Participant[]>(
    []
  );
  const [error, setError] = useState<string | null>(null);
  const [livekit, setLivekit] = useState<{
    token: string;
    livekitUrl: string;
  } | null>(null);
  const [lkLoading, setLkLoading] = useState(false);
  const [authEpoch, setAuthEpoch] = useState(0);
  const [roomReady, setRoomReady] = useState(false);
  const [endingMeeting, setEndingMeeting] = useState(false);
  type VisionToast = {
    id: string;
    text: string;
    severity: string;
    expire: number;
  };
  const [visionToasts, setVisionToasts] = useState<VisionToast[]>([]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setVisionToasts((cur) => {
        const next = cur.filter((x) => x.expire > now);
        return next.length === cur.length ? cur : next;
      });
    }, 400);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await apiFetch<{ user: { id: string } }>("/auth/me");
        if (!cancelled) setCurrentUserId(me.user.id);
      } catch {
        if (!cancelled) setCurrentUserId(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      setError(null);
      setRoomReady(false);
      const token = getToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      if (!id) return;

      try {
        await apiFetch("/rooms/join", {
          method: "POST",
          body: JSON.stringify({ roomId: id }),
        });
        if (cancelled) return;
        const data = await apiFetch<{ room: RoomDetail }>(`/rooms/${id}`);
        if (cancelled) return;
        const r = data.room;
        setRoom({
          ...r,
          interview: r.interview ?? emptyInterview(),
        });
        setSocketParticipants(r.participants ?? []);
        setRoomReady(true);
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : "Không vào được phòng"
          );
        }
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, [id, router]);

  useEffect(() => {
    if (!roomReady || !id) return;
    const token = getToken();
    if (!token) return;

    const socket: Socket = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });

    socket.emit("join-room", { roomId: id }, (res: { error?: string }) => {
      if (res?.error) setError(res.error);
    });

    socket.on(
      "participants-updated",
      (payload: { participants: Participant[] }) => {
        setSocketParticipants(payload.participants ?? []);
      }
    );

    socket.on(
      "interview-updated",
      (payload: { roomId?: string; interview: InterviewState }) => {
        if (payload?.roomId && payload.roomId !== id) return;
        setRoom((prev) => {
          if (!prev) return null;
          const next = payload.interview ?? emptyInterview();
          if (prev.isHost) {
            const keep = prev.interview ?? emptyInterview();
            return {
              ...prev,
              interview: {
                ...next,
                aiSummaryForHost:
                  next.aiSummaryForHost || keep.aiSummaryForHost || "",
                aiSummaryUpdatedAt:
                  next.aiSummaryUpdatedAt ?? keep.aiSummaryUpdatedAt,
                aiSummaryError: next.aiSummaryError ?? keep.aiSummaryError ?? "",
                voiceReportForHost:
                  next.voiceReportForHost || keep.voiceReportForHost || "",
                voiceReportUpdatedAt:
                  next.voiceReportUpdatedAt ?? keep.voiceReportUpdatedAt,
                voiceReportError:
                  next.voiceReportError ?? keep.voiceReportError ?? "",
                transcripts: keep.transcripts ?? [],
              },
            };
          }
          return { ...prev, interview: next };
        });
      }
    );

    socket.on(
      "interview-summary-host",
      (payload: {
        roomId?: string;
        aiSummaryForHost?: string;
        aiSummaryUpdatedAt?: string | null;
        aiSummaryError?: string;
        voiceReportForHost?: string;
        voiceReportUpdatedAt?: string | null;
        voiceReportError?: string;
        transcripts?: Array<{
          stepId?: string;
          text?: string;
          source?: string;
          at?: string;
        }>;
      }) => {
        if (payload?.roomId && payload.roomId !== id) return;
        setRoom((prev) => {
          if (!prev?.isHost) return prev;
          const inv = prev.interview ?? emptyInterview();
          return {
            ...prev,
            interview: {
              ...inv,
              aiSummaryForHost: payload.aiSummaryForHost ?? inv.aiSummaryForHost ?? "",
              aiSummaryUpdatedAt:
                payload.aiSummaryUpdatedAt ?? inv.aiSummaryUpdatedAt ?? null,
              aiSummaryError: payload.aiSummaryError ?? inv.aiSummaryError ?? "",
              voiceReportForHost:
                payload.voiceReportForHost ?? inv.voiceReportForHost ?? "",
              voiceReportUpdatedAt:
                payload.voiceReportUpdatedAt ?? inv.voiceReportUpdatedAt ?? null,
              voiceReportError:
                payload.voiceReportError ?? inv.voiceReportError ?? "",
              transcripts: Array.isArray(payload.transcripts)
                ? payload.transcripts
                : inv.transcripts,
            },
          };
        });
      }
    );

    socket.on("room-ended", (payload: { roomId?: string }) => {
      if (payload?.roomId && payload.roomId !== id) return;
      setLivekit(null);
      setRoomReady(false);
      setRoom(null);
      routerRef.current.replace("/dashboard");
    });

    return () => {
      socket.emit("leave-room", { roomId: id });
      socket.close();
    };
  }, [id, roomReady]);

  const onInterviewChange = useCallback((next: InterviewState) => {
    setRoom((prev) => (prev ? { ...prev, interview: next } : null));
  }, []);

  const onVisionResult = useCallback((data: VisionMonitorPayload) => {
    const now = Date.now();
    const ttl = 14000;
    const norm = (s: string) =>
      s === "high" ? "high" : s === "medium" ? "medium" : "low";

    const next: VisionToast[] = [];
    for (const w of data.warnings ?? []) {
      next.push({
        id: `${now}-${Math.random().toString(36).slice(2)}`,
        text: w.text,
        severity: norm(w.severity || "medium"),
        expire: now + ttl,
      });
    }
    if (!data.ok && data.summary?.trim() && next.length === 0) {
      next.push({
        id: `${now}-summary`,
        text: data.summary.trim(),
        severity: "low",
        expire: now + ttl,
      });
    }
    if (next.length === 0) return;
    setVisionToasts((prev) => [...next, ...prev].slice(0, 15));
  }, []);

  async function startLiveKit() {
    setLkLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{
        token: string;
        livekitUrl: string;
      }>("/livekit/token", {
        method: "POST",
        body: JSON.stringify({ roomId: id }),
      });
      setLivekit({ token: data.token, livekitUrl: data.livekitUrl });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lấy được token LiveKit");
      setLivekit(null);
    } finally {
      setLkLoading(false);
    }
  }

  function logout() {
    clearToken();
    setAuthEpoch((n) => n + 1);
    router.replace("/login");
  }

  const leaveMeeting = useCallback(() => {
    setLivekit(null);
    router.push("/dashboard");
  }, [router]);

  const onLivekitDisconnected = useCallback(() => {
    setLivekit(null);
  }, []);

  const endMeetingHost = useCallback(async () => {
    if (!id) return;
    setEndingMeeting(true);
    setError(null);
    try {
      await apiFetch(`/rooms/${id}`, { method: "DELETE" });
      setLivekit(null);
      router.replace("/dashboard");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Không kết thúc được cuộc họp"
      );
    } finally {
      setEndingMeeting(false);
    }
  }, [id, router]);

  const isInterview = room?.kind === "interview";
  const interviewState = room?.interview ?? emptyInterview();
  const isInterviewee =
    !!currentUserId &&
    !!room?.inviteOnlyUserId &&
    room.inviteOnlyUserId === currentUserId &&
    !room?.isHost;

  const hostJoinsCall = interviewState.hostJoinsCall !== false;

  const visionEnabled =
    !!room?.isHost &&
    isInterview &&
    interviewState.monitorEnabled &&
    !!livekit;

  if (livekit) {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col bg-[#202124] md:flex-row">
        <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
          {visionToasts.length > 0 && (
            <div
              className="pointer-events-none fixed bottom-6 left-1/2 z-[200] flex w-[min(100%,28rem)] -translate-x-1/2 flex-col gap-2 px-3"
              aria-live="polite"
            >
              {visionToasts.map((t) => (
                <div
                  key={t.id}
                  className={`pointer-events-auto rounded-xl border-2 px-4 py-3 text-sm font-medium shadow-2xl backdrop-blur-sm ${
                    t.severity === "high"
                      ? "border-red-500 bg-red-950/95 text-red-50"
                      : t.severity === "medium"
                        ? "border-amber-400 bg-amber-950/95 text-amber-50"
                        : "border-zinc-500 bg-zinc-900/95 text-zinc-100"
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase tracking-wide opacity-80">
                    Cảnh báo giám sát AI ·{" "}
                    {t.severity === "high"
                      ? "Nghiêm trọng"
                      : t.severity === "medium"
                        ? "Trung bình"
                        : "Nhẹ"}
                  </p>
                  <p className="mt-1 leading-snug">{t.text}</p>
                </div>
              ))}
              <button
                type="button"
                className="pointer-events-auto mx-auto rounded-full bg-white/10 px-3 py-1 text-[11px] text-white/90 hover:bg-white/20"
                onClick={() => setVisionToasts([])}
              >
                Đóng tất cả thông báo
              </button>
            </div>
          )}
          <LiveKitMeeting
            livekitUrl={livekit.livekitUrl}
            token={livekit.token}
            roomName={room?.name ?? "Cuộc gọi"}
            isHost={!!room?.isHost}
            endingMeeting={endingMeeting}
            onEndMeeting={room?.isHost ? endMeetingHost : undefined}
            onDisconnect={onLivekitDisconnected}
            onLeaveRoom={leaveMeeting}
            visionMonitor={
              visionEnabled
                ? {
                    roomId: id,
                    enabled: true,
                    onResult: onVisionResult,
                  }
                : undefined
            }
          />
        </div>
        {isInterview && room && (
          <aside className="max-h-[42vh] shrink-0 overflow-y-auto border-t border-white/10 bg-slate-950/95 p-3 md:max-h-none md:w-[min(100%,380px)] md:border-t-0 md:border-l md:border-slate-800">
            <InterviewPanel
              roomId={id}
              interview={interviewState}
              isHost={!!room.isHost}
              isInterviewee={isInterviewee}
              onInterviewChange={onInterviewChange}
            />
          </aside>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-slate-200/90 bg-white/75 backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/75">
        <div className="app-page-shell flex flex-wrap items-center justify-between gap-3 py-3">
        <Link
          href="/dashboard"
          className="text-sm font-semibold text-sky-700 transition hover:text-sky-600 hover:underline dark:text-sky-400 dark:hover:text-sky-300"
        >
          ← Quay lại
        </Link>
        <span className="text-sm text-slate-600 dark:text-slate-400">
          {socketParticipants.length} người trong phòng
          {isInterview && (
            <span className="ml-2 inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-xs font-medium text-violet-800 dark:border-violet-800/60 dark:bg-violet-950/50 dark:text-violet-200">
              Phỏng vấn 1:1
            </span>
          )}
        </span>
        <UserEmailLabel
          authEpoch={authEpoch}
          className="!text-slate-500 dark:!text-slate-400"
        />
        <div className="flex items-center gap-3">
          <div className="text-slate-700 dark:text-slate-200">
            <NotificationBell />
          </div>
          <button
            type="button"
            onClick={logout}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
          >
            Đăng xuất
          </button>
        </div>
        </div>
      </header>

      <main className="app-page-shell flex flex-1 flex-col gap-8 py-8 sm:py-10 lg:gap-10 lg:py-12">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            {room?.name ?? "Phòng họp"}
          </h1>
          <p className="mt-2 break-all font-mono text-xs text-slate-500 sm:text-sm dark:text-slate-500">
            {id}
          </p>
        </div>

        {isInterview && room && (
          <InterviewPanel
            roomId={id}
            interview={interviewState}
            isHost={!!room.isHost}
            isInterviewee={isInterviewee}
            onInterviewChange={onInterviewChange}
          />
        )}

        <section className="ui-card">
          <h2 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
            {isInterview &&
            room?.isHost &&
            !hostJoinsCall
              ? "Ứng viên tham gia video"
              : "Sẵn sàng tham gia?"}
          </h2>
          <p className="mb-6 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {isInterview && room?.isHost && !hostJoinsCall ? (
              <>
                Bạn đã chọn <strong>chỉ điều phối ngoài</strong> — không cần vào
                cuộc gọi video. Ứng viên vào phòng và làm phỏng vấn với AI; bạn
                theo dõi tóm tắt ở khối phỏng vấn phía trên. Bạn vẫn có thể vào
                xem video nếu muốn (tùy chọn).
              </>
            ) : (
              <>
                Camera và mic sẽ bật khi vào phòng. Cần cấu hình{" "}
                <code className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  LIVEKIT_*
                </code>{" "}
                trên server.
                {isInterview && (
                  <>
                    {" "}
                    Phòng phỏng vấn: chỉ bạn và{" "}
                    <strong>một</strong> ứng viên được mời.
                  </>
                )}
              </>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={startLiveKit}
              disabled={lkLoading || endingMeeting}
              className="ui-btn-primary min-h-12 min-w-[160px] rounded-full px-8"
            >
              {lkLoading
                ? "Đang kết nối…"
                : isInterview && room?.isHost && !hostJoinsCall
                  ? "Vào xem video (tùy chọn)"
                  : "Tham gia cuộc gọi"}
            </button>
            {room?.isHost && (
              <button
                type="button"
                onClick={endMeetingHost}
                disabled={endingMeeting || lkLoading}
                className="inline-flex min-h-12 min-w-[160px] items-center justify-center rounded-full border border-red-200 bg-white px-6 text-sm font-semibold text-red-700 shadow-sm transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900/50 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40"
              >
                {endingMeeting ? "Đang kết thúc…" : "Kết thúc cuộc họp"}
              </button>
            )}
          </div>
          {room?.livekitRoomName && (
            <p className="mt-4 font-mono text-xs text-slate-500 dark:text-slate-500">
              LiveKit room: {room.livekitRoomName}
            </p>
          )}
        </section>

        <InviteUsersPanel roomId={id} roomKind={room?.kind} />

        <section className="ui-card">
          <h2 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
            Thành viên
          </h2>
          <ul className="flex flex-wrap gap-2">
            {socketParticipants.length === 0 && (
              <li className="text-sm text-slate-500 dark:text-slate-400">
                Đang tải…
              </li>
            )}
            {socketParticipants.map((p) => (
              <li
                key={p._id ?? p.email}
                className="rounded-full border border-sky-200/80 bg-sky-50 px-3 py-1 text-sm text-sky-900 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-200"
              >
                {p.email ?? p._id}
              </li>
            ))}
          </ul>
        </section>

        {error && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </p>
        )}
      </main>
    </div>
  );
}

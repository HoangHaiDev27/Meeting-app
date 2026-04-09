"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track, type Participant } from "livekit-client";
import { apiFetch } from "@/lib/api";

export type VisionMonitorPayload = {
  ok?: boolean;
  warnings?: Array<{ text: string; severity: string }>;
  summary?: string;
};

type Props = {
  livekitUrl: string;
  token: string;
  roomName?: string;
  /** Chủ phòng: kết thúc toàn bộ cuộc (xóa phòng, đẩy mọi người ra) */
  isHost?: boolean;
  endingMeeting?: boolean;
  onEndMeeting?: () => void | Promise<void>;
  onDisconnect?: () => void;
  onLeaveRoom?: () => void;
  /** Chủ phòng + phòng PV: gửi khung hình camera ứng viên lên OpenAI Vision */
  visionMonitor?: {
    roomId: string;
    enabled: boolean;
    onResult?: (data: VisionMonitorPayload) => void;
  };
};

function shortLabel(identity: string, fallback: string) {
  if (!identity) return fallback;
  return identity.length > 12 ? `…${identity.slice(-8)}` : identity;
}

/** Camera PiP local: luôn mirror; main local ưu tiên màn hình nếu đang share */
function attachParticipantVideo(
  p: Participant,
  isLocal: boolean,
  variant: "main" | "pip" = "main"
): { videoEl: HTMLVideoElement | null; isScreenShare: boolean } {
  if (isLocal) {
    if (variant === "main" && p.isScreenShareEnabled) {
      const ss = p.getTrackPublication(Track.Source.ScreenShare);
      const t = ss?.track;
      if (t) {
        const videoEl = t.attach() as HTMLVideoElement;
        videoEl.className = "meet-video meet-video--contain";
        return { videoEl, isScreenShare: true };
      }
    }
    const pub = p.getTrackPublication(Track.Source.Camera);
    const track = pub?.track;
    if (!track) return { videoEl: null, isScreenShare: false };
    const videoEl = track.attach() as HTMLVideoElement;
    videoEl.className = "meet-video meet-video--mirror";
    return { videoEl, isScreenShare: false };
  }

  let videoEl: HTMLVideoElement | null = null;
  let isScreenShare = false;
  p.videoTrackPublications.forEach((pub) => {
    if (
      pub.source === Track.Source.ScreenShare &&
      pub.isSubscribed &&
      pub.track &&
      !videoEl
    ) {
      videoEl = pub.track.attach() as HTMLVideoElement;
      videoEl.className = "meet-video meet-video--contain";
      isScreenShare = true;
    }
  });
  if (!videoEl) {
    p.videoTrackPublications.forEach((pub) => {
      if (
        pub.source === Track.Source.Camera &&
        pub.isSubscribed &&
        pub.track &&
        !videoEl
      ) {
        videoEl = pub.track.attach() as HTMLVideoElement;
        videoEl.className = "meet-video";
      }
    });
  }
  return { videoEl, isScreenShare };
}

/** Số ô video trên lưới chính (không tính PiP) */
function remoteGridClass(tileCount: number): string {
  if (tileCount <= 0) return "";
  if (tileCount === 1) return "meet-remote-grid meet-remote--1";
  const dense = tileCount > 9 ? " meet-remote--dense" : "";
  return `meet-remote-grid meet-remote--flex${dense}`;
}

function applySpeakingHighlight(
  room: Room,
  mainEl: HTMLElement | null,
  pipEl: HTMLElement | null
) {
  const active = new Set(
    room.activeSpeakers.map((p) => p.identity ?? "").filter(Boolean)
  );
  for (const root of [mainEl, pipEl]) {
    if (!root) continue;
    root.querySelectorAll(".meet-tile").forEach((node) => {
      const tile = node as HTMLElement;
      const id = tile.getAttribute("data-identity") ?? "";
      tile.classList.toggle("meet-tile--speaking", Boolean(id) && active.has(id));
    });
  }
}

export function LiveKitMeeting({
  livekitUrl,
  token,
  roomName = "Cuộc gọi",
  isHost = false,
  endingMeeting = false,
  onEndMeeting,
  onDisconnect,
  onLeaveRoom,
  visionMonitor,
}: Props) {
  const roomRef = useRef<Room | null>(null);
  const mainGridRef = useRef<HTMLDivElement>(null);
  const pipRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("Đang kết nối…");
  const [err, setErr] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [participantCount, setParticipantCount] = useState(1);
  const [screenSharing, setScreenSharing] = useState(false);
  const [sidePanel, setSidePanel] = useState<"none" | "people" | "chat">("none");
  const [roster, setRoster] = useState<
    { identity: string; label: string; isLocal: boolean }[]
  >([]);
  const [chatMessages, setChatMessages] = useState<
    { id: string; text: string; at: number }[]
  >([]);
  const [chatDraft, setChatDraft] = useState("");
  const speakRaf = useRef<number | null>(null);
  const onDisconnectRef = useRef(onDisconnect);
  onDisconnectRef.current = onDisconnect;

  const renderTiles = useCallback((room: Room) => {
    const main = mainGridRef.current;
    const pip = pipRef.current;
    if (!main || !pip) return;

    main.innerHTML = "";
    pip.innerHTML = "";

    const remotes = Array.from(room.remoteParticipants.values()).sort((a, b) =>
      (a.identity ?? "").localeCompare(b.identity ?? "", "vi")
    );

    const total = 1 + remotes.length;
    setParticipantCount(total);

    const local = room.localParticipant;

    function buildTile(
      p: Participant,
      label: string,
      isLocal: boolean,
      variant: "main" | "pip"
    ) {
      const tile = document.createElement("div");
      tile.className =
        variant === "pip" ? "meet-tile meet-tile--pip" : "meet-tile";
      tile.setAttribute("data-identity", p.identity ?? "");
      const { videoEl, isScreenShare } = attachParticipantVideo(
        p,
        isLocal,
        variant
      );
      if (isScreenShare && variant === "main") {
        tile.classList.add("meet-tile--screenshare");
      }

      if (videoEl) {
        tile.appendChild(videoEl);
      } else {
        const ph = document.createElement("div");
        ph.className = "meet-tile-placeholder";
        ph.textContent = isLocal ? "Camera đang tắt" : "Đang chờ video…";
        tile.appendChild(ph);
      }

      const chip = document.createElement("div");
      chip.className = "meet-name-chip";
      chip.textContent = label;
      tile.appendChild(chip);

      return tile;
    }

    const localSharing = local.isScreenShareEnabled;
    setScreenSharing(localSharing);

    if (remotes.length === 0) {
      if (localSharing) {
        main.className = "meet-video-grid meet-main--solo-local";
        pip.className = "meet-pip";
        main.appendChild(buildTile(local, "Bạn — màn hình", true, "main"));
        pip.appendChild(buildTile(local, "Bạn", true, "pip"));
      } else {
        main.className = "meet-video-grid meet-main--solo-local";
        pip.className = "meet-pip meet-pip--hidden";
        main.appendChild(buildTile(local, "Bạn", true, "main"));
      }
      setRoster([
        { identity: local.identity ?? "", label: "Bạn", isLocal: true },
      ]);
      applySpeakingHighlight(room, main, pip);
      return;
    }

    const mainTiles =
      remotes.length + (localSharing ? 1 : 0);
    main.className = remoteGridClass(mainTiles);
    pip.className = "meet-pip";

    if (localSharing) {
      main.appendChild(buildTile(local, "Bạn — màn hình", true, "main"));
    }
    remotes.forEach((p) => {
      main.appendChild(
        buildTile(p, shortLabel(p.identity ?? "", "Khách"), false, "main")
      );
    });

    pip.appendChild(buildTile(local, "Bạn", true, "pip"));

    setRoster([
      { identity: local.identity ?? "", label: "Bạn", isLocal: true },
      ...remotes.map((p) => ({
        identity: p.identity ?? "",
        label: shortLabel(p.identity ?? "", "Khách"),
        isLocal: false,
      })),
    ]);
    applySpeakingHighlight(room, main, pip);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;

    const refresh = () => {
      if (!cancelled) renderTiles(room);
    };

    const onActiveSpeakersChanged = () => {
      if (cancelled) return;
      /** Gộp frame: hủy frame cũ để luôn dùng trạng thái active speaker mới nhất */
      if (speakRaf.current != null) {
        cancelAnimationFrame(speakRaf.current);
      }
      speakRaf.current = requestAnimationFrame(() => {
        speakRaf.current = null;
        const r = roomRef.current;
        if (r) {
          applySpeakingHighlight(
            r,
            mainGridRef.current,
            pipRef.current
          );
        }
      });
    };

    room
      .on(RoomEvent.TrackSubscribed, refresh)
      .on(RoomEvent.TrackUnsubscribed, refresh)
      .on(RoomEvent.ParticipantConnected, refresh)
      .on(RoomEvent.ParticipantDisconnected, refresh)
      .on(RoomEvent.LocalTrackPublished, refresh)
      .on(RoomEvent.LocalTrackUnpublished, refresh)
      .on(RoomEvent.ActiveSpeakersChanged, onActiveSpeakersChanged)
      .on(RoomEvent.Disconnected, () => {
        setStatus("Đã thoát");
        onDisconnectRef.current?.();
      });

    room.localParticipant.on("trackMuted", refresh);
    room.localParticipant.on("trackUnmuted", refresh);

    (async () => {
      try {
        await room.connect(livekitUrl, token);
        if (cancelled) return;
        setStatus("");
        await room.localParticipant.setCameraEnabled(true);
        await room.localParticipant.setMicrophoneEnabled(true);
        if (cancelled) return;
        setMicOn(room.localParticipant.isMicrophoneEnabled);
        setCamOn(room.localParticipant.isCameraEnabled);
        refresh();
      } catch (e) {
        if (!cancelled) {
          setErr(e instanceof Error ? e.message : "Lỗi LiveKit");
          setStatus("Lỗi");
        }
      }
    })();

    return () => {
      cancelled = true;
      if (speakRaf.current != null) {
        cancelAnimationFrame(speakRaf.current);
        speakRaf.current = null;
      }
      room.localParticipant.off("trackMuted", refresh);
      room.localParticipant.off("trackUnmuted", refresh);
      room.removeAllListeners();
      room.disconnect();
      roomRef.current = null;
    };
    // Intentionally omit onDisconnect from deps: parent often passes inline handlers;
    // we always invoke the latest callback via onDisconnectRef.
  }, [livekitUrl, token, renderTiles]);

  const visionCbRef = useRef(visionMonitor?.onResult);
  visionCbRef.current = visionMonitor?.onResult;
  const vmRoomId = visionMonitor?.roomId;
  const vmEnabled = visionMonitor?.enabled;
  const visionCanvasRef = useRef<HTMLCanvasElement | null>(null);

  /** Ưu tiên video của người tham gia *không phải* local (ứng viên PV), tránh lấy nhầm PiP/của chủ phòng */
  function pickRemoteVideoForVision(): HTMLVideoElement | null {
    const root = mainGridRef.current;
    const localId = roomRef.current?.localParticipant.identity ?? "";
    if (!root) return null;
    const tiles = root.querySelectorAll(".meet-tile[data-identity]");
    for (const node of tiles) {
      const id = node.getAttribute("data-identity") ?? "";
      if (!id || id === localId) continue;
      const v = node.querySelector("video");
      if (v) return v;
    }
    return root.querySelector(".meet-tile video") as HTMLVideoElement | null;
  }

  useEffect(() => {
    if (!vmEnabled || !vmRoomId) return;

    const tick = async () => {
      const vid = pickRemoteVideoForVision();
      if (!vid || vid.videoWidth < 8) return;

      const maxW = 640;
      const w = Math.min(maxW, vid.videoWidth);
      const h = Math.max(1, Math.round((w / vid.videoWidth) * vid.videoHeight));
      let canvas = visionCanvasRef.current;
      if (!canvas) {
        canvas = document.createElement("canvas");
        visionCanvasRef.current = canvas;
      }
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(vid, 0, 0, w, h);
      const b64 = canvas.toDataURL("image/jpeg", 0.55).split(",")[1];
      if (!b64 || b64.length < 80) return;

      try {
        const data = await apiFetch<VisionMonitorPayload>(
          "/ai/interview/vision",
          {
            method: "POST",
            body: JSON.stringify({
              roomId: vmRoomId,
              imageBase64: b64,
            }),
          }
        );
        visionCbRef.current?.(data);
      } catch {
        /* bỏ qua lỗi mạng / key */
      }
    };

    const id = window.setInterval(tick, 13000);
    tick();
    return () => {
      window.clearInterval(id);
      visionCanvasRef.current = null;
    };
  }, [vmEnabled, vmRoomId]);

  async function toggleMic() {
    const room = roomRef.current;
    if (!room) return;
    const next = !room.localParticipant.isMicrophoneEnabled;
    await room.localParticipant.setMicrophoneEnabled(next);
    setMicOn(next);
  }

  async function toggleCam() {
    const room = roomRef.current;
    if (!room) return;
    const next = !room.localParticipant.isCameraEnabled;
    await room.localParticipant.setCameraEnabled(next);
    setCamOn(next);
    if (roomRef.current) renderTiles(roomRef.current);
  }

  function leave() {
    const room = roomRef.current;
    if (room) {
      room.disconnect();
    }
    onLeaveRoom?.();
  }

  async function handleEndMeeting() {
    if (!onEndMeeting) return;
    await onEndMeeting();
  }

  async function toggleScreenShare() {
    const room = roomRef.current;
    if (!room) return;
    setErr(null);
    try {
      const next = !room.localParticipant.isScreenShareEnabled;
      await room.localParticipant.setScreenShareEnabled(next);
      setScreenSharing(room.localParticipant.isScreenShareEnabled);
      renderTiles(room);
    } catch (e) {
      setErr(
        e instanceof Error ? e.message : "Không bật được chia sẻ màn hình"
      );
    }
  }

  function sendChat() {
    const t = chatDraft.trim();
    if (!t) return;
    setChatMessages((prev) => [
      ...prev,
      {
        id:
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}`,
        text: t,
        at: Date.now(),
      },
    ]);
    setChatDraft("");
  }

  return (
    <div className="meet-root relative flex h-full min-h-0 flex-1 flex-col bg-[#0f1114]">
      <header className="meet-topbar flex shrink-0 items-center justify-between gap-4 border-b border-white/[0.08] px-4 py-2.5 text-white backdrop-blur-sm">
        <div className="min-w-0">
          <h1 className="truncate text-base font-medium tracking-tight sm:text-lg">
            {roomName}
          </h1>
          <p className="truncate text-xs text-white/55">
            {participantCount} người ·{" "}
            {screenSharing ? "Đang chia sẻ màn hình" : "Cuộc gọi"}
          </p>
        </div>
        <div className="shrink-0 text-xs text-white/45 tabular-nums">
          {new Date().toLocaleTimeString("vi-VN", {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {vmEnabled && (
          <p className="absolute left-0 right-0 top-0 z-[15] bg-amber-950/85 px-3 py-1 text-center text-[11px] text-amber-100">
            Giám sát AI: đang lấy khung hình camera ứng viên ~13s/lần (OpenAI
            Vision)
          </p>
        )}
        {status && !err && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0f1114]/92 text-white">
            <p className="text-sm">{status}</p>
          </div>
        )}
        {err && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0f1114] p-4 text-center">
            <p className="text-sm text-red-300">{err}</p>
          </div>
        )}

        <div className="relative flex min-h-0 flex-1">
          {sidePanel !== "none" && (
            <button
              type="button"
              className="absolute inset-0 z-[25] bg-black/55 backdrop-blur-[2px] lg:hidden"
              aria-label="Đóng bảng phụ"
              onClick={() => setSidePanel("none")}
            />
          )}
          <div className="meet-stage relative min-h-0 min-w-0 flex-1 pb-[5.5rem]">
            <div className="meet-grid-scroll h-full min-h-0 overflow-y-auto overflow-x-hidden">
              <div
                ref={mainGridRef}
                className="meet-video-grid meet-main--solo-local min-h-full w-full min-h-[min(100%,320px)]"
              />
            </div>
            <div
              ref={pipRef}
              className="meet-pip meet-pip--hidden"
              aria-label="Camera của bạn"
            />
          </div>

          {sidePanel !== "none" && (
            <aside
              className="absolute inset-y-0 right-0 z-[30] flex w-full max-w-[380px] flex-col border-l border-white/[0.08] bg-[#16181d]/98 shadow-2xl backdrop-blur-md lg:relative lg:max-w-[min(100%,360px)]"
              aria-label={sidePanel === "people" ? "Thành viên" : "Trò chuyện"}
            >
              <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
                <h2 className="text-sm font-semibold text-white">
                  {sidePanel === "people" ? "Thành viên" : "Trò chuyện"}
                </h2>
                <button
                  type="button"
                  onClick={() => setSidePanel("none")}
                  className="rounded-lg p-1.5 text-white/70 transition hover:bg-white/10 hover:text-white"
                  aria-label="Đóng"
                >
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
                  </svg>
                </button>
              </div>
              {sidePanel === "people" && (
                <ul className="flex-1 overflow-y-auto p-3 text-sm">
                  {roster.map((r) => (
                    <li
                      key={r.identity + (r.isLocal ? "-local" : "")}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-white/90 hover:bg-white/[0.06]"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-600/80 text-xs font-semibold text-white">
                        {(r.label || "?").slice(0, 1).toUpperCase()}
                      </span>
                      <span className="min-w-0 truncate">
                        {r.label}
                        {r.isLocal && (
                          <span className="ml-2 text-xs text-white/45">(bạn)</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {sidePanel === "chat" && (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex-1 space-y-2 overflow-y-auto p-3 text-sm">
                    {chatMessages.length === 0 && (
                      <p className="text-center text-white/45">
                        Tin nhắn chỉ hiển thị trên máy bạn (demo). Tích hợp server
                        sau.
                      </p>
                    )}
                    {chatMessages.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-lg bg-white/[0.06] px-3 py-2 text-white/90"
                      >
                        {m.text}
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-white/[0.08] p-3">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={chatDraft}
                        onChange={(e) => setChatDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            sendChat();
                          }
                        }}
                        placeholder="Nhập tin…"
                        className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-sky-500/50 focus:outline-none focus:ring-1 focus:ring-sky-500/40"
                      />
                      <button
                        type="button"
                        onClick={sendChat}
                        className="shrink-0 rounded-xl bg-sky-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-sky-500"
                      >
                        Gửi
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </aside>
          )}
        </div>
      </div>

      <footer className="pointer-events-none absolute bottom-0 left-0 right-0 z-40 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
        <div className="pointer-events-auto flex max-w-4xl flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/[0.1] bg-[#1a1c1f]/95 px-3 py-2.5 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-md sm:gap-3">
          <ControlButton
            active={micOn}
            onClick={toggleMic}
            label={micOn ? "Tắt mic" : "Bật mic"}
            iconOn={
              <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.91-3c-.49 0-.9.36-.98.85C16.52 14.2 14.47 16 12 16c-2.47 0-4.52-1.8-4.93-4.15-.08-.49-.49-.85-.98-.85-.61 0-1.09.54-1 1.14.49 3.41 3.4 6.01 6.91 6.01s6.43-2.6 6.91-6.01c.1-.6-.39-1.14-1-1.14z" />
            }
            iconOff={
              <path d="M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3L3 4.27l8 8V17h2v-1.73l3.01 3.01 1.27-1.27L4.27 3zM12 6v1.73L17.81 13H12V6z" />
            }
          />
          <ControlButton
            active={camOn}
            onClick={toggleCam}
            label={camOn ? "Tắt camera" : "Bật camera"}
            iconOn={
              <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z" />
            }
            iconOff={
              <path d="M21 6.5l-4 4V7c0-.55-.45-1-1-1H9.82L21 18.18V6.5zM3.27 2L2 3.27 4.73 6H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z" />
            }
          />
          <button
            type="button"
            onClick={() => void toggleScreenShare()}
            title={screenSharing ? "Dừng chia sẻ" : "Chia sẻ màn hình"}
            aria-label={screenSharing ? "Dừng chia sẻ màn hình" : "Chia sẻ màn hình"}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition sm:h-14 sm:w-14 ${
              screenSharing
                ? "bg-sky-600 text-white shadow-lg shadow-sky-950/50 hover:bg-sky-500"
                : "bg-[#3c4043] text-white hover:bg-[#5f6368]"
            }`}
          >
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M20 18c1.1 0 1.99-.9 1.99-2L22 6c0-1.1-.9-2-2-2H4c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2H0v2h24v-2h-4zM4 6h16v10H4V6z" />
            </svg>
          </button>
          <DockIconButton
            active={sidePanel === "people"}
            onClick={() =>
              setSidePanel((p) => (p === "people" ? "none" : "people"))
            }
            label="Thành viên"
            title="Thành viên"
          >
            <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
          </DockIconButton>
          <DockIconButton
            active={sidePanel === "chat"}
            onClick={() =>
              setSidePanel((p) => (p === "chat" ? "none" : "chat"))
            }
            label="Trò chuyện"
            title="Trò chuyện"
          >
            <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z" />
          </DockIconButton>
          {isHost && onEndMeeting && (
            <button
              type="button"
              onClick={() => void handleEndMeeting()}
              disabled={endingMeeting}
              title="Kết thúc cuộc họp cho mọi người"
              className="inline-flex h-11 min-h-[44px] items-center justify-center rounded-full border border-red-400/35 bg-red-950/40 px-4 text-xs font-medium text-red-100 transition hover:bg-red-950/70 disabled:opacity-50 sm:text-sm"
            >
              {endingMeeting ? "Đang kết thúc…" : "Kết thúc"}
            </button>
          )}
          <button
            type="button"
            onClick={leave}
            disabled={endingMeeting}
            className="meet-btn-leave flex h-12 w-14 min-h-[48px] items-center justify-center rounded-full bg-[#ea4335] text-white shadow-lg transition hover:bg-[#d93025] disabled:opacity-50"
            aria-label="Rời cuộc gọi"
            title="Rời cuộc gọi"
          >
            <svg className="h-7 w-7" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.29.43-.29.71v2.01c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-3.49c1.76-.77 3.72-1.2 5.81-1.2s4.05.43 5.81 1.2V21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-2.01c0-.28-.11-.53-.29-.71-.79-.73-1.68-1.36-2.66-1.85-.33-.16-.56-.5-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z" />
            </svg>
          </button>
        </div>
      </footer>

      <style jsx>{`
        .meet-grid-scroll {
          -webkit-overflow-scrolling: touch;
        }
        .meet-stage {
          isolation: isolate;
        }
        /* Vùng chính: một mình — camera mình full */
        :global(.meet-main--solo-local) {
          display: grid;
          place-content: center;
          padding: 12px;
          box-sizing: border-box;
          min-height: 100%;
        }
        :global(.meet-main--solo-local .meet-tile) {
          width: min(100%, 960px);
          max-height: min(85vh, 720px);
          aspect-ratio: 16 / 10;
          margin: 0 auto;
        }
        /* Người khác: lưới responsive kiểu Meet */
        :global(.meet-remote-grid) {
          display: grid;
          gap: 8px;
          padding: 12px;
          box-sizing: border-box;
          min-height: 100%;
          align-content: center;
          width: 100%;
          max-width: 1600px;
          margin: 0 auto;
        }
        :global(.meet-remote--1) {
          grid-template-columns: minmax(0, min(100%, 1200px));
          justify-content: center;
        }
        :global(.meet-remote--1 .meet-tile) {
          min-height: min(70vh, 640px);
          aspect-ratio: 16 / 10;
        }
        :global(.meet-remote--flex) {
          grid-template-columns: repeat(
            auto-fit,
            minmax(min(100%, 260px), 1fr)
          );
        }
        :global(.meet-remote--dense) {
          grid-template-columns: repeat(
            auto-fit,
            minmax(min(100%, 140px), 1fr)
          );
        }
        :global(.meet-remote--flex .meet-tile),
        :global(.meet-remote--dense .meet-tile) {
          min-height: 0;
          aspect-ratio: 16 / 10;
        }
        :global(.meet-tile--screenshare) {
          aspect-ratio: 16 / 9;
          min-height: min(75vh, 720px);
        }
        :global(.meet-tile) {
          position: relative;
          border-radius: 12px;
          overflow: hidden;
          background: #3c4043;
          transition:
            box-shadow 0.25s ease,
            outline-color 0.25s ease;
        }
        @media (prefers-reduced-motion: reduce) {
          :global(.meet-tile) {
            transition: none;
          }
        }
        :global(.meet-tile--speaking) {
          outline: 2px solid rgba(56, 189, 248, 0.85);
          outline-offset: 0;
          box-shadow:
            0 0 0 1px rgba(15, 23, 42, 0.9),
            0 0 24px rgba(56, 189, 248, 0.35);
        }
        /* PIP: camera mình thu nhỏ góc phải dưới */
        :global(.meet-pip) {
          position: absolute;
          right: 12px;
          bottom: 12px;
          z-index: 20;
          width: min(200px, 28vw);
          max-width: 240px;
          border-radius: 12px;
          overflow: hidden;
          box-shadow:
            0 4px 24px rgba(0, 0, 0, 0.45),
            0 0 0 1px rgba(255, 255, 255, 0.12);
          pointer-events: none;
        }
        :global(.meet-pip--hidden) {
          display: none;
        }
        :global(.meet-tile--pip) {
          aspect-ratio: 16 / 9;
          min-height: 0;
          width: 100%;
          background: #3c4043;
        }
        :global(.meet-tile--pip .meet-name-chip) {
          font-size: 11px;
          padding: 3px 8px;
          left: 8px;
          bottom: 8px;
        }
        :global(.meet-video) {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        :global(.meet-video--contain) {
          object-fit: contain;
          background: #202124;
        }
        :global(.meet-video--mirror) {
          transform: scaleX(-1);
        }
        :global(.meet-tile-placeholder) {
          display: flex;
          align-items: center;
          justify-content: center;
          height: 100%;
          min-height: 120px;
          color: rgba(255, 255, 255, 0.55);
          font-size: 14px;
        }
        :global(.meet-tile--pip .meet-tile-placeholder) {
          min-height: 84px;
          font-size: 12px;
        }
        :global(.meet-name-chip) {
          position: absolute;
          left: 12px;
          bottom: 12px;
          padding: 4px 10px;
          border-radius: 4px;
          background: rgba(0, 0, 0, 0.55);
          color: #fff;
          font-size: 13px;
          font-weight: 500;
          max-width: calc(100% - 24px);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
      `}</style>
    </div>
  );
}

function ControlButton({
  active,
  onClick,
  label,
  iconOn,
  iconOff,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  iconOn: React.ReactNode;
  iconOff: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`flex h-12 w-12 items-center justify-center rounded-full transition sm:h-14 sm:w-14 ${
        active
          ? "bg-[#3c4043] text-white hover:bg-[#5f6368]"
          : "bg-[#ea4335] text-white hover:bg-[#d93025]"
      }`}
    >
      <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        {active ? iconOn : iconOff}
      </svg>
    </button>
  );
}

function DockIconButton({
  active,
  onClick,
  label,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={label}
      aria-pressed={active}
      className={`flex h-12 w-12 items-center justify-center rounded-full transition sm:h-14 sm:w-14 ${
        active
          ? "bg-sky-600/90 text-white shadow-inner hover:bg-sky-500"
          : "bg-[#3c4043] text-white hover:bg-[#5f6368]"
      }`}
    >
      <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        {children}
      </svg>
    </button>
  );
}

"use client";

import { useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NotificationContext } from "@/context/NotificationContext";
import { getToken } from "@/lib/auth-storage";

export function NotificationBell() {
  const router = useRouter();
  const ctx = useContext(NotificationContext);
  const notifications = ctx?.notifications ?? [];
  const unread = ctx?.unread ?? 0;
  const markRead = ctx?.markRead;
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  /** Tránh hydration mismatch: không đọc localStorage cho đến sau mount (trùng SSR) */
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const signedIn = mounted && !!getToken();

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!panelRef.current?.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  if (!signedIn || !ctx) return null;

  async function onClickItem(n: { id: string; roomId?: string; read?: boolean }) {
    if (!n.read && markRead) await markRead(n.id);
    setOpen(false);
    if (n.roomId) router.push(`/room/${n.roomId}`);
  }

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-full p-2 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
        aria-label="Thông báo"
      >
        <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ea4335] px-1 text-[10px] font-medium text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-[200] mt-2 w-[min(100vw-2rem,360px)] rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
          <div className="border-b border-zinc-100 px-3 py-2 text-sm font-medium text-zinc-800 dark:border-zinc-800 dark:text-zinc-100">
            Thông báo
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {notifications.length === 0 && (
              <li className="px-3 py-6 text-center text-sm text-zinc-500">Chưa có thông báo</li>
            )}
            {notifications.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => onClickItem(n)}
                  className={`flex w-full flex-col gap-0.5 px-3 py-2.5 text-left text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800 ${
                    !n.read ? "bg-blue-50/80 dark:bg-blue-950/30" : ""
                  }`}
                >
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">
                    Lời mời vào phòng
                  </span>
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">
                    {n.fromEmail} mời bạn vào «{n.roomName ?? "Phòng"}»
                  </span>
                  <span className="text-[10px] text-zinc-400">
                    {n.createdAt
                      ? new Date(n.createdAt).toLocaleString("vi-VN")
                      : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="border-t border-zinc-100 px-2 py-2 dark:border-zinc-800">
            <Link
              href="/dashboard"
              className="block rounded-lg px-2 py-1.5 text-center text-xs text-[#1a73e8] hover:underline"
              onClick={() => setOpen(false)}
            >
              Về dashboard
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

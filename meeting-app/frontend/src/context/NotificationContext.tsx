"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { io, type Socket } from "socket.io-client";
import { apiFetch } from "@/lib/api";
import { getToken } from "@/lib/auth-storage";
import { SOCKET_URL } from "@/lib/config";

export type NotificationItem = {
  id: string;
  type: string;
  roomId?: string;
  roomName?: string;
  fromEmail?: string;
  read?: boolean;
  createdAt?: string;
};

type Ctx = {
  notifications: NotificationItem[];
  unread: number;
  refresh: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
};

export const NotificationContext = createContext<Ctx | null>(null);

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setNotifications([]);
      setUnread(0);
      return;
    }
    try {
      const data = await apiFetch<{ notifications: NotificationItem[]; unread: number }>(
        "/notifications"
      );
      setNotifications(data.notifications);
      setUnread(data.unread);
    } catch {
      /* chưa đăng nhập hoặc lỗi mạng */
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [pathname, refresh]);

  useEffect(() => {
    const token = getToken();
    if (!token) return;

    const socket: Socket = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });

    socket.on("notification", (payload: NotificationItem) => {
      setNotifications((prev) => {
        if (prev.some((p) => p.id === payload.id)) return prev;
        return [
          {
            ...payload,
            read: false,
          },
          ...prev,
        ];
      });
      setUnread((u) => u + 1);
    });

    return () => {
      socket.close();
    };
  }, [pathname]);

  const markRead = useCallback(async (id: string) => {
    await apiFetch(`/notifications/${id}/read`, { method: "PATCH" });
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    setUnread((u) => Math.max(0, u - 1));
  }, []);

  const value = useMemo(
    () => ({ notifications, unread, refresh, markRead }),
    [notifications, unread, refresh, markRead]
  );

  return (
    <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error("useNotifications cần NotificationProvider");
  }
  return ctx;
}

"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { getEmail, getToken, setUserEmail } from "@/lib/auth-storage";

type Props = {
  /** Tăng khi đăng xuất để ép đọc lại */
  authEpoch?: number;
  className?: string;
};

/**
 * Hiển thị email user đang đăng nhập (cache localStorage hoặc GET /auth/me).
 */
export function UserEmailLabel({ authEpoch = 0, className = "" }: Props) {
  const pathname = usePathname();
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setEmail(null);
      return;
    }

    const cached = getEmail();
    if (cached) {
      setEmail(cached);
      return;
    }

    let cancelled = false;
    apiFetch<{ user: { email: string } }>("/auth/me")
      .then((d) => {
        if (cancelled) return;
        setUserEmail(d.user.email);
        setEmail(d.user.email);
      })
      .catch(() => {
        if (!cancelled) setEmail(null);
      });

    return () => {
      cancelled = true;
    };
  }, [pathname, authEpoch]);

  if (!email) return null;

  return (
    <span
      className={`max-w-[200px] truncate text-xs text-zinc-500 dark:text-zinc-400 sm:max-w-[260px] sm:text-sm ${className}`}
      title={email}
    >
      {email}
    </span>
  );
}

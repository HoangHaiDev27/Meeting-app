"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NotificationBell } from "@/components/NotificationBell";
import { UserEmailLabel } from "@/components/UserEmailLabel";
import { clearToken, getToken } from "@/lib/auth-storage";

export function AppHeader() {
  const router = useRouter();
  const [authEpoch, setAuthEpoch] = useState(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const authed = mounted && !!getToken();

  function logout() {
    clearToken();
    setAuthEpoch((n) => n + 1);
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/75 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/80">
      <div className="app-page-shell flex items-center justify-between gap-3 py-3">
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-slate-900 dark:text-slate-100"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-sm font-bold text-white shadow-md ring-1 ring-white/20">
            M
          </span>
          <span className="text-[15px] font-semibold tracking-tight">
            Meeting
            <span className="font-normal text-slate-500 dark:text-slate-400">
              {" "}
              Studio
            </span>
          </span>
        </Link>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-4">
          {authed && (
            <UserEmailLabel
              authEpoch={authEpoch}
              className="hidden truncate text-sm text-slate-600 sm:block dark:text-slate-400"
            />
          )}
          <nav className="flex shrink-0 items-center gap-1 text-sm sm:gap-2">
            {authed ? (
              <>
                <Link
                  className="rounded-lg px-3 py-1.5 font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                  href="/dashboard"
                >
                  Dashboard
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="rounded-lg px-3 py-1.5 font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  Đăng xuất
                </button>
              </>
            ) : (
              <>
                <Link
                  className="rounded-lg px-3 py-1.5 font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                  href="/login"
                >
                  Đăng nhập
                </Link>
                <Link
                  className="rounded-xl bg-sky-600 px-4 py-2 font-semibold text-white shadow-sm transition hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400"
                  href="/register"
                >
                  Đăng ký
                </Link>
              </>
            )}
          </nav>
          <div className="flex shrink-0 items-center border-l border-slate-200 pl-2 dark:border-slate-700">
            <NotificationBell />
          </div>
        </div>
      </div>
    </header>
  );
}

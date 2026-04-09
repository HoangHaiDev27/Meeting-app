"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

type UserRow = { id: string; email: string };

type Props = {
  roomId: string;
  roomKind?: "meeting" | "interview";
};

export function InviteUsersPanel({ roomId, roomKind }: Props) {
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [inviting, setInviting] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setMsg(null);
    try {
      const path = q.trim() ? `/users?q=${encodeURIComponent(q.trim())}` : "/users";
      const data = await apiFetch<{ users: UserRow[] }>(path);
      setUsers(data.users);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Không tải danh sách");
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  async function invite(targetUserId: string) {
    setInviting(targetUserId);
    setMsg(null);
    try {
      await apiFetch("/invites/room", {
        method: "POST",
        body: JSON.stringify({ roomId, targetUserId }),
      });
      setMsg("Đã gửi lời mời — người nhận sẽ thấy thông báo (chuông).");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Gửi lời mời thất bại");
    } finally {
      setInviting(null);
    }
  }

  return (
    <section className="ui-card">
      <h2 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
        Mời người trong hệ thống
      </h2>
      <p className="mb-4 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        Tìm theo email, bấm Thêm để gửi lời mời vào phòng này (thông báo realtime).
        {roomKind === "interview" && (
          <span className="mt-2 block font-medium text-violet-800 dark:text-violet-300">
            Phỏng vấn 1:1: chỉ một ứng viên — lời mời đầu tiên được ghi nhận.
          </span>
        )}
      </p>
      <input
        type="search"
        placeholder="Lọc email…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="ui-input mb-4"
      />
      <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200/90 bg-slate-50/50 dark:border-slate-700/60 dark:bg-slate-950/40">
        {loading && (
          <p className="p-3 text-sm text-slate-500 dark:text-slate-400">
            Đang tải…
          </p>
        )}
        {!loading && users.length === 0 && (
          <p className="p-3 text-sm text-slate-500 dark:text-slate-400">
            Không có user khớp (hoặc chỉ có một mình bạn).
          </p>
        )}
        <ul className="divide-y divide-slate-200/80 dark:divide-slate-700/80">
          {users.map((u) => (
            <li
              key={u.id}
              className="flex items-center justify-between gap-2 px-3 py-2.5 text-sm"
            >
              <span className="truncate text-slate-800 dark:text-slate-200">
                {u.email}
              </span>
              <button
                type="button"
                disabled={inviting === u.id}
                onClick={() => invite(u.id)}
                className="shrink-0 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-500 disabled:opacity-50 dark:bg-sky-500 dark:hover:bg-sky-400"
              >
                {inviting === u.id ? "…" : "Thêm"}
              </button>
            </li>
          ))}
        </ul>
      </div>
      {msg && (
        <p className="mt-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          {msg}
        </p>
      )}
    </section>
  );
}

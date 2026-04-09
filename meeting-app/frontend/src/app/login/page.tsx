"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { apiFetch } from "@/lib/api";
import { setToken } from "@/lib/auth-storage";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: { email: string } }>(
        "/auth/login",
        {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ email, password }),
        }
      );
      setToken(data.token, data.user.email);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập thất bại");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <AppHeader />
      <main className="page-ambient flex min-h-[calc(100dvh-3.5rem)] flex-col">
        <div aria-hidden className="page-ambient-glow" />
        <div
          aria-hidden
          className="page-ambient-glow page-ambient-glow--2"
        />

        <div className="app-page-shell relative z-10 flex flex-1 flex-col justify-center py-12 lg:py-16">
          <div className="auth-stack space-y-8">
            <div className="text-center sm:text-left">
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
                Đăng nhập
              </h1>
              <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
                Chào mừng quay lại Meeting Studio
              </p>
            </div>

            <div className="ui-card-form shadow-md">
              <form onSubmit={onSubmit} className="ui-form">
                <div className="ui-field">
                  <label htmlFor="login-email" className="ui-label">
                    Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="ui-input text-base sm:text-sm"
                    autoComplete="email"
                  />
                </div>
                <div className="ui-field">
                  <label htmlFor="login-password" className="ui-label">
                    Mật khẩu
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="ui-input text-base sm:text-sm"
                    autoComplete="current-password"
                  />
                </div>
                {error && <p className="ui-alert-error">{error}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="ui-btn-primary w-full py-3.5 text-base sm:text-sm"
                >
                  {loading ? "Đang xử lý…" : "Đăng nhập"}
                </button>
              </form>
            </div>

            <p className="text-center text-base text-slate-600 dark:text-slate-400 sm:text-left">
              Chưa có tài khoản?{" "}
              <Link
                href="/register"
                className="font-semibold text-sky-700 transition hover:text-sky-600 hover:underline dark:text-sky-400"
              >
                Đăng ký
              </Link>
            </p>
          </div>
        </div>
      </main>
    </>
  );
}

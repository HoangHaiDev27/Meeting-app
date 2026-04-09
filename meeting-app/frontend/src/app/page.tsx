import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { FloatingUiMock } from "@/components/home/FloatingUiMock";
import { HomeHeroVisual } from "@/components/home/HomeHeroVisual";

export default function Home() {
  return (
    <>
      <AppHeader />
      <main className="relative">
        <section className="relative min-h-[min(88vh,52rem)] overflow-hidden px-4 pb-20 pt-10 sm:pb-24 sm:pt-14">
          <HomeHeroVisual />

          <div className="relative z-10 mx-auto grid max-w-6xl gap-12 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-10">
            <div className="home-stagger space-y-6 text-center lg:text-left">
              <p className="inline-flex items-center justify-center gap-2 rounded-full border border-sky-200/80 bg-sky-50/80 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-sky-800 shadow-sm backdrop-blur-sm dark:border-sky-500/30 dark:bg-sky-950/40 dark:text-sky-300 lg:justify-start">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-sky-500" />
                </span>
                Họp video · Phỏng vấn · Realtime
              </p>
              <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl lg:text-[3.25rem] dark:text-white">
                Gặp gỡ rõ ràng,
                <span className="mt-1 block bg-gradient-to-r from-sky-600 via-cyan-500 to-violet-600 bg-clip-text text-transparent dark:from-sky-400 dark:via-cyan-300 dark:to-violet-400">
                  không gian huyền ảo — chuyên nghiệp
                </span>
              </h1>
              <p className="mx-auto max-w-xl text-lg leading-relaxed text-slate-600 dark:text-slate-400 lg:mx-0">
                Tạo phòng, mời đồng nghiệp, gọi video qua LiveKit — phỏng vấn 1:1 có
                hỗ trợ AI khi bạn cần. Giao diện mượt, ánh sáng mềm, tập trung vào
                người thật phía sau màn hình.
              </p>

              <div className="flex flex-col items-center gap-3 pt-2 sm:flex-row sm:flex-wrap sm:justify-start lg:pt-4">
                <Link
                  href="/register"
                  className="ui-btn-primary w-full min-w-[200px] sm:w-auto"
                >
                  Tạo tài khoản miễn phí
                </Link>
                <Link
                  href="/login"
                  className="ui-btn-secondary w-full min-w-[200px] sm:w-auto"
                >
                  Đăng nhập
                </Link>
                <Link
                  href="/dashboard"
                  className="text-center text-sm font-semibold text-sky-700 underline-offset-4 transition hover:text-sky-600 hover:underline dark:text-sky-400 dark:hover:text-sky-300"
                >
                  Vào Dashboard →
                </Link>
              </div>
            </div>

            <div className="relative lg:pl-4">
              <FloatingUiMock />
            </div>
          </div>
        </section>

        <section className="relative z-10 mx-auto max-w-6xl px-4 pb-24">
          <ul className="home-stagger grid gap-4 sm:grid-cols-3">
            {[
              {
                t: "Ổn định",
                d: "Next.js, Express, MongoDB — nền tảng quen thuộc cho đội dev.",
              },
              {
                t: "Video chất lượng",
                d: "LiveKit khi bạn đã cấu hình khóa trên server.",
              },
              {
                t: "Thông báo tức thì",
                d: "Socket.io: mời phòng, cập nhật phỏng vấn không đợi tải lại trang.",
              },
            ].map((item) => (
              <li
                key={item.t}
                className="group ui-card border-slate-200/80 p-5 text-left transition duration-300 hover:-translate-y-0.5 hover:border-sky-200/80 hover:shadow-lg hover:shadow-sky-500/10 dark:border-slate-700/50 dark:hover:border-sky-500/30"
              >
                <p className="font-semibold text-slate-900 dark:text-white">
                  {item.t}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.d}
                </p>
                <span className="mt-4 inline-block h-1 w-8 rounded-full bg-gradient-to-r from-sky-400 to-violet-500 opacity-60 transition group-hover:w-12 group-hover:opacity-100" />
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}

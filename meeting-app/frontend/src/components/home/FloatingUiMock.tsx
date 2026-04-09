/**
 * Mock UI “cuộc gọi” nổi — thuần div/CSS, không ảnh tĩnh.
 */
export function FloatingUiMock() {
  return (
    <div
      aria-hidden
      className="relative mx-auto mt-4 w-full max-w-lg sm:mt-0 sm:max-w-none"
    >
      <div className="home-float-card home-float-card--b absolute -right-4 top-8 z-20 hidden w-44 rounded-2xl border border-white/40 bg-white/80 p-3 shadow-xl backdrop-blur-md dark:border-white/10 dark:bg-slate-900/75 sm:block">
        <div className="mb-2 flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500 shadow-[0_0_12px_rgb(16_185_129/0.8)]" />
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
            Đang live
          </span>
        </div>
        <div className="space-y-2">
          <div className="h-2 w-[75%] rounded-full bg-slate-200/90 dark:bg-slate-600" />
          <div className="h-2 w-1/2 rounded-full bg-slate-200/70 dark:bg-slate-700" />
        </div>
      </div>

      <div className="home-float-main relative z-10 overflow-hidden rounded-3xl border border-white/50 bg-gradient-to-b from-white/90 to-slate-50/90 p-1 shadow-2xl shadow-sky-500/10 ring-1 ring-slate-200/60 backdrop-blur-xl dark:border-white/10 dark:from-slate-900/90 dark:to-slate-950/90 dark:ring-slate-700/50 dark:shadow-indigo-500/5">
        <div className="relative aspect-[16/10] overflow-hidden rounded-[1.35rem] bg-gradient-to-br from-slate-200 via-slate-100 to-sky-100 dark:from-slate-800 dark:via-slate-900 dark:to-indigo-950">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,rgb(14_165_233/0.25),transparent_55%),radial-gradient(ellipse_at_70%_80%,rgb(139_92_246/0.2),transparent_50%)]" />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="flex gap-3 sm:gap-4">
              <div className="home-tile h-24 w-20 rounded-2xl bg-white/25 shadow-lg ring-1 ring-white/40 backdrop-blur-md dark:bg-slate-800/40 dark:ring-white/10 sm:h-28 sm:w-24" />
              <div className="home-tile home-tile-delay h-24 w-20 rounded-2xl bg-white/35 shadow-lg ring-1 ring-white/50 backdrop-blur-md dark:bg-slate-700/45 dark:ring-white/15 sm:h-28 sm:w-24" />
              <div className="home-tile home-tile-delay-2 hidden h-28 w-24 rounded-2xl bg-white/20 shadow-lg ring-1 ring-white/35 backdrop-blur-md dark:bg-slate-800/35 sm:block" />
            </div>
          </div>
          <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-2 sm:bottom-4 sm:gap-3">
            {["Mic", "Cam", "Chia sẻ", "Thoát"].map((label) => (
              <span
                key={label}
                className="rounded-full border border-white/40 bg-white/30 px-2.5 py-1 text-[10px] font-medium text-slate-700 shadow-sm backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/50 dark:text-slate-200 sm:px-3 sm:text-xs"
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="home-float-card absolute -left-2 bottom-6 z-20 w-40 rounded-2xl border border-violet-200/60 bg-violet-50/90 p-3 shadow-lg backdrop-blur-md dark:border-violet-500/20 dark:bg-violet-950/60 sm:-left-6 sm:w-44">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">
          AI phỏng vấn
        </p>
        <p className="mt-1 text-xs leading-snug text-violet-900/90 dark:text-violet-100/90">
          Gợi ý câu hỏi tiếp theo…
        </p>
      </div>
    </div>
  );
}

/**
 * Trang trí hero: blob gradient + lưới + vòng quay chậm — chỉ CSS, hỗ trợ reduced motion.
 */
export function HomeHeroVisual() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Lớp mesh gradient chậm */}
      <div className="home-mesh absolute -inset-[40%] opacity-70 dark:opacity-50" />

      {/* Orbs nổi */}
      <div className="home-orb home-orb-1 absolute -left-24 top-10 h-[min(55vw,28rem)] w-[min(55vw,28rem)] rounded-full bg-gradient-to-br from-cyan-400/35 via-sky-500/25 to-transparent blur-3xl dark:from-cyan-500/25 dark:via-sky-400/20" />
      <div className="home-orb home-orb-2 absolute -right-20 top-1/3 h-[min(50vw,24rem)] w-[min(50vw,24rem)] rounded-full bg-gradient-to-bl from-violet-500/35 via-fuchsia-400/20 to-transparent blur-3xl dark:from-violet-400/30 dark:via-fuchsia-500/15" />
      <div className="home-orb home-orb-3 absolute bottom-0 left-1/2 h-[min(45vw,20rem)] w-[min(45vw,20rem)] rounded-full bg-gradient-to-t from-indigo-500/30 via-sky-400/15 to-transparent blur-3xl dark:from-indigo-400/25" />

      {/* Lưới + noise */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(148,163,184,0.07)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.07)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_80%_60%_at_50%_30%,black,transparent)] dark:bg-[linear-gradient(rgba(148,163,184,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.06)_1px,transparent_1px)]" />
      <div className="home-noise absolute inset-0 opacity-[0.35] mix-blend-overlay dark:opacity-[0.22]" />

      {/* Vòng gradient xoay chậm (huyền ảo) */}
      <div className="absolute left-1/2 top-[12%] h-[min(90vw,36rem)] w-[min(90vw,36rem)] -translate-x-1/2">
        <div className="home-ring absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,rgb(14_165_233/0.25)_120deg,transparent_200deg,rgb(139_92_246/0.2)_280deg,transparent_360deg)] blur-sm dark:bg-[conic-gradient(from_0deg,transparent_0deg,rgb(56_189_248/0.2)_120deg,transparent_200deg,rgb(167_139_250/0.18)_280deg,transparent_360deg)]" />
        <div className="absolute inset-[12%] rounded-full border border-white/20 bg-white/5 shadow-[inset_0_0_60px_rgba(255,255,255,0.06)] backdrop-blur-[2px] dark:border-white/10 dark:bg-slate-950/20" />
      </div>
    </div>
  );
}

/**
 * Mint glow behind a screen's heading. The parent needs `relative isolate`.
 * On wider screens the column is narrower than the window, so the sides fade out instead of ending in a hard edge.
 */
export function ScreenGlow() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 -top-16 -z-10 h-80 bg-[radial-gradient(60%_55%_at_80%_10%,rgba(45,212,191,0.35),transparent_70%),radial-gradient(45%_40%_at_15%_30%,rgba(167,243,208,0.35),transparent_70%)] sm:[mask-image:linear-gradient(to_right,transparent,black_30%,black_70%,transparent),linear-gradient(to_bottom,black_60%,transparent)] sm:[mask-composite:intersect] dark:opacity-40"
    />
  );
}

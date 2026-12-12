import React from "react";

// Barcode bar widths derived from a fixed sample IMEI so the drawing is deterministic.
const SAMPLE_IMEI = "354689123456789";
const WIDTHS = SAMPLE_IMEI.split("").flatMap((d) => [1 + (Number(d) % 3), 1 + ((Number(d) + 1) % 2)]);
const BARS = WIDTHS.reduce<Array<{ x: number; w: number }>>((acc, w) => {
  const prev = acc[acc.length - 1];
  return [...acc, { x: prev ? prev.x + prev.w + 0.6 : 0, w }];
}, []);
const BAR_TOTAL = BARS[BARS.length - 1].x + BARS[BARS.length - 1].w;

/**
 * Decorative phone + shield illustration for the royal-blue hero card (kit screen 3).
 * Purely visual (aria-hidden); drawn in navy/white so it reads on the blue surface in both themes.
 */
export function HeroIllustration() {
  return (
    <div aria-hidden="true" className="relative mx-auto h-72 w-56 select-none">
      {/* Viewfinder brackets, echoing the kit scanner frame */}
      <span className="absolute left-0 top-2 h-8 w-8 rounded-tl-2xl border-l-4 border-t-4 border-white/60" />
      <span className="absolute right-0 top-2 h-8 w-8 rounded-tr-2xl border-r-4 border-t-4 border-white/60" />
      <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-2xl border-b-4 border-l-4 border-white/60" />
      <span className="absolute bottom-0 right-0 h-8 w-8 rounded-br-2xl border-b-4 border-r-4 border-white/60" />

      {/* Phone */}
      <div className="absolute left-8 top-4 h-60 w-36 rotate-[-8deg] rounded-[2rem] border-4 border-blue-950 bg-slate-900 shadow-xl">
        <div className="absolute left-3 top-3 grid h-16 w-16 grid-cols-2 gap-1 rounded-2xl bg-slate-800 p-2">
          <span className="rounded-full bg-slate-950 ring-2 ring-slate-700" />
          <span className="rounded-full bg-slate-950 ring-2 ring-slate-700" />
          <span className="rounded-full bg-slate-950 ring-2 ring-slate-700" />
        </div>
      </div>

      {/* Shield */}
      <svg viewBox="0 0 64 72" className="absolute left-16 top-20 h-28 w-24">
        <path d="M32 2 60 12v22c0 18-12 30-28 36C16 64 4 52 4 34V12Z" fill="#fff" />
        <path d="M32 9 53 16.5V34c0 13.5-8.6 23-21 28-12.4-5-21-14.5-21-28V16.5Z" fill="none" stroke="#97dcd9" strokeWidth="1.5" />
        <path d="m20 36 8 8 16-17" fill="none" stroke="#00696a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      {/* IMEI tag */}
      <div className="absolute -right-4 bottom-8 w-44 rounded-xl bg-white px-3 py-2 text-center shadow-xl">
        <div className="text-[10px] font-semibold tracking-widest text-slate-600">IMEI</div>
        <div className="font-mono text-xs font-semibold text-slate-900">{SAMPLE_IMEI}</div>
        <svg viewBox={`0 0 ${BAR_TOTAL} 12`} preserveAspectRatio="none" className="mt-1 h-6 w-full text-slate-900">
          {BARS.map((b, i) =>
            i % 2 === 0 ? <rect key={i} x={b.x} y="0" width={b.w} height="12" fill="currentColor" /> : null
          )}
        </svg>
      </div>
    </div>
  );
}

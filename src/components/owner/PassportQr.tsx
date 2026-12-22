"use client";

import { useEffect, useState } from "react";

type Props = { imei: string; title: string; hint: string };

/** Digital passport: a QR that opens this phone's public check page. */
export function PassportQr({ imei, title, hint }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const url = typeof window === "undefined" ? "" : `${window.location.origin}/check?imei=${encodeURIComponent(imei)}`;

  useEffect(() => {
    if (!url) return;
    let isCancelled = false;
    // Loaded on demand so the QR encoder stays out of the page bundle.
    import("qrcode")
      .then((QRCode) => QRCode.toDataURL(url, { margin: 1, width: 480, errorCorrectionLevel: "M" }))
      .then((data) => {
        if (!isCancelled) setSrc(data);
      })
      .catch(() => {
        if (!isCancelled) setSrc(null);
      });
    return () => {
      isCancelled = true;
    };
  }, [url]);

  return (
    <div className="flex items-center gap-4 rounded-[1.25rem] border border-teal-100 bg-gradient-to-br from-teal-50 to-emerald-50/60 p-3 dark:border-teal-500/20 dark:from-teal-500/10 dark:to-emerald-500/5">
      <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-sm">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- data: URI, nothing to optimise
          <img src={src} alt={`QR: ${imei}`} width={112} height={112} className="h-full w-full" />
        ) : (
          <div aria-hidden className="h-full w-full animate-pulse rounded bg-slate-200" />
        )}
      </div>
      <div className="min-w-0">
        <p className="font-display text-sm font-extrabold text-slate-900 dark:text-white">{title}</p>
        <p className="mt-1 text-xs leading-4 text-slate-600 dark:text-slate-400">{hint}</p>
      </div>
    </div>
  );
}

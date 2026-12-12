"use client";

import { useEffect, useRef, useState } from "react";
import { ImageUp, Loader2, ScanBarcode, Flashlight, FlashlightOff, X } from "lucide-react";
import { useApp } from "./AppProvider";
import { validateImeiLuhn } from "@/lib/luhn";

type Detector = { detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string }>> };
type DetectorCtor = new (opts: { formats: string[] }) => Detector;

const SCAN_INTERVAL_MS = 200;
/** After the first IMEI, keep reading this long so IMEI2 printed next to it on the box is caught too. */
const COLLECT_MS = 900;
const MAX_IMEIS = 2;
const FORMATS = ["code_128", "code_39", "ean_13", "qr_code", "data_matrix"];

/** Every distinct Luhn-valid IMEI in a scanned value (boxes often print "IMEI1 / IMEI2"). */
export function extractImeis(raw: string): string[] {
  const found: string[] = [];
  for (const run of raw.match(/\d{15,}/g) ?? []) {
    for (let i = 0; i + 15 <= run.length; ) {
      const candidate = run.slice(i, i + 15);
      if (validateImeiLuhn(candidate).isValid) {
        if (!found.includes(candidate)) found.push(candidate);
        i += 15;
      } else {
        i += 1;
      }
    }
  }
  return found;
}

/** First Luhn-valid 15-digit run in a scanned value. */
export function extractImei(raw: string): string | null {
  return extractImeis(raw)[0] ?? null;
}

/** Native BarcodeDetector (Chrome/Android) or the zxing-wasm ponyfill (iOS Safari, Firefox, desktop Safari). */
async function loadDetector(): Promise<Detector> {
  const native = (window as unknown as { BarcodeDetector?: DetectorCtor & { getSupportedFormats?: () => Promise<string[]> } })
    .BarcodeDetector;
  if (native) {
    const supported: string[] = (await native.getSupportedFormats?.().catch(() => [])) ?? [];
    if (supported.includes("code_128")) return new native({ formats: FORMATS });
  }
  const mod = await import("barcode-detector/ponyfill");
  // Self-hosted copy (scripts/copy-zxing-wasm.mjs): CSP blocks the package's default CDN.
  mod.setZXingModuleOverrides({
    locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? "/zxing_reader.wasm" : prefix + path),
  });
  return new mod.BarcodeDetector({ formats: FORMATS as never }) as unknown as Detector;
}

type Props = {
  onDetected: (imeis: string[]) => void;
  /** Opens the camera each time it changes to a non-zero value (/?scan=1, app tab bar). */
  openSignal?: number;
  /** Extra classes for the inline trigger link, e.g. to hide it where a bigger scan button exists. */
  triggerClassName?: string;
};

export function BarcodeScanButton({ onDetected, openSignal = 0, triggerClassName = "" }: Props) {
  const { t } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [torch, setTorch] = useState<{ available: boolean; on: boolean }>({ available: false, on: false });
  const [isReadingPhoto, setIsReadingPhoto] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const detectorRef = useRef<Promise<Detector> | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Kept in a ref so a new callback identity from the parent doesn't restart the camera.
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  useEffect(() => {
    if (openSignal) setIsOpen(true);
  }, [openSignal]);

  const getDetector = () => (detectorRef.current ??= loadDetector());

  const finish = (imeis: string[]) => {
    navigator.vibrate?.(60);
    setIsOpen(false);
    onDetectedRef.current(imeis.slice(0, MAX_IMEIS));
  };

  useEffect(() => {
    if (!isOpen) return;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let cancelled = false;
    const found: string[] = [];
    let firstFoundAt = 0;

    const tick = async (detector: Detector) => {
      const video = videoRef.current;
      if (cancelled || !video) return;
      try {
        const codes = video.readyState >= 2 ? await detector.detect(video) : [];
        for (const imei of codes.flatMap((c) => extractImeis(c.rawValue))) {
          if (!found.includes(imei)) found.push(imei);
        }
      } catch {
        // a frame that fails to decode is normal; keep scanning
      }
      if (cancelled) return;
      if (found.length && !firstFoundAt) firstFoundAt = Date.now();
      if (found.length >= MAX_IMEIS || (firstFoundAt && Date.now() - firstFoundAt >= COLLECT_MS)) {
        finish(found);
        return;
      }
      timer = window.setTimeout(() => void tick(detector), SCAN_INTERVAL_MS);
    };

    const start = async () => {
      setIsStarting(true);
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(t.hero.scanUnsupported);
        setIsStarting(false);
        return;
      }
      try {
        const [s, detector] = await Promise.all([
          navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
            audio: false,
          }),
          getDetector(),
        ]);
        if (cancelled) return s.getTracks().forEach((tr) => tr.stop());
        stream = s;
        const track = s.getVideoTracks()[0];
        trackRef.current = track ?? null;
        const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
        setTorch({ available: Boolean(caps.torch), on: false });
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          await videoRef.current.play().catch(() => undefined);
        }
        void tick(detector);
      } catch (err) {
        if (cancelled) return;
        const denied = err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "SecurityError");
        setError(denied ? t.hero.scanCameraDenied : t.hero.scanUnsupported);
      } finally {
        if (!cancelled) setIsStarting(false);
      }
    };
    void start();

    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setIsOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
      stream?.getTracks().forEach((tr) => tr.stop());
      trackRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- getDetector/finish only touch refs and setters
  }, [isOpen, t.hero.scanUnsupported, t.hero.scanCameraDenied]);

  const toggleTorch = async () => {
    const next = !torch.on;
    try {
      await trackRef.current?.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorch((s) => ({ ...s, on: next }));
    } catch {
      setTorch({ available: false, on: false });
    }
  };

  const readPhoto = async (file: File | undefined) => {
    if (!file) return;
    setIsReadingPhoto(true);
    setError(null);
    try {
      const [detector, bitmap] = await Promise.all([getDetector(), createImageBitmap(file)]);
      const codes = await detector.detect(bitmap);
      bitmap.close();
      const imeis = [...new Set(codes.flatMap((c) => extractImeis(c.rawValue)))];
      if (imeis.length) finish(imeis);
      else setError(t.hero.scanNoCode);
    } catch {
      setError(t.hero.scanNoCode);
    } finally {
      setIsReadingPhoto(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const open = () => {
    setError(null);
    setIsOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={open}
        className={`inline-flex min-h-11 items-center gap-1 font-semibold text-blue-700 underline decoration-blue-500/40 underline-offset-4 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 ${triggerClassName}`}
      >
        <ScanBarcode aria-hidden className="h-4 w-4" />
        {t.hero.scanBtn}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="scan-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/85 p-0 sm:items-center sm:p-4"
          onClick={(e) => e.target === e.currentTarget && setIsOpen(false)}
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-3xl dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3">
              <h2 id="scan-title" className="text-base font-bold text-slate-900 dark:text-white">
                {t.hero.scanTitle}
              </h2>
              <button
                type="button"
                autoFocus
                onClick={() => setIsOpen(false)}
                aria-label={t.hero.scanClose}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X aria-hidden className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t.hero.scanHint}</p>

            {error ? (
              <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </p>
            ) : (
              <div className="relative mt-4 overflow-hidden rounded-2xl bg-slate-950">
                <video ref={videoRef} muted playsInline autoPlay className="aspect-[4/3] w-full object-cover" />
                {/* Aiming frame: barcodes on boxes are wide and short. */}
                <div aria-hidden className="pointer-events-none absolute inset-x-6 top-1/2 h-24 -translate-y-1/2 rounded-xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.35)]">
                  <div className="absolute inset-x-2 top-1/2 h-0.5 animate-pulse bg-rose-500/90" />
                </div>
                {isStarting && (
                  <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm font-semibold text-white">
                    <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                    {t.hero.scanStarting}
                  </div>
                )}
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {torch.available && !error && (
                <button
                  type="button"
                  aria-pressed={torch.on}
                  onClick={() => void toggleTorch()}
                  className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold ${
                    torch.on
                      ? "border-amber-400 bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200"
                      : "border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  <Flashlight aria-hidden className="h-4 w-4" />
                  {t.hero.scanTorch}
                </button>
              )}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={isReadingPhoto}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {isReadingPhoto ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <ImageUp aria-hidden className="h-4 w-4" />}
                {t.hero.scanPhoto}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => void readPhoto(e.target.files?.[0])}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

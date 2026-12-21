"use client";

import { useEffect, useRef, useState } from "react";
import { CameraOff, Flashlight, ImageUp, Loader2, ScanBarcode, X } from "lucide-react";
import { useApp } from "./AppProvider";
import { extractImeis, extractImeisFromText } from "@/lib/imei-text";

type Detector = { detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string }>> };
type DetectorCtor = new (opts: { formats: string[] }) => Detector;

const SCAN_INTERVAL_MS = 200;
/** After the first IMEI, keep reading this long so IMEI2 printed next to it on the box is caught too. */
const COLLECT_MS = 900;
/** No barcode after this long: also read the printed digits (its ~7 MB of files load only now). */
const OCR_AFTER_MS = 2500;
const OCR_PAUSE_MS = 150;
/** Small box barcodes need 2+ camera pixels per bar, and phones cannot focus closer than ~15 cm: zoom in instead. */
const CAMERA_ZOOM = 2;
/** The part of the picture that is read: full width around the middle, where the aiming frame sits. */
const VIEW_RATIO = 4 / 3;
const MAX_IMEIS = 2;
const FORMATS = ["code_128", "code_39", "ean_13", "qr_code", "data_matrix"];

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

/** Larger photos only slow OCR down; printed IMEI digits stay legible at this size. */
const OCR_MAX_SIDE = 2400;

/** Runtime files are self-hosted in /public/tesseract (CSP). */
async function createOcrWorker() {
  const { createWorker, OEM } = await import("tesseract.js");
  return createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: "/tesseract/worker.min.js",
    corePath: "/tesseract",
    langPath: "/tesseract",
    // A blob: worker would be blocked by worker-src 'self'.
    workerBlobURL: false,
  });
}

/** Draws the middle of the picture (VIEW_RATIO crop), or with zoom 2 its middle half enlarged for small barcodes. */
function grabFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement, zoom = 1): HTMLCanvasElement {
  const { videoWidth, videoHeight } = video;
  const width = Math.min(videoWidth, videoHeight * VIEW_RATIO) / zoom;
  const height = width / VIEW_RATIO;
  canvas.width = Math.round(width * zoom);
  canvas.height = Math.round(height * zoom);
  canvas
    .getContext("2d", { willReadFrequently: true })
    ?.drawImage(video, (videoWidth - width) / 2, (videoHeight - height) / 2, width, height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Reads printed IMEI digits from a photo. */
async function readImeisByOcr(bitmap: ImageBitmap): Promise<string[]> {
  const scale = Math.min(1, OCR_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

  const worker = await createOcrWorker();
  try {
    const { data } = await worker.recognize(canvas);
    return extractImeisFromText(data.text);
  } finally {
    await worker.terminate();
  }
}

const CONTROL = "flex min-w-32 flex-col items-center gap-2 whitespace-nowrap text-sm font-semibold focus-visible:outline-white disabled:opacity-60";
const CONTROL_ICON = "flex h-14 w-14 items-center justify-center rounded-full transition-colors";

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
  /** The first camera frame is in. Until then Android WebView paints a big grey play icon in the <video>. */
  const [isLive, setIsLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [torch, setTorch] = useState<{ available: boolean; on: boolean }>({ available: false, on: false });
  const [isReadingPhoto, setIsReadingPhoto] = useState(false);
  /** Kept apart from `error`: a photo without an IMEI must not take the running camera down. */
  const [photoFailed, setPhotoFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const zoomRef = useRef<number | null>(null);
  const detectorRef = useRef<Promise<Detector> | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Kept in a ref so a new callback identity from the parent doesn't restart the camera.
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const open = () => {
    setError(null);
    setPhotoFailed(false);
    setIsOpen(true);
  };

  useEffect(() => {
    if (openSignal) open();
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
    let ocrTimer: number | undefined;
    let cancelled = false;
    const found: string[] = [];
    let firstFoundAt = 0;
    const barcodeCanvas = document.createElement("canvas");
    let frames = 0;
    const addFound = (imeis: string[]) => found.push(...imeis.filter((imei) => !found.includes(imei)));

    // The tick below picks up what this finds. A digit misread can still pass Luhn, so two reads must agree.
    const readDigits = async () => {
      let worker: Awaited<ReturnType<typeof createOcrWorker>> | null = null;
      try {
        worker = await createOcrWorker();
        const canvas = document.createElement("canvas");
        let previous: string[] = [];
        while (!cancelled) {
          const video = videoRef.current;
          if (video && video.readyState >= 2) {
            const { data } = await worker.recognize(grabFrame(video, canvas));
            const imeis = extractImeisFromText(data.text);
            addFound(imeis.filter((imei) => previous.includes(imei)));
            previous = imeis;
          }
          await new Promise((resolve) => window.setTimeout(resolve, OCR_PAUSE_MS));
        }
      } catch (err) {
        // Digits are the fallback: the barcode loop keeps running without them.
        console.warn("[scan] digit reading unavailable", err);
      } finally {
        await worker?.terminate();
      }
    };

    const tick = async (detector: Detector) => {
      const video = videoRef.current;
      if (cancelled || !video) return;
      try {
        // Every second frame looks closer at the middle, where the aiming frame is.
        const codes = video.readyState >= 2 ? await detector.detect(grabFrame(video, barcodeCanvas, (frames++ % 2) + 1)) : [];
        addFound(codes.flatMap((c) => extractImeis(c.rawValue)));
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
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(t.hero.scanUnsupported);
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
        const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean; zoom?: { min: number; max: number } };
        zoomRef.current = caps.zoom ? Math.min(caps.zoom.max, Math.max(1, caps.zoom.min) * CAMERA_ZOOM) : null;
        if (zoomRef.current) {
          await track.applyConstraints({ advanced: [{ zoom: zoomRef.current } as MediaTrackConstraintSet] }).catch(() => undefined);
          if (cancelled) return;
        }
        setTorch({ available: Boolean(caps.torch), on: false });
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          await videoRef.current.play().catch(() => undefined);
        }
        if (cancelled) return;
        void tick(detector);
        ocrTimer = window.setTimeout(() => void readDigits(), OCR_AFTER_MS);
      } catch (err) {
        if (cancelled) return;
        const denied = err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "SecurityError");
        setError(denied ? t.hero.scanCameraDenied : t.hero.scanUnsupported);
      }
    };
    void start();

    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setIsOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(ocrTimer);
      window.removeEventListener("keydown", onKey);
      stream?.getTracks().forEach((tr) => tr.stop());
      trackRef.current = null;
      setIsLive(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- getDetector/finish only touch refs and setters
  }, [isOpen, t.hero.scanUnsupported, t.hero.scanCameraDenied]);

  const toggleTorch = async () => {
    const next = !torch.on;
    try {
      await trackRef.current?.applyConstraints({ advanced: [{ torch: next, ...(zoomRef.current ? { zoom: zoomRef.current } : {}) } as MediaTrackConstraintSet] });
      setTorch((s) => ({ ...s, on: next }));
    } catch {
      setTorch({ available: false, on: false });
    }
  };

  const readPhoto = async (file: File | undefined) => {
    if (!file) return;
    setIsReadingPhoto(true);
    setPhotoFailed(false);
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(file);
      // Barcode first (instant, exact); then the printed digits (*#06# screenshot, label without a code).
      const codes = await getDetector()
        .then((detector) => detector.detect(bitmap as ImageBitmap))
        .catch(() => []);
      let imeis = [...new Set(codes.flatMap((c) => extractImeis(c.rawValue)))];
      if (!imeis.length) imeis = await readImeisByOcr(bitmap);
      if (imeis.length) finish(imeis);
      else setPhotoFailed(true);
    } catch {
      setPhotoFailed(true);
    } finally {
      bitmap?.close();
      setIsReadingPhoto(false);
      if (fileRef.current) fileRef.current.value = "";
    }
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
          className="fixed inset-0 z-50 touch-none bg-slate-950 sm:flex sm:animate-fade-in sm:items-center sm:justify-center sm:bg-slate-950/85 sm:p-4"
          onClick={(e) => e.target === e.currentTarget && setIsOpen(false)}
        >
          <div className="relative h-full w-full overflow-hidden bg-slate-950 text-white sm:max-h-[44rem] sm:max-w-md sm:rounded-3xl">
            {error ? (
              <div className="absolute inset-x-8 top-1/2 flex -translate-y-1/2 flex-col items-center text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10">
                  <CameraOff aria-hidden className="h-6 w-6" />
                </span>
                <p role="alert" className="mt-4 text-base font-semibold leading-relaxed">
                  {error}
                </p>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  autoPlay
                  onLoadedData={() => setIsLive(true)}
                  className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${isLive ? "opacity-100" : "opacity-0"}`}
                />
                {/* Aiming frame: barcodes on boxes are wide and short. Same viewfinder as the scan tile. */}
                <div
                  aria-hidden
                  className="pointer-events-none absolute left-1/2 top-1/2 h-28 w-[82%] max-w-80 -translate-x-1/2 -translate-y-1/2 rounded-2xl shadow-[0_0_0_9999px_rgb(16_20_20/0.6)]"
                >
                  <span className="absolute left-0 top-0 h-8 w-8 rounded-tl-2xl border-l-4 border-t-4 border-white" />
                  <span className="absolute right-0 top-0 h-8 w-8 rounded-tr-2xl border-r-4 border-t-4 border-white" />
                  <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-2xl border-b-4 border-l-4 border-white" />
                  <span className="absolute bottom-0 right-0 h-8 w-8 rounded-br-2xl border-b-4 border-r-4 border-white" />
                  {isLive && (
                    <span className="absolute inset-x-4 top-3 h-0.5 animate-scan-sweep rounded-full bg-emerald-300 shadow-[0_0_12px_2px_rgb(95_213_157/0.7)]" />
                  )}
                </div>
                {!isLive && (
                  <p role="status" className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-center gap-2 text-sm font-semibold">
                    <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                    {t.hero.scanStarting}
                  </p>
                )}
              </>
            )}

            <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 pl-5 pr-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
              <h2 id="scan-title" className="text-lg font-bold">
                {t.hero.scanTitle}
              </h2>
              <button
                type="button"
                autoFocus
                onClick={() => setIsOpen(false)}
                aria-label={t.hero.scanClose}
                className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-950/50 transition-colors hover:bg-slate-950/70 focus-visible:outline-white"
              >
                <X aria-hidden className="h-6 w-6" />
              </button>
            </div>

            {photoFailed ? (
              <p role="alert" className="absolute inset-x-5 top-[calc(50%+4.75rem)] rounded-2xl bg-rose-100 px-4 py-3 text-center text-sm font-semibold leading-relaxed text-rose-800">
                {t.hero.scanNoCode}
              </p>
            ) : (
              !error && (
                <p className="absolute left-1/2 top-[calc(50%+4.75rem)] w-[82%] max-w-80 -translate-x-1/2 text-balance rounded-2xl bg-slate-950/70 px-4 py-2.5 text-center text-sm leading-relaxed [@media(max-height:32rem)]:hidden">
                  {t.hero.scanHint}
                </p>
              )
            )}

            <div className="absolute inset-x-0 bottom-0 flex justify-center gap-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
              {torch.available && !error && (
                <button type="button" aria-pressed={torch.on} onClick={() => void toggleTorch()} className={CONTROL}>
                  <span className={`${CONTROL_ICON} ${torch.on ? "bg-white text-slate-950" : "bg-white/15"}`}>
                    <Flashlight aria-hidden className="h-6 w-6" />
                  </span>
                  {t.hero.scanTorch}
                </button>
              )}
              <button type="button" onClick={() => fileRef.current?.click()} disabled={isReadingPhoto} className={CONTROL}>
                <span className={`${CONTROL_ICON} bg-white/15`}>
                  {isReadingPhoto ? <Loader2 aria-hidden className="h-6 w-6 animate-spin" /> : <ImageUp aria-hidden className="h-6 w-6" />}
                </span>
                {isReadingPhoto ? t.hero.scanReadingPhoto : t.hero.scanPhoto}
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

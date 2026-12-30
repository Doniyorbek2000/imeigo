"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CameraOff, CheckCircle2, Flashlight, ImageUp, Loader2, ScanBarcode, X } from "lucide-react";
import { getDetector, grabFrame, readImeis } from "./barcode";

const SCAN_INTERVAL_MS = 200;
/** After the first IMEI, keep reading this long so IMEI 2 printed next to it on the box is caught too. */
const COLLECT_MS = 900;
/** Phones cannot focus closer than ~15 cm: zoom in on small barcodes instead. */
const CAMERA_ZOOM = 2;
const MAX_IMEIS = 2;
const NO_CAMERA = "Kamera ochilmadi. Rasm yuklang yoki IMEI'ni qo'lda kiriting.";
const DENIED = "Kameraga ruxsat berilmagan. Brauzer sozlamalaridan ruxsat bering yoki rasm yuklang.";
const CONTROL = "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-white/15 px-4 text-sm font-semibold focus-visible:outline-white disabled:opacity-60";

/**
 * A button that opens the camera and reads the IMEI barcodes of one phone (both SIM slots).
 * With `isBatch` the camera stays open for the next phone: it waits for a tap in between, so that the second IMEI
 * of one box is never taken for the next phone. `onDetected` returns what to show about the phone just read.
 */
export function ImeiScanner({ label, className = "btn-secondary", isBatch = false, onDetected }: {
  label: string;
  className?: string;
  isBatch?: boolean;
  onDetected: (imeis: string[]) => string | void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)} className={className}><ScanBarcode aria-hidden className="h-4 w-4" />{label}</button>
      {isOpen && createPortal(<ScanView isBatch={isBatch} onDetected={onDetected} onClose={() => setIsOpen(false)} />, document.body)}
    </>
  );
}

function ScanView({ isBatch, onDetected, onClose }: { isBatch: boolean; onDetected: (imeis: string[]) => string | void; onClose: () => void }) {
  const [isLive, setIsLive] = useState(false);
  const [error, setError] = useState("");
  const [hasTorch, setHasTorch] = useState(false);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [photo, setPhoto] = useState<"idle" | "reading" | "failed">("idle");
  const [last, setLast] = useState<{ imeis: string[]; text: string } | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const zoomRef = useRef<number | null>(null);
  const isPaused = useRef(false);
  const seen = useRef<string[]>([]);
  // In a ref, so a new callback from the parent does not restart the camera.
  const callbacks = useRef({ onDetected, onClose });
  callbacks.current = { onDetected, onClose };

  const finish = (imeis: string[]) => {
    navigator.vibrate?.(60);
    const phone = imeis.slice(0, MAX_IMEIS);
    const text = callbacks.current.onDetected(phone) ?? "";
    if (!isBatch) return callbacks.current.onClose();
    isPaused.current = true;
    seen.current = [...seen.current, ...phone];
    setLast({ imeis: phone, text });
  };
  const next = () => {
    isPaused.current = false;
    setLast(null);
  };

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let isCancelled = false;
    let found: string[] = [];
    let firstFoundAt = 0;
    let frames = 0;
    const canvas = document.createElement("canvas");

    const tick = async () => {
      const video = videoRef.current;
      if (isCancelled || !video) return;
      if (!isPaused.current && video.readyState >= 2) {
        // Every second frame looks closer at the middle. A frame that fails to decode is normal.
        const imeis = await readImeis(grabFrame(video, canvas, (frames++ % 2) + 1)).catch(() => []);
        if (isCancelled) return;
        found = [...new Set([...found, ...imeis.filter((imei) => !seen.current.includes(imei))])];
        firstFoundAt ||= found.length > 0 ? Date.now() : 0;
        if (!isPaused.current && (found.length >= MAX_IMEIS || (firstFoundAt && Date.now() - firstFoundAt >= COLLECT_MS))) {
          finish(found);
          found = [];
          firstFoundAt = 0;
        }
      }
      if (!isCancelled) timer = window.setTimeout(() => void tick(), SCAN_INTERVAL_MS);
    };

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setError(NO_CAMERA);
      try {
        const camera = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
        });
        if (isCancelled) return camera.getTracks().forEach((t) => t.stop());
        stream = camera;
        await getDetector();
        const track = camera.getVideoTracks()[0];
        trackRef.current = track;
        const caps = (track.getCapabilities?.() ?? {}) as { torch?: boolean; zoom?: { min: number; max: number } };
        zoomRef.current = caps.zoom ? Math.min(caps.zoom.max, Math.max(1, caps.zoom.min) * CAMERA_ZOOM) : null;
        if (zoomRef.current) await track.applyConstraints({ advanced: [{ zoom: zoomRef.current } as MediaTrackConstraintSet] }).catch(() => undefined);
        if (isCancelled || !videoRef.current) return;
        setHasTorch(Boolean(caps.torch));
        videoRef.current.srcObject = camera;
        await videoRef.current.play().catch(() => undefined);
        void tick();
      } catch (err) {
        if (!isCancelled) setError(err instanceof DOMException && err.name === "NotAllowedError" ? DENIED : NO_CAMERA);
      }
    };
    void start();

    // On window and before the dialog underneath, which would close on the same key.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      callbacks.current.onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      isCancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey, true);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `finish` only touches refs and setters
  }, []);

  async function toggleTorch() {
    const torch = !isTorchOn;
    try {
      await trackRef.current?.applyConstraints({ advanced: [{ torch, ...(zoomRef.current ? { zoom: zoomRef.current } : {}) } as MediaTrackConstraintSet] });
      setIsTorchOn(torch);
    } catch {
      setHasTorch(false);
    }
  }

  async function readPhoto(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    setPhoto("reading");
    const bitmap = await createImageBitmap(file).catch(() => null);
    const imeis = bitmap ? await readImeis(bitmap).catch(() => []) : [];
    bitmap?.close();
    input.value = "";
    setPhoto(imeis.length > 0 ? "idle" : "failed");
    if (imeis.length > 0) finish(imeis);
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="scan-title" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85">
      <div className="relative h-full w-full overflow-hidden bg-black text-white sm:max-h-[44rem] sm:max-w-md sm:rounded-3xl">
        {!error && (
          <>
            <video ref={videoRef} muted playsInline autoPlay onLoadedData={() => setIsLive(true)} className={`absolute inset-0 h-full w-full object-cover ${isLive ? "" : "opacity-0"}`} />
            <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-28 w-[82%] max-w-80 -translate-x-1/2 -translate-y-1/2 rounded-2xl border-4 border-white shadow-[0_0_0_9999px_rgb(0_0_0/0.55)]" />
          </>
        )}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 pl-5 pr-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
          <h2 id="scan-title" className="text-lg font-bold">IMEI skanerlash</h2>
          <button type="button" autoFocus onClick={onClose} aria-label="Skanerni yopish" className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-black/50 focus-visible:outline-white"><X aria-hidden className="h-6 w-6" /></button>
        </div>
        {error && (
          <div className="absolute inset-x-8 top-1/2 flex -translate-y-1/2 flex-col items-center gap-4 text-center">
            <CameraOff aria-hidden className="h-8 w-8" />
            <p role="alert" className="font-semibold">{error}</p>
          </div>
        )}

        <div className="absolute inset-x-4 bottom-0 space-y-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
          {last ? (
            <div className="space-y-3 rounded-2xl bg-white p-4 text-slate-900">
              <div role="status" className="flex items-start gap-2">
                <CheckCircle2 aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                <div className="min-w-0">
                  <p className="font-semibold">{last.text}</p>
                  {last.imeis.map((imei) => <p key={imei} className="break-all font-mono text-sm">{imei}</p>)}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" autoFocus onClick={next} className="btn-primary flex-1 whitespace-nowrap">Keyingi telefon</button>
                <button type="button" onClick={onClose} className="btn-secondary flex-1">Tayyor</button>
              </div>
            </div>
          ) : (
            <>
              {photo === "failed" && <p role="alert" className="rounded-2xl bg-rose-100 px-4 py-3 text-center text-sm font-semibold text-rose-900">Rasmda IMEI shtrix-kodi topilmadi.</p>}
              {!error && (
                <p role="status" className="rounded-2xl bg-black/70 px-4 py-2.5 text-center text-sm">
                  {isLive ? "Qutidagi IMEI shtrix-kodini ramkaga to'g'rilang" : "Kamera ochilmoqda..."}
                </p>
              )}
              <div className="flex flex-wrap justify-center gap-3">
                {hasTorch && <button type="button" aria-pressed={isTorchOn} onClick={() => void toggleTorch()} className={CONTROL}><Flashlight aria-hidden className="h-5 w-5" />{isTorchOn ? "Chiroqni o'chirish" : "Chiroq"}</button>}
                <label className={`${CONTROL} cursor-pointer focus-within:outline-2 focus-within:outline-white`}>
                  {photo === "reading" ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <ImageUp aria-hidden className="h-5 w-5" />}
                  Rasmdan o&apos;qish
                  <input type="file" accept="image/*" className="sr-only" disabled={photo === "reading"} onChange={(e) => void readPhoto(e.currentTarget)} />
                </label>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

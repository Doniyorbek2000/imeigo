import { BASE_PATH } from "@/lib/base-path";
import { extractImeis } from "@/lib/imei";

type Detector = { detect: (source: ImageBitmapSource) => Promise<{ rawValue: string }[]> };
type DetectorCtor = (new (opts: { formats: string[] }) => Detector) & { getSupportedFormats?: () => Promise<string[]> };

const FORMATS = ["code_128", "code_39", "ean_13", "qr_code", "data_matrix"];
/** The part of the picture that is read: full width around the middle, where the aiming frame sits. */
const VIEW_RATIO = 4 / 3;

let detector: Promise<Detector> | null = null;

/** Native BarcodeDetector (Chrome, Android) or zxing in WebAssembly (iOS Safari, Firefox). */
async function loadDetector(): Promise<Detector> {
  const native = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (native) {
    const supported = (await native.getSupportedFormats?.().catch(() => [])) ?? [];
    if (supported.includes("code_128")) return new native({ formats: FORMATS });
  }
  const mod = await import("barcode-detector/ponyfill");
  // Self-hosted copy (scripts/copy-zxing-wasm.mjs): CSP blocks the package's default CDN.
  mod.setZXingModuleOverrides({ locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `${BASE_PATH}/zxing_reader.wasm` : prefix + path) });
  return new mod.BarcodeDetector({ formats: FORMATS as never }) as unknown as Detector;
}

export function getDetector(): Promise<Detector> {
  detector ??= loadDetector().catch((err) => {
    detector = null; // a failed download must not stick
    throw err;
  });
  return detector;
}

export async function readImeis(source: ImageBitmapSource): Promise<string[]> {
  const codes = await (await getDetector()).detect(source);
  return [...new Set(codes.flatMap((c) => extractImeis(c.rawValue)))];
}

/** Draws the middle of the picture, or with zoom 2 its middle half enlarged for the small barcodes on boxes. */
export function grabFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement, zoom: number): HTMLCanvasElement {
  const width = Math.min(video.videoWidth, video.videoHeight * VIEW_RATIO) / zoom;
  const height = width / VIEW_RATIO;
  canvas.width = Math.round(width * zoom);
  canvas.height = Math.round(height * zoom);
  canvas
    .getContext("2d", { willReadFrequently: true })
    ?.drawImage(video, (video.videoWidth - width) / 2, (video.videoHeight - height) / 2, width, height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

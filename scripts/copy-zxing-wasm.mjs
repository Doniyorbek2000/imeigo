// The scanner's runtime files are served from /public: CSP allows only 'self', so no package CDN.
// - zxing_reader.wasm: barcode fallback for iOS Safari / Firefox.
// - tesseract/: OCR for photos with printed IMEI digits (*#06# screenshots, box labels) and no readable barcode.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
mkdirSync("public/tesseract", { recursive: true });
copyFileSync(require.resolve("zxing-wasm/reader/zxing_reader.wasm"), "public/zxing_reader.wasm");

const tesseractDist = join(dirname(require.resolve("tesseract.js/package.json")), "dist");
copyFileSync(join(tesseractDist, "worker.min.js"), "public/tesseract/worker.min.js");

// LSTM-only cores (the worker picks one by SIMD support); the wasm is embedded in each .wasm.js.
const coreDir = dirname(require.resolve("tesseract.js-core/package.json"));
for (const core of ["tesseract-core-lstm", "tesseract-core-simd-lstm", "tesseract-core-relaxedsimd-lstm"]) {
  copyFileSync(join(coreDir, `${core}.wasm.js`), `public/tesseract/${core}.wasm.js`);
}

// Compact integer LSTM model (2.9 MB); the worker caches it in IndexedDB after the first photo.
const engDir = dirname(require.resolve("@tesseract.js-data/eng/package.json"));
copyFileSync(join(engDir, "4.0.0_best_int", "eng.traineddata.gz"), "public/tesseract/eng.traineddata.gz");

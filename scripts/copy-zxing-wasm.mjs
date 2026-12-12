// The iOS/Firefox barcode fallback (zxing-wasm) fetches its .wasm at runtime; CSP allows only 'self',
// so serve the exact file shipped with the installed package instead of the default CDN.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const src = require.resolve("zxing-wasm/reader/zxing_reader.wasm");
mkdirSync("public", { recursive: true });
copyFileSync(src, "public/zxing_reader.wasm");

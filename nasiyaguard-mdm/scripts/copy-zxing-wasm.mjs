// The barcode reader for iOS Safari and Firefox, served from /public: CSP allows only 'self', so no package CDN.
import { copyFileSync } from "node:fs";
import { createRequire } from "node:module";

copyFileSync(createRequire(import.meta.url).resolve("zxing-wasm/reader/zxing_reader.wasm"), "public/zxing_reader.wasm");

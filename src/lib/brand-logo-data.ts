import { readFileSync } from "node:fs";
import path from "node:path";
import { BRAND_LOGO_SRC } from "./brand-mark";

/** The logo PNG as a data URI for ImageResponse (OG image, app icons), which cannot fetch relative URLs. */
export const BRAND_LOGO_DATA_URI = `data:image/png;base64,${readFileSync(path.join(process.cwd(), "public", BRAND_LOGO_SRC)).toString("base64")}`;

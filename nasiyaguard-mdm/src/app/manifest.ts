import type { MetadataRoute } from "next";
import { BASE_PATH } from "@/lib/base-path";

// Manifest URLs are not basePath-aware: prefix them by hand. Scope is "/mdm" (no slash) so "/mdm" itself is in scope.
const SCOPE = BASE_PATH || "/";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: SCOPE,
    name: "NasiyaGuard MDM — do'kon paneli",
    short_name: "NasiyaGuard",
    description: "Nasiyaga sotilgan telefonlarni masofadan boshqarish paneli.",
    start_url: `${BASE_PATH}/dashboard`,
    scope: SCOPE,
    display: "standalone",
    orientation: "portrait",
    background_color: "#005f5e",
    theme_color: "#005f5e",
    lang: "uz",
    categories: ["business", "productivity"],
    icons: [
      { src: `${BASE_PATH}/brand/mdm-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${BASE_PATH}/brand/mdm-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${BASE_PATH}/brand/mdm-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

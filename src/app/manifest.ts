import type { MetadataRoute } from "next";
import { SITE_NAME } from "@/lib/seo";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: SITE_NAME,
    short_name: "IMEGO",
    description: "Telefon nasiyada, o'g'irlangan yoki bloklanganmi — IMEI bo'yicha bepul tekshiruv.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    // Splash and system bars before the page paints; the page then sets theme-color to the in-app theme.
    background_color: "#005f5e",
    theme_color: "#005f5e",
    lang: "uz",
    categories: ["utilities", "shopping", "security"],
    icons: [
      { src: "/brand/imego-logo.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
    shortcuts: [
      {
        name: "Shtrix-kodni skanerlash",
        short_name: "Skaner",
        url: "/?scan=1",
        icons: [{ src: "/pwa-icon/192", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Mening telefonlarim",
        short_name: "Telefonlarim",
        url: "/my-phones",
        icons: [{ src: "/pwa-icon/192", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}

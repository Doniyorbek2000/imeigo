import type { NextConfig } from "next";

const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The Telegram bot reads barcode photos on the server: Node loads the package itself, not a bundled copy.
  serverExternalPackages: ["zxing-wasm"],
  images: {
    unoptimized: true,
  },
  // Every page is dynamic (CSP nonce), so by default each tab switch waited for the server again. Pages hold no
  // per-user server data (screens fetch their own), so reusing a visited page for 30s is safe and makes tabs instant.
  experimental: {
    staleTimes: { dynamic: 30 },
  },
  async rewrites() {
    return [{ source: "/.well-known/assetlinks.json", destination: "/api/assetlinks" }];
  },
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;

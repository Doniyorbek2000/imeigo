import { NextRequest, NextResponse } from "next/server";
import { pathLocale } from "@/lib/site-paths";

const IS_DEV = process.env.NODE_ENV !== "production";

/** Per-request nonce CSP. Next adds the nonce to its own scripts when it sees it in the request CSP header. */
function buildCsp(nonce: string): string {
  return [
    "default-src 'self'",
    // 'wasm-unsafe-eval' lets the barcode scanner compile zxing_reader.wasm (iOS fallback); it does not allow JS eval.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${IS_DEV ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // Wikimedia: free model photos on the check result (src/lib/device-photo.ts).
    "img-src 'self' data: blob: https://upload.wikimedia.org https://thumb.wikimedia.org",
    "font-src 'self'",
    "connect-src 'self'",
    // The offline service worker (public/sw.js); without this, worker-src falls back to the nonce-only script-src.
    "worker-src 'self'",
    "frame-ancestors 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  requestHeaders.set("x-page-lang", pathLocale(request.nextUrl.pathname) ?? "uz");
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // HTML pages only: API JSON, static assets and metadata files need no CSP.
      source:
        "/((?!api/|_next/static|_next/image|favicon.ico|icon.png|brand/|apple-icon|opengraph-image|robots.txt|sitemap.xml|manifest.webmanifest|llms.txt|pwa-icon|zxing_reader.wasm|tesseract/|sw.js|offline.html|.well-known).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};

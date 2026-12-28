import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { Inter, Source_Code_Pro } from "next/font/google";
import { InstallPrompt } from "@/components/InstallPrompt";
import "./globals.css";

// Self-hosted at build time (no runtime Google request, CSP font-src 'self' unchanged).
const bodyFont = Inter({ subsets: ["latin", "latin-ext", "cyrillic", "cyrillic-ext"], variable: "--font-inter", display: "swap" });
const monoFont = Source_Code_Pro({ subsets: ["latin"], variable: "--font-source-code-pro", display: "swap" });

export const metadata: Metadata = {
  title: "NasiyaGuard MDM",
  description: "Nasiya qurilmalarini boshqarish platformasi — B2B MDM SaaS for Uzbekistan",
  applicationName: "NasiyaGuard",
  // iOS "Add to Home Screen": opens full-screen like an app, with this name under the icon.
  appleWebApp: { capable: true, title: "NasiyaGuard", statusBarStyle: "black" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // The page shrinks when the keyboard opens, so a dialog's button stays reachable.
  interactiveWidget: "resizes-content",
  // Matches the navy sidebar / mobile top bar.
  themeColor: "#005f5e",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Render per request so Next can stamp the middleware's CSP nonce on its scripts.
  await connection();
  return (
    <html lang="uz" className={`${bodyFont.variable} ${monoFont.variable}`}>
      <body className="font-sans">
        {children}
        <InstallPrompt />
      </body>
    </html>
  );
}

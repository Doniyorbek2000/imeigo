import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Inter, Source_Code_Pro } from "next/font/google";
import { AppProvider } from "@/components/AppProvider";
import { Navbar, Footer } from "@/components/Navbar";
import { InstallPrompt } from "@/components/InstallPrompt";
import { AppUpdatePrompt } from "@/components/AppUpdatePrompt";
import { AppTabBar } from "@/components/AppTabBar";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { OfflineBanner } from "@/components/OfflineBanner";
import { PushRegister } from "@/components/PushRegister";
import { HOME_META, SITE_NAME, SITE_URL } from "@/lib/seo";
import "./globals.css";

// Self-hosted at build time (no runtime Google request, CSP unchanged). Inter carries Cyrillic Extended, which
// Uzbek Cyrillic needs (ў қ ғ ҳ) as well as Russian; Source Code Pro aligns the 15 IMEI digits.
const bodyFont = Inter({ subsets: ["latin", "latin-ext", "cyrillic", "cyrillic-ext"], variable: "--font-inter", display: "swap" });
const monoFont = Source_Code_Pro({ subsets: ["latin"], variable: "--font-source-code-pro", display: "swap" });

const { title: TITLE, description: DESCRIPTION } = HOME_META.uz;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: `%s | ${SITE_NAME}` },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "IMEI tekshirish", "IMEI tekshiruv", "nasiya telefon tekshirish", "telefon nasiyadami",
    "o'g'irlangan telefon tekshirish", "MDM blok", "проверка IMEI", "телефон в рассрочке", "IMEI check Uzbekistan",
  ],
  openGraph: {
    type: "website",
    url: "/",
    siteName: SITE_NAME,
    title: TITLE,
    description: DESCRIPTION,
    locale: "uz_UZ",
    alternateLocale: ["ru_RU", "en_US"],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  formatDetection: { telephone: false },
  // iOS "Add to Home Screen": opens full-screen like an app, with this name under the icon.
  appleWebApp: { capable: true, title: "IMEGO", statusBarStyle: "default" },
  category: "technology",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6faf9" },
    { media: "(prefers-color-scheme: dark)", color: "#101414" },
  ],
};

// Runs before first paint so a saved/OS dark theme and locale apply without a light flash.
// A store wrapper (Capacitor) appends "IMEIUZApp" to its user agent: mark <html> so the app shell shows.
// The App Store build also gets .native-ios: it hides the wallet (App Review 3.1.1). Same rule as isIosStoreApp(),
// except builds with In-App Purchase ("IMEGOIAP", hasAppleIap()), which show the wallet with Apple top-ups only.
// Static string with no user input, so inlining it is safe.
const PREPAINT_SCRIPT = `try{var d=document.documentElement,t=localStorage.getItem("imei_uz_theme"),l=localStorage.getItem("imei_uz_locale");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))d.classList.add("dark");if(!/^\\/(ru|en)(\\/|$)/.test(location.pathname)&&(l==="ru"||l==="en"||l==="uz-Cyrl"))d.lang=l;var u=navigator.userAgent;if(/IMEIUZApp/.test(u)){d.classList.add("native-app");if(!/Android/.test(u)&&!/IMEGOIAP/.test(u))d.classList.add("native-ios")}}catch(e){}`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Reading headers makes every page dynamic, which the per-request CSP nonce needs.
  const requestHeaders = await headers();
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  return (
    <html
      lang={requestHeaders.get("x-page-lang") ?? "uz"}
      suppressHydrationWarning
      className={`${bodyFont.variable} ${monoFont.variable}`}
    >
      <head>
        {/* Browsers blank the nonce attribute after load, so the client always sees nonce="": not a real mismatch. */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: PREPAINT_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <AppProvider>
          <Navbar />
          <main className="flex-1 standalone:pb-[calc(4rem+env(safe-area-inset-bottom))]">{children}</main>
          <Footer />
          <InstallPrompt />
          <AppUpdatePrompt />
          <AppTabBar />
          <ServiceWorkerRegister />
          <OfflineBanner />
          <PushRegister />
        </AppProvider>
      </body>
    </html>
  );
}

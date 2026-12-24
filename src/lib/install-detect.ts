/** Pure user-agent checks behind the install banner and the /install guide. */

export type InstallPlatform = "ios" | "android" | "other";

export function detectPlatform(userAgent: string, maxTouchPoints = 0): InstallPlatform {
  // iPadOS reports a Mac user agent; touch support gives it away.
  if (/iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes("Macintosh") && maxTouchPoints > 1)) return "ios";
  return /Android/i.test(userAgent) ? "android" : "other";
}

/**
 * Browsers built into other apps (Telegram, Instagram, Facebook, TikTok, WeChat, Android WebView) cannot install
 * a web app, so the guide tells the user to open the link in Chrome or Safari instead.
 */
export function isInAppBrowser(userAgent: string): boolean {
  return /Telegram|Instagram|FBAN|FBAV|FB_IAB|MicroMessenger|musical_ly|TikTok|Line\/|; wv\)/i.test(userAgent);
}

/** The App Store build. "Not Android" rather than "iPhone": an iPad WebView can report a Mac user agent. */
export function isIosStoreApp(userAgent: string): boolean {
  return userAgent.includes("IMEIUZApp") && !userAgent.includes("Android");
}

/** App Store builds with the In-App Purchase plugin say so in the user agent ("IMEGOIAP", capacitor.config). */
export function hasAppleIap(userAgent: string): boolean {
  return isIosStoreApp(userAgent) && userAgent.includes("IMEGOIAP");
}

/** iOS installs only through the browser's Share sheet: Safari, or Chrome/Edge/Firefox on iOS 16.4+. */
export function isIosBrowser(userAgent: string, maxTouchPoints = 0): boolean {
  return detectPlatform(userAgent, maxTouchPoints) === "ios" && !isInAppBrowser(userAgent);
}

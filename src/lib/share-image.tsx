import { ImageResponse } from "next/og";
import { BRAND_LOGO_DATA_URI } from "./brand-logo-data";
import type { UrlLocale } from "./site-paths";

export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 };
const COPY: Record<UrlLocale, { title: string; accent: string; text: string; chips: string[] }> = {
  uz: {
    title: "Xavfsiz xarid qiling.",
    accent: "Avval IMEI ni tekshiring!",
    text: "Telefon nasiyada, o'g'irlangan yoki bloklanganmi: bepul, ro'yxatdan o'tmasdan.",
    chips: ["Nasiyada", "O'g'irlangan", "MDM blok", "Bepul"],
  },
  ru: {
    title: "Покупайте безопасно.",
    accent: "Сначала проверьте IMEI!",
    text: "Телефон в рассрочке, украден или заблокирован? Бесплатно, без регистрации.",
    chips: ["Рассрочка", "Кража", "MDM-блокировка", "Бесплатно"],
  },
  en: {
    title: "Buy a phone safely.",
    accent: "Check the IMEI first!",
    text: "On installment, stolen or locked? Free check for Uzbekistan, no sign-up.",
    chips: ["Installment", "Stolen", "MDM lock", "Free"],
  },
};

/** The card shown when a link to the site is shared. */
export function shareImage(locale: UrlLocale) {
  const copy = COPY[locale];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#003736", color: "#fff" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={BRAND_LOGO_DATA_URI} width={96} height={96} alt="" />
          <div style={{ display: "flex", fontSize: 40, fontWeight: 800, letterSpacing: 1 }}>
            IME<span style={{ color: "#7ad6d3" }}>GO</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.1 }}>{copy.title}</div>
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.1, color: "#7ad6d3" }}>{copy.accent}</div>
          <div style={{ fontSize: 30, color: "#c6e9e7", marginTop: 8 }}>
            {copy.text}
          </div>
        </div>
        <div style={{ display: "flex", gap: 16 }}>
          {copy.chips.map((c) => (
            <div key={c} style={{ fontSize: 26, padding: "10px 22px", borderRadius: 999, border: "2px solid #00504e", color: "#eaf6f5" }}>{c}</div>
          ))}
        </div>
      </div>
    ),
    SHARE_IMAGE_SIZE,
  );
}

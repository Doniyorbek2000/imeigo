import { ImageResponse } from "next/og";
import { BRAND_LOGO_DATA_URI } from "@/lib/brand-logo-data";

export const alt = "IMEGO — telefonni sotib olishdan oldin IMEI ni tekshiring";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const CHIPS = ["Nasiyada", "O'g'irlangan", "MDM blok", "Bepul"];

export default function OpengraphImage() {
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
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.1 }}>Xavfsiz xarid qiling.</div>
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.1, color: "#7ad6d3" }}>Avval IMEI ni tekshiring!</div>
          <div style={{ fontSize: 30, color: "#c6e9e7", marginTop: 8 }}>
            Telefon nasiyada, o&apos;g&apos;irlangan yoki bloklanganmi — bepul, ro&apos;yxatdan o&apos;tmasdan.
          </div>
        </div>
        <div style={{ display: "flex", gap: 16 }}>
          {CHIPS.map((c) => (
            <div key={c} style={{ fontSize: 26, padding: "10px 22px", borderRadius: 999, border: "2px solid #00504e", color: "#eaf6f5" }}>{c}</div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}

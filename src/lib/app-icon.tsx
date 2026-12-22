import { BRAND_LOGO_DATA_URI } from "./brand-logo-data";

/** IMEGO logo on a white-to-mint tile (the logo is drawn for a light ground), for ImageResponse. It fills 2/3 of the square, inside the maskable safe zone. */
export function appIconArt(px: number) {
  const mark = Math.round((px * 2) / 3);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(160deg, #ffffff 0%, #ecfdf5 100%)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={BRAND_LOGO_DATA_URI} width={mark} height={mark} alt="" />
    </div>
  );
}

import { BRAND_MARK_DATA_URI, BRAND_NAVY } from "./brand-mark";

/** IMEGO mark on navy, for ImageResponse. The mark fills 2/3 of the square, inside the maskable safe zone. */
export function appIconArt(px: number) {
  const mark = Math.round((px * 2) / 3);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: BRAND_NAVY }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={BRAND_MARK_DATA_URI} width={mark} height={mark} alt="" />
    </div>
  );
}

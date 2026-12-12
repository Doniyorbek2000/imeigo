/** Shield + padlock on the panel's brand teal, for ImageResponse. Mark fills 2/3 of the square (maskable safe zone). */
export function appIconArt(px: number) {
  const mark = Math.round((px * 2) / 3);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#005f5e" }}>
      <svg width={mark} height={mark} viewBox="0 0 64 64">
        <path d="M32 8 50 15v14c0 12-7.7 22-18 27-10.3-5-18-15-18-27V15z" fill="#0b8a87" />
        <rect x="23" y="30" width="18" height="14" rx="2.5" fill="#fff" />
        <path d="M26.5 30v-4a5.5 5.5 0 0 1 11 0v4" fill="none" stroke="#fff" strokeWidth="3.5" />
      </svg>
    </div>
  );
}

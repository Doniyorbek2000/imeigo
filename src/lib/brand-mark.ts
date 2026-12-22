/**
 * IMEGO mark: deep-teal shield holding a phone, green check badge, orbit swoosh around the shield.
 * One source for the header, favicon, PWA/Apple icons, OG image and the Android launcher PNGs
 * (scripts/brand-assets.ts). Transparent background, 64x64 viewBox.
 * (BRAND_BLUE keeps its name for the importers; since the 2026-12 teal kit it holds the primary teal.)
 */
export const BRAND_BLUE = "#007a78";
export const BRAND_NAVY = "#101414";
export const BRAND_GREEN = "#16a34a";
const ORBIT = "#7ad6d3";

const SHIELD = "M32 7 50 13.5V29c0 12.5-7.5 22.5-18 27-10.5-4.5-18-14.5-18-27V13.5z";
// Orbit: ellipse around the shield, tilted; back half drawn behind the shield, front half over it.
const ORBIT_TRANSFORM = "translate(32 36) rotate(-16)";
const ORBIT_BACK = "M-29 0A29 9.5 0 0 1 29 0";
const ORBIT_FRONT = "M-29 0A29 9.5 0 0 0 29 0";

export const BRAND_MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs><clipPath id="imego-s"><path d="${SHIELD}"/></clipPath></defs>
<path d="${ORBIT_BACK}" transform="${ORBIT_TRANSFORM}" fill="none" stroke="${ORBIT}" stroke-width="2.6" stroke-linecap="round"/>
<path d="${SHIELD}" fill="${BRAND_BLUE}"/>
<rect x="24.5" y="16.5" width="15" height="26" rx="3.4" fill="#fff"/>
<rect x="26.6" y="20" width="10.8" height="19" rx="1.4" fill="${BRAND_BLUE}"/>
<rect x="30" y="18" width="4" height="1" rx=".5" fill="${BRAND_BLUE}"/>
<path d="${ORBIT_FRONT}" transform="${ORBIT_TRANSFORM}" fill="none" stroke="${ORBIT}" stroke-width="2.6" stroke-linecap="round"/>
<g clip-path="url(#imego-s)"><path d="${ORBIT_FRONT}" transform="${ORBIT_TRANSFORM}" fill="none" stroke="#fff" stroke-width="2.6"/></g>
<circle cx="41" cy="40.5" r="7.6" fill="${BRAND_GREEN}" stroke="#fff" stroke-width="2"/>
<path d="m37.4 40.6 2.5 2.5 4.8-5.1" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const BRAND_MARK_DATA_URI = `data:image/svg+xml,${encodeURIComponent(BRAND_MARK_SVG)}`;

/**
 * Designer logo (3D shield, phone, check, orbit) since 2026-12-22, made from logo.png by scripts/logo-assets.mts.
 * The SVG mark above still feeds the native launcher/splash assets until they are regenerated from it.
 */
export const BRAND_LOGO_SRC = "/brand/imego-logo.png";
export const BRAND_LOGO_SMALL_SRC = "/brand/imego-logo-128.png";

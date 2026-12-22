/**
 * Regenerates every native/store copy of the IMEGO logo from public/brand/imego-logo.png (made by
 * scripts/logo-assets.mts): Android launcher + splash PNGs, iOS app icon + splash, Play Store icon and feature graphic.
 * Run: npx tsx scripts/brand-assets.mts   (add --preview <file.png> to only render a review sheet)
 */
import { readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { BRAND_BLUE, BRAND_LOGO_SRC, BRAND_NAVY } from "../src/lib/brand-mark.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const RES = path.join(ROOT, "mobile/android/app/src/main/res");
const STORE = path.join(ROOT, "mobile/store-assets");
const IOS_ASSETS = path.join(ROOT, "mobile/ios/App/App/Assets.xcassets");
const DENSITIES: Record<string, number> = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const LOGO = path.join(ROOT, "public", BRAND_LOGO_SRC);
// The logo is drawn for a light ground (glow and shadow), so launcher tiles are white; splash screens stay navy.
const ICON_BG = "#FFFFFF";

const markPng = (px: number) => sharp(LOGO).resize(px, px).png().toBuffer();

/** Mark centred on a square; shape = full square, rounded tile or circle. */
async function tile(size: number, markRatio: number, shape: "square" | "rounded" | "circle" | "none") {
  const markPx = Math.round(size * markRatio);
  const bg =
    shape === "none"
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"/>`
      : shape === "circle"
        ? `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="${ICON_BG}"/></svg>`
        : `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${shape === "rounded" ? size * 0.22 : 0}" fill="${ICON_BG}"/></svg>`;
  const offset = Math.round((size - markPx) / 2);
  return sharp(Buffer.from(bg)).composite([{ input: await markPng(markPx), left: offset, top: offset }]).png().toBuffer();
}

async function splash(file: string) {
  const { width = 480, height = 800 } = await sharp(file).metadata();
  const markPx = Math.round(Math.min(width, height) * 0.3);
  const png = await sharp({ create: { width, height, channels: 4, background: BRAND_NAVY } })
    .composite([{ input: await markPng(markPx), left: Math.round((width - markPx) / 2), top: Math.round((height - markPx) / 2) }])
    .png()
    .toBuffer();
  await writeFile(file, png);
}

async function featureGraphic() {
  const [w, h, markPx] = [1024, 500, 260];
  const text = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<rect width="${w}" height="${h}" fill="${BRAND_NAVY}"/>
<text x="400" y="250" font-family="Segoe UI, Arial, sans-serif" font-weight="800" font-size="112" fill="#fff" letter-spacing="2">IME<tspan fill="${BRAND_BLUE}">GO</tspan></text>
<text x="404" y="318" font-family="Segoe UI, Arial, sans-serif" font-weight="600" font-size="36" fill="#c5c9d4">Your Device. Your Trust.</text>
</svg>`;
  return sharp(Buffer.from(text)).composite([{ input: await markPng(markPx), left: 100, top: (h - markPx) / 2 }]).png().toBuffer();
}

async function preview(out: string) {
  const parts = await Promise.all([tile(256, 0.8, "none"), tile(256, 0.72, "rounded"), tile(256, 0.68, "circle"), markPng(32), featureGraphic()]);
  await sharp({ create: { width: 1100, height: 820, channels: 4, background: "#ffffff" } })
    .composite([
      { input: parts[0], left: 10, top: 10 },
      { input: parts[1], left: 280, top: 10 },
      { input: parts[2], left: 550, top: 10 },
      { input: parts[3], left: 830, top: 10 },
      { input: parts[4], left: 10, top: 300 },
    ])
    .png()
    .toFile(out);
}

async function main() {
  const i = process.argv.indexOf("--preview");
  if (i > 0) return preview(process.argv[i + 1]);

  for (const [density, k] of Object.entries(DENSITIES)) {
    const dir = path.join(RES, `mipmap-${density}`);
    await writeFile(path.join(dir, "ic_launcher.png"), await tile(Math.round(48 * k), 0.74, "rounded"));
    await writeFile(path.join(dir, "ic_launcher_round.png"), await tile(Math.round(48 * k), 0.7, "circle"));
    // Adaptive foreground: 108dp canvas, launcher masks keep the centre 66dp, so the mark stays inside it.
    await writeFile(path.join(dir, "ic_launcher_foreground.png"), await tile(Math.round(108 * k), 0.6, "none"));
  }
  for (const dir of await readdir(RES)) {
    if (!dir.startsWith("drawable")) continue;
    const file = path.join(RES, dir, "splash.png");
    await splash(file).catch((e: NodeJS.ErrnoException) => {
      if (e.code !== "ENOENT" && !String(e.message).includes("missing")) throw e;
    });
  }
  await writeFile(path.join(RES, "values/ic_launcher_background.xml"), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${ICON_BG}</color>\n</resources>\n`);
  // iOS: App Store rejects icons with an alpha channel, so the 1024 icon is flattened; iOS rounds the corners itself.
  const iosIcon = await sharp(await tile(1024, 0.74, "square")).flatten({ background: ICON_BG }).removeAlpha().png().toBuffer();
  await writeFile(path.join(IOS_ASSETS, "AppIcon.appiconset/AppIcon-512@2x.png"), iosIcon);
  for (const name of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) {
    await splash(path.join(IOS_ASSETS, "Splash.imageset", name));
  }
  await writeFile(path.join(STORE, "icon-512.png"), await tile(512, 0.74, "square"));
  await writeFile(path.join(STORE, "feature-1024x500.png"), await featureGraphic());
}

await main();

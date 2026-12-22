/**
 * Turns the designer's logo (logo.png: 3D shield on a white background) into the transparent square PNGs the
 * site uses: public/brand/imego-logo.png (512), public/brand/imego-logo-128.png, src/app/icon.png (favicon) and
 * the MDM panel copy. Only white that touches the image border is removed (flood fill), so the white phone frame
 * inside the shield stays; light pixels at that edge keep partial alpha, so the glow and the drop shadow stay soft.
 * Run: npx tsx scripts/logo-assets.mts [source.png]
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const SOURCE = path.resolve(ROOT, process.argv[2] ?? "logo.png");
// min(r,g,b) at or above this is background-ish: flood fill passes through it.
const LIGHT = 150;
// At or above this the pixel is plain background (JPEG-ish noise near white): fully transparent.
const WHITE = 245;

export async function transparentLogo(file: string): Promise<Buffer> {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const out = Buffer.alloc(width * height * 4);
  const seen = new Uint8Array(width * height);
  const minAt = (i: number) => Math.min(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);

  const stack: number[] = [];
  const push = (x: number, y: number) => {
    const i = y * width + x;
    if (!seen[i] && minAt(i) >= LIGHT) {
      seen[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }
  while (stack.length > 0) {
    const i = stack.pop()!;
    const x = i % width;
    const y = (i - x) / width;
    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }

  for (let i = 0; i < width * height; i++) {
    const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    let alpha = 1;
    if (seen[i]) alpha = Math.max(0, Math.min(1, (WHITE - minAt(i)) / (WHITE - LIGHT)));
    // Undo the white blend so a half-transparent edge keeps its own colour on any background.
    const un = (c: number) => (alpha > 0 ? Math.max(0, Math.min(255, Math.round((c - (1 - alpha) * 255) / alpha))) : 0);
    out[i * 4] = un(r);
    out[i * 4 + 1] = un(g);
    out[i * 4 + 2] = un(b);
    out[i * 4 + 3] = Math.round(alpha * 255);
  }

  const trimmed = await sharp(out, { raw: { width, height, channels: 4 } }).trim({ threshold: 1 }).png().toBuffer({ resolveWithObject: true });
  const side = Math.max(trimmed.info.width, trimmed.info.height);
  return sharp(trimmed.data)
    .extend({
      top: Math.floor((side - trimmed.info.height) / 2),
      bottom: Math.ceil((side - trimmed.info.height) / 2),
      left: Math.floor((side - trimmed.info.width) / 2),
      right: Math.ceil((side - trimmed.info.width) / 2),
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
}

async function main() {
  const square = await transparentLogo(SOURCE);
  const size = (px: number) => sharp(square).resize(px, px).png({ compressionLevel: 9, palette: false }).toBuffer();
  const targets: Array<[string, number]> = [
    ["public/brand/imego-logo.png", 512],
    ["public/brand/imego-logo-128.png", 128],
    ["src/app/icon.png", 192],
    ["nasiyaguard-mdm/public/brand/imego-logo-128.png", 128],
  ];
  for (const [rel, px] of targets) {
    const file = path.join(ROOT, rel);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, await size(px));
    console.log(`${rel} ${px}px`);
  }
}

await main();

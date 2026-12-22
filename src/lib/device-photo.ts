// Server only: finds a freely licensed photo of a phone model on Wikimedia Commons (via Wikidata's "image" claim).
// Commons files are free licences (CC BY / CC BY-SA / public domain), so the result carries an attribution to show.

export interface DevicePhoto {
  /** ~400px thumbnail on Wikimedia's image servers. */
  url: string;
  /** Commons file page: the source and licence for the attribution link. */
  sourceUrl: string;
  /** "Author, CC BY-SA 4.0", plain text. */
  credit: string;
}

type SearchHit = { id: string; label?: string; description?: string };

const UA = "IMEGO-device-photo/1.0 (https://imei.temdon.uz)";
const TIMEOUT_MS = 4000;
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CACHE_MAX = 5000;
// shortcut: per-process memory cache (single pm2 instance); move to the DB if the app is scaled out.
const cache = new Map<string, { at: number; photo: DevicePhoto | null }>();

function norm(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Drops a leading brand ("Samsung Galaxy S23" -> "galaxy s23"), so labels with and without it compare equal. */
function withoutBrand(text: string, brand: string): string {
  const n = norm(text);
  const b = norm(brand);
  return b && n.startsWith(`${b} `) ? n.slice(b.length + 1) : n;
}

/**
 * The search hit that is exactly this model and is a phone. Exact label only: a near match
 * ("Galaxy S23 Ultra" for "Galaxy S23") would show a different phone than the TAC says.
 */
export function pickEntity(hits: SearchHit[], brand: string, model: string): string | null {
  const want = withoutBrand(model, brand);
  if (!want) return null;
  const hit = hits.find(
    (h) => h.label && withoutBrand(h.label, brand) === want && /phone|smartphone|mobile/i.test(h.description ?? ""),
  );
  return hit?.id ?? null;
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res.json();
}

async function searchEntity(brand: string, model: string): Promise<string | null> {
  for (const query of [`${brand} ${model}`, model]) {
    const url = `https://www.wikidata.org/w/api.php?${new URLSearchParams({
      action: "wbsearchentities", search: query, language: "en", type: "item", limit: "7", format: "json",
    })}`;
    const data = (await getJson(url)) as { search?: SearchHit[] };
    const id = pickEntity(data.search ?? [], brand, model);
    if (id) return id;
  }
  return null;
}

async function imageFile(entityId: string): Promise<string | null> {
  const url = `https://www.wikidata.org/w/api.php?${new URLSearchParams({
    action: "wbgetentities", ids: entityId, props: "claims", format: "json",
  })}`;
  const data = (await getJson(url)) as {
    entities?: Record<string, { claims?: { P18?: Array<{ mainsnak?: { datavalue?: { value?: unknown } } }> } }>;
  };
  const value = data.entities?.[entityId]?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
  return typeof value === "string" ? value : null;
}

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

async function commonsPhoto(file: string): Promise<DevicePhoto | null> {
  const url = `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
    action: "query", titles: `File:${file}`, prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: "400",
    iiextmetadatafilter: "Artist|LicenseShortName", format: "json",
  })}`;
  const data = (await getJson(url)) as {
    query?: { pages?: Record<string, { imageinfo?: Array<{ thumburl?: string; descriptionurl?: string; extmetadata?: Record<string, { value?: string }> }> }> };
  };
  const info = Object.values(data.query?.pages ?? {})[0]?.imageinfo?.[0];
  if (!info?.thumburl || !info.descriptionurl) return null;
  const thumb = new URL(info.thumburl);
  // Only Wikimedia image hosts: the CSP allows exactly these.
  if (thumb.protocol !== "https:" || !/^(upload|thumb)\.wikimedia\.org$/.test(thumb.hostname)) return null;
  const artist = stripTags(info.extmetadata?.Artist?.value ?? "").slice(0, 80);
  const licence = stripTags(info.extmetadata?.LicenseShortName?.value ?? "");
  return { url: thumb.href, sourceUrl: info.descriptionurl, credit: [artist, licence].filter(Boolean).join(", ") };
}

/** A photo of this exact model, or null. Never throws: the check result must not depend on Wikimedia. */
export async function findDevicePhoto(brand: string, model: string): Promise<DevicePhoto | null> {
  const key = norm(`${brand} ${model}`);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.photo;
  let photo: DevicePhoto | null = null;
  try {
    const id = await searchEntity(brand, model);
    const file = id ? await imageFile(id) : null;
    photo = file ? await commonsPhoto(file) : null;
  } catch (err) {
    console.error("[device-photo] lookup failed:", key, err instanceof Error ? err.message : err);
    return null; // not cached: a Wikimedia hiccup should not hide the photo for a week
  }
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
  cache.set(key, { at: Date.now(), photo });
  return photo;
}

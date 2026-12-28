"use client";

import { useEffect, useState } from "react";
import { ImageUp, Store } from "lucide-react";
import { errorText } from "@/components/ui";
import { BASE_PATH } from "@/lib/base-path";

const SIDE = 256;

/** Any picture the browser can open, fitted into a transparent square. */
async function toSquarePng(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const scale = Math.min(SIDE / image.width, SIDE / image.height);
  const [w, h] = [image.width * scale, image.height * scale];
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.imageSmoothingQuality = "high";
  context.drawImage(image, (SIDE - w) / 2, (SIDE - h) / 2, w, h);
  image.close();
  return canvas.toDataURL("image/png").split(",")[1];
}

export function LogoSettings({ storeName }: { storeName: string }) {
  const [logo, setLogo] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${BASE_PATH}/api/dashboard/logo`)
      .then(async (res) => (res.ok ? setLogo(((await res.json()) as { logo: string | null }).logo) : setError(await errorText(res))))
      .catch(() => setError("Server bilan aloqa yo'q. Sahifani yangilang."));
  }, []);

  async function save(file: File | null) {
    setIsBusy(true);
    setError("");
    try {
      let png: string | null = null;
      if (file) {
        try {
          png = await toSquarePng(file);
        } catch {
          return setError("Bu rasm ochilmadi. PNG yoki JPG tanlang.");
        }
      }
      const res = await fetch(`${BASE_PATH}/api/dashboard/logo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ png }),
      });
      if (!res.ok) return setError(await errorText(res));
      setLogo(((await res.json()) as { logo: string | null }).logo);
    } catch {
      setError("Server bilan aloqa yo'q. Qayta urinib ko'ring.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="space-y-4 text-sm leading-5 text-muted">
      <p>Nasiyaga olingan telefonda, NasiyaGuard ilovasining tepasida va qulf ekranida do&apos;koningiz nomi va logosi ko&apos;rinadi.</p>
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-line bg-white p-2">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`${BASE_PATH}${logo}`} alt={`${storeName} logosi`} width={64} height={64} className="h-16 w-16 object-contain" />
          ) : (
            <Store aria-hidden className="h-8 w-8 text-slate-400" />
          )}
        </span>
        <div className="space-y-2">
          <p className="font-semibold text-ink">{storeName}</p>
          <div className="flex flex-wrap gap-2">
            <label className={`btn-secondary cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${isBusy ? "pointer-events-none opacity-60" : ""}`}>
              <ImageUp aria-hidden className="h-4 w-4" />
              {logo ? "Logoni almashtirish" : "Logo yuklash"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={isBusy}
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void save(file);
                }}
              />
            </label>
            {logo && (
              <button type="button" disabled={isBusy} onClick={() => void save(null)} className="btn-secondary">
                Olib tashlash
              </button>
            )}
          </div>
        </div>
      </div>
      {error && <p role="alert" className="font-medium text-bad">{error}</p>}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, Megaphone, Trash2, Upload } from "lucide-react";
import type { BannerView } from "@/lib/banners";
import { ADMIN_ITEM, AdminChip, AdminSection, BTN_DANGER_SOFT, BTN_NEUTRAL_SOFT, BTN_PRIMARY } from "./AdminUi";

const MAX_BANNERS = 10;
const MAX_MB = 2;

const UPLOAD_ERRORS: Record<string, string> = {
  BAD_IMAGE: "Faqat PNG, JPG yoki WebP rasm yuklang.",
  TOO_LARGE: `Rasm ${MAX_MB} MB dan oshmasin.`,
  BAD_LINK: "Havola https://… bilan yoki saytdagi yo'l (/report) bilan boshlansin.",
  LIMIT: `Ko'pi bilan ${MAX_BANNERS} ta reklama. Avval bittasini o'chiring.`,
};

const INPUT =
  "min-h-11 w-full rounded-2xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white";

/** Home-screen ads: upload (image + optional title and link), show/hide, reorder, delete. */
export function AdminBannersPanel() {
  const [banners, setBanners] = useState<BannerView[] | null>(null);
  const [title, setTitle] = useState("");
  const [link, setLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/banners", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setBanners(((await res.json()) as { banners: BannerView[] }).banners);
    } catch {
      setError("Reklamalarni yuklab bo'lmadi.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (key: string, request: () => Promise<Response>) => {
    setBusy(key);
    setError(null);
    try {
      const res = await request();
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(UPLOAD_ERRORS[data.error ?? ""] ?? "Amal bajarilmadi. Qayta urinib ko'ring.");
        return false;
      }
      await load();
      return true;
    } catch {
      setError("Tarmoq xatosi. Qayta urinib ko'ring.");
      return false;
    } finally {
      setBusy(null);
    }
  };

  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return setError("Rasm tanlang.");
    if (file.size > MAX_MB * 1024 * 1024) return setError(UPLOAD_ERRORS.TOO_LARGE);
    const body = new FormData();
    body.set("image", file);
    body.set("title", title);
    body.set("linkUrl", link);
    const ok = await run("upload", () => fetch("/api/admin/banners", { method: "POST", body }));
    if (ok) {
      setTitle("");
      setLink("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const patch = (id: string, body: object) =>
    run(id, () => fetch(`/api/admin/banners/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));

  const remove = (b: BannerView) => {
    if (!window.confirm(`"${b.title ?? "Reklama"}" o'chirilsinmi? Bu qaytarib bo'lmaydi.`)) return;
    void run(b.id, () => fetch(`/api/admin/banners/${b.id}`, { method: "DELETE" }));
  };

  const full = (banners?.length ?? 0) >= MAX_BANNERS;

  return (
    <AdminSection
      id="admin-banners-title"
      title="Bosh ekran reklamalari"
      icon={Megaphone}
      chip={banners ? <AdminChip tone="slate">{banners.length} / {MAX_BANNERS}</AdminChip> : undefined}
    >
      <p className="text-xs text-slate-600 dark:text-slate-400">
        Ilovaning bosh ekranidagi "Telefon holatini tekshiring" banneri o'rnida ko'rinadi. Tavsiya: 1200×600 px (2:1), {MAX_MB} MB gacha. Reklama
        bo'lmasa, standart banner chiqadi.
      </p>

      <form onSubmit={upload} className="grid gap-2 rounded-2xl border border-dashed border-slate-300 p-3 sm:grid-cols-2 dark:border-slate-700">
        <label className="sm:col-span-2">
          <span className="mb-1 block text-xs font-semibold text-slate-900 dark:text-slate-200">Rasm *</span>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={full}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-slate-700 file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-slate-100 file:px-4 file:text-sm file:font-semibold file:text-slate-900 dark:text-slate-300 dark:file:bg-slate-800 dark:file:text-slate-100"
          />
        </label>
        <label>
          <span className="mb-1 block text-xs font-semibold text-slate-900 dark:text-slate-200">Sarlavha (ixtiyoriy)</span>
          <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} disabled={full} className={INPUT} />
        </label>
        <label>
          <span className="mb-1 block text-xs font-semibold text-slate-900 dark:text-slate-200">Havola (ixtiyoriy)</span>
          <input
            value={link}
            maxLength={500}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://… yoki /report"
            inputMode="url"
            disabled={full}
            className={INPUT}
          />
        </label>
        <div className="sm:col-span-2">
          <button type="submit" disabled={full || busy === "upload"} className={BTN_PRIMARY}>
            {busy === "upload" ? <Upload aria-hidden className="h-3.5 w-3.5 animate-pulse" /> : <ImagePlus aria-hidden className="h-3.5 w-3.5" />}
            {full ? `${MAX_BANNERS} ta to'ldi` : "Reklama qo'shish"}
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}

      {banners?.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">Hozircha reklama yo'q.</p>}
      {banners && banners.length > 0 && (
        <ul className="space-y-2">
          {banners.map((b, i) => (
            <li key={b.id} className={`${ADMIN_ITEM} flex flex-col gap-3 sm:flex-row sm:items-center ${busy === b.id ? "opacity-60" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/banners/${b.id}/image?v=${b.version}`}
                alt={b.title ?? ""}
                width={240}
                height={120}
                className={`aspect-[2/1] w-full rounded-lg object-cover sm:w-40 ${b.active ? "" : "opacity-40 grayscale"}`}
              />
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-semibold text-slate-900 dark:text-white">{b.title ?? "Sarlavhasiz"}</p>
                <p className="truncate text-slate-600 dark:text-slate-400">{b.linkUrl ?? "Havolasiz"}</p>
                <AdminChip tone={b.active ? "emerald" : "slate"}>{b.active ? "Ko'rinmoqda" : "Yashirilgan"}</AdminChip>
              </div>
              <div className="grid grid-cols-4 gap-2 sm:flex">
                <button type="button" aria-label="Yuqoriga" disabled={i === 0 || busy === b.id} onClick={() => void patch(b.id, { move: "up" })} className={BTN_NEUTRAL_SOFT}>
                  <ArrowUp aria-hidden className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Pastga"
                  disabled={i === banners.length - 1 || busy === b.id}
                  onClick={() => void patch(b.id, { move: "down" })}
                  className={BTN_NEUTRAL_SOFT}
                >
                  <ArrowDown aria-hidden className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={b.active ? "Yashirish" : "Ko'rsatish"}
                  disabled={busy === b.id}
                  onClick={() => void patch(b.id, { active: !b.active })}
                  className={BTN_NEUTRAL_SOFT}
                >
                  {b.active ? <EyeOff aria-hidden className="h-3.5 w-3.5" /> : <Eye aria-hidden className="h-3.5 w-3.5" />}
                </button>
                <button type="button" aria-label="O'chirish" disabled={busy === b.id} onClick={() => remove(b)} className={BTN_DANGER_SOFT}>
                  <Trash2 aria-hidden className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </AdminSection>
  );
}

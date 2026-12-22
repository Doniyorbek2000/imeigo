"use client";

import { useEffect, useState } from "react";
import { Smartphone } from "lucide-react";
import { APP_PLATFORMS, isAppVersion, type AppPlatform, type AppReleases } from "@/lib/app-version";
import { ADMIN_ITEM, AdminChip, AdminSection, BTN_NEUTRAL_SOFT } from "./AdminUi";

const STORE: Record<AppPlatform, string> = { android: "Android · Play Market", ios: "iPhone · App Store" };

const INPUT =
  "min-h-11 w-28 rounded-2xl border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white";

/** After a store release the admin enters its version here; apps older than it ask their users to update. */
export function AdminAppReleasePanel() {
  const [releases, setReleases] = useState<AppReleases | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch("/api/admin/app-release", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<AppReleases>) : Promise.reject(new Error(String(r.status)))))
      .then(setReleases)
      .catch(() => setFailed(true));
  }, []);

  return (
    <AdminSection id="admin-app-release" title="Ilova yangilanishi" icon={Smartphone}>
      <p className="text-xs text-slate-600 dark:text-slate-400">
        Play Market yoki App Store'ga yangi versiya chiqqach, uning raqamini shu yerga yozing (masalan 1.4). Eski versiyadagi
        foydalanuvchilar ilovaga kirganda «Yangi versiya chiqdi» oynasini ko'radi.
      </p>
      {failed && (
        <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-300">
          Sozlamani yuklab bo'lmadi.
        </p>
      )}
      {releases &&
        APP_PLATFORMS.map((p) => <PlatformRow key={p} platform={p} current={releases[p]} onSaved={setReleases} />)}
    </AdminSection>
  );
}

function PlatformRow({
  platform,
  current,
  onSaved,
}: {
  platform: AppPlatform;
  current: AppReleases[AppPlatform];
  onSaved: (r: AppReleases) => void;
}) {
  const [version, setVersion] = useState(current?.version ?? "");
  const [force, setForce] = useState(current?.force ?? false);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const valid = isAppVersion(version.trim());

  const save = async () => {
    setStatus("saving");
    const res = await fetch("/api/admin/app-release", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform, version: version.trim(), force }),
    }).catch(() => null);
    if (!res?.ok) return setStatus("error");
    onSaved((await res.json()) as AppReleases);
    setStatus("saved");
  };

  return (
    <div className={ADMIN_ITEM}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-slate-900 dark:text-white">{STORE[platform]}</span>
        {current ? (
          <AdminChip tone={current.force ? "amber" : "emerald"}>
            {current.version}
            {current.force ? " · majburiy" : ""}
          </AdminChip>
        ) : (
          <AdminChip tone="slate">o'rnatilmagan</AdminChip>
        )}
        {current && !current.storeUrl && <AdminChip tone="rose">APP_STORE_URL sozlanmagan: oyna chiqmaydi</AdminChip>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          Yangi versiya
          <input
            value={version}
            onChange={(e) => {
              setVersion(e.target.value);
              setStatus("idle");
            }}
            inputMode="decimal"
            placeholder="1.4"
            aria-invalid={version !== "" && !valid}
            className={INPUT}
          />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} className="h-4 w-4" />
          Majburiy (yopib bo'lmaydi)
        </label>
        <button type="button" onClick={() => void save()} disabled={!valid || status === "saving"} className={BTN_NEUTRAL_SOFT}>
          Saqlash
        </button>
        <span role="status" className="text-xs font-semibold">
          {status === "saved" && <span className="text-emerald-700 dark:text-emerald-300">Saqlandi</span>}
          {status === "error" && <span className="text-rose-700 dark:text-rose-300">Saqlab bo'lmadi</span>}
        </span>
      </div>
    </div>
  );
}

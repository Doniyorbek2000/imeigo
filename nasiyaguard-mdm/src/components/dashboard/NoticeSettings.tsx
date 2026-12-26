"use client";

import { useState } from "react";
import { errorText } from "@/components/ui";
import { BASE_PATH } from "@/lib/base-path";

export function NoticeSettings({ enabled, onSaved }: { enabled: boolean; onSaved: () => Promise<void> }) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    setIsBusy(true);
    setError("");
    try {
      const res = await fetch(`${BASE_PATH}/api/dashboard/notices`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !enabled }),
      });
      if (!res.ok) return setError(await errorText(res));
      await onSaved();
    } catch {
      setError("Server bilan aloqa yo'q. Qayta urinib ko'ring.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="space-y-4 text-sm leading-5 text-muted">
      <ul className="list-disc space-y-1 pl-5">
        <li>Mijozga: to&apos;lovdan 3 kun va 1 kun oldin, to&apos;lov kuni va kechikkanning ertasiga.</li>
        <li>Sizga: soat 9:00 da bugungi va&apos;dalar, 20:00 da kunlik hisobot.</li>
      </ul>
      <p>Xabarlar Telegram bot va IMEGO ilovasi orqali boradi. Mijoz IMEGO&apos;da shu raqam bilan ro&apos;yxatdan o&apos;tgan bo&apos;lishi kerak.</p>
      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 font-semibold text-ink">
        <input type="checkbox" checked={enabled} disabled={isBusy} onChange={() => void toggle()} className="h-5 w-5 accent-accent" />
        Avtomatik xabarlar yoqilgan
      </label>
      {error && <p role="alert" className="font-medium text-bad">{error}</p>}
    </div>
  );
}

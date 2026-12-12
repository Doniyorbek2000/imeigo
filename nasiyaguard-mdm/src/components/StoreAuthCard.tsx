"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Info, Store } from "lucide-react";
import { AuthCardFrame, LoginForm, type SessionUser } from "@/components/ui";

/** ?sso=… set by /api/auth/sso when the one-account hand-off from the store cabinet could not finish. */
const SSO_NOTICES: Record<string, string> = {
  link: "Bu email bilan NasiyaGuard hisobi allaqachon bor. Uni do'kon hisobingizga bog'lash uchun pastda parol bilan bir marta kiring, so'ng do'kon kabinetidagi \"Nasiya savdo\" tugmasini qayta bosing.",
  expired: "Havola eskirgan. Do'kon kabinetidagi \"Nasiya savdo\" tugmasini qayta bosing.",
  denied: "Bu hisob do'kon hisobi emas.",
  error: "Server xatosi. Birozdan keyin qayta urinib ko'ring.",
};

/**
 * One store role: phone stores and installment stores share one account. New stores register on the
 * main site (/partner); this card signs them in from there, and keeps the password form for existing logins.
 */
export function StoreAuthCard({ onLoggedIn }: { onLoggedIn: (user: SessionUser) => void }) {
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setNotice(SSO_NOTICES[new URLSearchParams(window.location.search).get("sso") ?? ""] ?? "");
  }, []);

  return (
    <AuthCardFrame icon={Store} title="Do'kon kabineti" subtitle="Nasiya savdo (NasiyaGuard)" size="max-w-sm">
      {notice && (
        <p role="status" className="flex gap-2 rounded-2xl bg-accent-soft p-3 text-xs leading-5 text-accent-ink">
          <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          {notice}
        </p>
      )}
      {/* The store cabinet lives on the main site, outside the /mdm base path: plain anchors. */}
      <a href="/partner" className="btn-primary w-full">
        Do&apos;kon hisobi bilan kirish
        <ArrowRight aria-hidden className="h-4 w-4" />
      </a>
      <a href="/partner?mode=register" className="btn-secondary w-full">
        Do&apos;konni ro&apos;yxatdan o&apos;tkazish
      </a>
      <div className="flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" />
        yoki NasiyaGuard login
        <span className="h-px flex-1 bg-line" />
      </div>
      <LoginForm demoAccounts={[["malika@nasiyaguard.uz", "Store123!"], ["baraka@nasiyaguard.uz", "Store123!"]]} onLoggedIn={onLoggedIn} />
      <a href="/login" className="flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="h-4 w-4" />
        Boshqa bo&apos;limni tanlash
      </a>
    </AuthCardFrame>
  );
}

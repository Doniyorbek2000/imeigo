"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Lock, Mail, Send, ShieldAlert } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AuthError, AuthField, PasswordField, SubmitButton, authErrorMessage } from "./AuthFields";
import { ScreenGlow } from "@/components/app/ScreenGlow";

type Props = { onAuthenticated: () => Promise<void> };

// The server request lives 3 minutes; stop polling a little after that.
const APPROVAL_WAIT_MS = 3.2 * 60 * 1000;
const POLL_EVERY_MS = 2000;

/** Centered admin sign-in card; same fields and motion as the store sign-in. */
export function AdminLogin({ onAuthenticated }: Props) {
  const { t } = useApp();
  const a = t.auth;
  const [form, setForm] = useState({ email: "", password: "" });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<{ message: string; nonce: number } | null>(null);
  const [isWaitingTelegram, setIsWaitingTelegram] = useState(false);
  const unmounted = useRef(false);
  useEffect(() => () => void (unmounted.current = true), []);
  const fail = (message: string) => setError((prev) => ({ message, nonce: (prev?.nonce ?? 0) + 1 }));

  /** Polls until an admin chat answers the Telegram request; true once the session cookie is set. */
  const waitForTelegram = async (id: string): Promise<boolean> => {
    setIsWaitingTelegram(true);
    try {
      const deadline = Date.now() + APPROVAL_WAIT_MS;
      while (Date.now() < deadline && !unmounted.current) {
        await new Promise((r) => setTimeout(r, POLL_EVERY_MS));
        const res = await fetch("/api/auth/admin-approval", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        }).catch(() => null);
        const json = await res?.json().catch(() => ({}));
        if (!res?.ok || json?.status === "PENDING") continue;
        if (json?.status === "APPROVED") return true;
        fail(json?.status === "DENIED" ? a.adminApprovalDenied : a.adminApprovalExpired);
        return false;
      }
      fail(a.adminApprovalExpired);
      return false;
    } finally {
      setIsWaitingTelegram(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return fail(authErrorMessage(res.status, a));
      setError(null);
      if (json.approvalRequired) {
        if (!(await waitForTelegram(String(json.approvalId)))) return;
      } else if (json.user?.role !== "ADMIN") {
        return fail(a.errNotAdmin);
      }
      await onAuthenticated();
    } catch {
      fail(a.errGeneric);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative isolate flex min-h-[70vh] items-center justify-center px-4 py-10">
      <ScreenGlow />
      {/* Teal-kit card with the gradient hero band on top. */}
      <div className="w-full max-w-md animate-fade-up overflow-hidden rounded-[1.75rem] border border-white bg-white/90 shadow-[0_10px_30px_-12px_rgba(13,148,136,0.25)] dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-none">
        <div className="relative flex items-center gap-3 overflow-hidden bg-gradient-to-br from-teal-500 via-teal-700 to-teal-900 px-6 py-6 text-white sm:px-8">
          <span aria-hidden className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full bg-white/10" />
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/25">
            <ShieldAlert aria-hidden className="h-5 w-5" />
          </div>
          <div className="relative min-w-0">
            <h1 className="font-display text-xl font-extrabold tracking-tight text-white">{a.adminTitle}</h1>
            <p className="text-xs text-white/80">{a.adminSubtitle}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6 sm:p-8">
          {process.env.NODE_ENV !== "production" && (
            <button
              type="button"
              onClick={() => setForm({ email: "admin@imeicheck.uz", password: "Admin123!" })}
              className="flex min-h-11 w-full items-center rounded-2xl border border-dashed border-slate-300 px-3 text-left font-mono text-[11px] text-slate-600 hover:border-teal-400 dark:border-slate-700 dark:text-slate-400"
            >
              admin@imeicheck.uz / Admin123!
            </button>
          )}
          <AuthField
            label={t.partnerPage.email}
            icon={Mail}
            type="email"
            required
            autoComplete="username"
            inputMode="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          />
          <PasswordField
            label={t.partnerPage.password}
            icon={Lock}
            required
            autoComplete="current-password"
            value={form.password}
            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            showLabel={a.showPassword}
            hideLabel={a.hidePassword}
          />
          {isWaitingTelegram && (
            <p role="status" className="flex items-start gap-2 rounded-2xl bg-teal-50 p-3 text-sm text-teal-900 dark:bg-teal-500/15 dark:text-teal-100">
              <Send aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
              {a.adminApprovalWait}
            </p>
          )}
          <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
          <SubmitButton isLoading={isLoading} label={a.adminBtn} loadingLabel={a.submitting} icon={ArrowRight} />
        </form>
      </div>
    </div>
  );
}

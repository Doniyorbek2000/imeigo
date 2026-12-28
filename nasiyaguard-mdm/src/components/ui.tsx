"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2, LogOut, X, type LucideIcon } from "lucide-react";
import { loginLabel } from "@/lib/access-rules";
import { BASE_PATH } from "@/lib/base-path";

export type SessionUser = { userId: string; email: string; role: string; storeId: string | null };
export type Notice = { tone: "ok" | "error"; text: string } | null;

/** Reads `{ error }` from a failed JSON response, falling back to the HTTP status. */
export async function errorText(res: Response): Promise<string> {
  const d = (await res.json().catch(() => ({}))) as { error?: string };
  return d.error ?? `Xatolik yuz berdi (HTTP ${res.status})`;
}

export function NoticeBar({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  if (!notice) return null;
  const isOk = notice.tone === "ok";
  const Icon = isOk ? CheckCircle2 : AlertCircle;
  return (
    <div
      role={isOk ? "status" : "alert"}
      className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
        isOk ? "border-ok/30 bg-ok-soft text-ok-ink" : "border-bad/30 bg-bad-soft text-bad-ink"
      }`}
    >
      <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="flex-1 leading-5">{notice.text}</p>
      <button type="button" onClick={onClose} aria-label="Xabarni yopish" className="icon-btn -my-2.5 -mr-2 text-current hover:bg-transparent hover:text-current hover:opacity-80">
        <X aria-hidden className="h-4 w-4" />
      </button>
    </div>
  );
}

/** Accessible dialog: Escape and backdrop close it (not the backdrop of a form: a stray tap would lose what was typed), focus moves in on open and back on close. */
export function Modal({ title, icon: Icon, onClose, children, size = "max-w-lg" }: {
  title: string;
  icon?: LucideIcon;
  onClose: () => void;
  children: React.ReactNode;
  size?: string;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const first = panelRef.current?.querySelector<HTMLElement>("input, select, textarea, button:not([data-close])");
    (first ?? panelRef.current)?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && !panelRef.current?.querySelector("form") && onClose()}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`card w-full ${size} max-h-[90vh] space-y-5 overflow-y-auto rounded-3xl shadow-2xl`}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="flex items-center gap-3 font-display text-lg font-extrabold text-ink">
            {Icon && (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-700 text-white shadow-sm">
                <Icon aria-hidden className="h-5 w-5" />
              </span>
            )}
            {title}
          </h2>
          <button type="button" data-close onClick={onClose} aria-label="Yopish" className="icon-btn">
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Brand mark from the kit sidebar: white tile with the MDM logo, product name, small caption. */
export function BrandMark({ caption }: { caption: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white p-1 shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element -- static brand PNG under the /mdm base path */}
        <img src={`${BASE_PATH}/brand/mdm-192.png`} alt="" width={36} height={36} className="h-9 w-9 object-contain" />
      </span>
      <span className="min-w-0">
        <span className="block truncate font-display text-base font-extrabold leading-6 text-white">NasiyaGuard MDM</span>
        <span className="block truncate text-xs text-white/80">{caption}</span>
      </span>
    </div>
  );
}

/** Compact teal top bar; the panels show it below lg, where the sidebar is hidden. */
export function AppHeader({ subtitle, email, onLogout, className = "" }: {
  subtitle: string;
  email: string;
  onLogout: () => void;
  className?: string;
}) {
  return (
    <header className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-b-[1.75rem] bg-gradient-to-br from-teal-500 via-teal-700 to-teal-900 px-4 pb-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] text-white shadow-[0_10px_30px_-12px_rgba(13,148,136,0.45)] sm:px-6 ${className}`}>
      <BrandMark caption={subtitle} />
      <div className="flex min-w-0 items-center gap-2">
        <span className="hidden truncate text-sm text-white/80 sm:inline">{email}</span>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-white/90 transition-colors hover:bg-white/10 hover:text-white"
        >
          <LogOut aria-hidden className="h-4 w-4" />
          Chiqish
        </button>
      </div>
    </header>
  );
}

export function FullScreenLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-muted" role="status">
      <Loader2 aria-hidden className="h-5 w-5 animate-spin" />
      Yuklanmoqda...
    </div>
  );
}

export async function logout() {
  await fetch(`${BASE_PATH}/api/auth/logout`, { method: "POST" }).catch(() => undefined);
}

/** Shown when a signed-in user opens the other role's panel. */
export function WrongRole({ email, need, otherHref, otherLabel, onLogout }: {
  email: string;
  need: string;
  otherHref: string;
  otherLabel: string;
  onLogout: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="card w-full max-w-sm space-y-4 rounded-3xl p-8 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warn-soft text-warn-ink">
          <AlertCircle aria-hidden className="h-6 w-6" />
        </span>
        <h1 className="text-xl font-bold text-ink">Bu panel siz uchun emas</h1>
        <p className="text-sm leading-5 text-muted">
          <span className="font-semibold text-ink">{loginLabel(email)}</span> hisobi bilan kirgansiz. Bu sahifa uchun {need} hisobi kerak.
        </p>
        <div className="flex flex-col gap-2">
          <Link href={otherHref} className="btn-primary">{otherLabel}</Link>
          <button type="button" onClick={onLogout} className="btn-secondary">
            <LogOut aria-hidden className="h-4 w-4" />
            Chiqib, boshqa hisob bilan kirish
          </button>
        </div>
      </div>
    </div>
  );
}

type AuthResult = { user: SessionUser } | { error: string } | { approvalId: string };

/** POSTs a JSON form to an auth endpoint; returns the signed-in user, a pending Telegram approval, or a readable error. */
export async function postAuth(path: string, body: unknown): Promise<AuthResult> {
  try {
    const res = await fetch(`${BASE_PATH}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; user?: SessionUser; approvalId?: string };
    if (d.ok && d.user) return { user: d.user };
    if (res.status === 202 && d.approvalId) return { approvalId: d.approvalId };
    return { error: d.error ?? `Xatolik yuz berdi (HTTP ${res.status})` };
  } catch {
    return { error: "Server bilan aloqa yo'q. Internetni tekshirib, qayta urinib ko'ring." };
  }
}

// The server request lives 3 minutes; stop polling a little after that.
const APPROVAL_WAIT_MS = 3.2 * 60 * 1000;
const POLL_EVERY_MS = 2000;

/** Polls until an admin Telegram chat answers the super admin sign-in request. */
async function waitForTelegram(approvalId: string, isCancelled: () => boolean): Promise<{ user: SessionUser } | { error: string }> {
  const deadline = Date.now() + APPROVAL_WAIT_MS;
  while (Date.now() < deadline && !isCancelled()) {
    await new Promise((r) => setTimeout(r, POLL_EVERY_MS));
    const res = await fetch(`${BASE_PATH}/api/auth/login-approval`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: approvalId }),
    }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as { status?: string; user?: SessionUser } | undefined;
    if (!res?.ok || !d || d.status === "PENDING") continue;
    if (d.status === "APPROVED" && d.user) return { user: d.user };
    return { error: d.status === "DENIED" ? "Kirish Telegramda rad etildi." : "Tasdiqlash vaqti tugadi. Qaytadan kiring." };
  }
  return { error: "Tasdiqlash vaqti tugadi. Qaytadan kiring." };
}

/** Card frame shared by the sign-in screens: MDM logo, title, subtitle, then the form. */
export function AuthCardFrame({ title, subtitle, children, size = "max-w-sm" }: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  size?: string;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className={`card w-full ${size} space-y-6 rounded-3xl p-6 shadow-xl sm:p-8`}>
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- static brand PNG under the /mdm base path */}
          <img src={`${BASE_PATH}/brand/mdm-192.png`} alt="" width={96} height={96} className="mx-auto mb-3 h-24 w-24 rounded-3xl shadow-sm" />
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">{title}</h1>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

export function LoginCard({ title, subtitle, demoAccounts, onLoggedIn }: {
  title: string;
  subtitle: string;
  demoAccounts: Array<[string, string]>;
  onLoggedIn: (user: SessionUser) => void;
}) {
  return (
    <AuthCardFrame title={title} subtitle={subtitle}>
      <LoginForm demoAccounts={demoAccounts} onLoggedIn={onLoggedIn} />
    </AuthCardFrame>
  );
}

export function LoginForm({ demoAccounts, onLoggedIn }: {
  demoAccounts: Array<[string, string]>;
  onLoggedIn: (user: SessionUser) => void;
}) {
  const emailId = useId();
  const passwordId = useId();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isWaitingTelegram, setIsWaitingTelegram] = useState(false);
  const unmounted = useRef(false);
  useEffect(() => () => void (unmounted.current = true), []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);
    let result = await postAuth("/api/auth/login", form);
    if ("approvalId" in result) {
      setIsWaitingTelegram(true);
      result = await waitForTelegram(result.approvalId, () => unmounted.current);
      setIsWaitingTelegram(false);
    }
    setIsSubmitting(false);
    if ("user" in result) onLoggedIn(result.user);
    else setError(result.error);
  }

  return (
    <>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor={emailId} className="field-label">Login yoki email</label>
            {/* type="text": the super admin login is a bare number, which type="email" would block. */}
            <input
              id={emailId}
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              className="input-field"
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              required
            />
          </div>
          <div>
            <label htmlFor={passwordId} className="field-label">Parol</label>
            <input
              id={passwordId}
              type="password"
              autoComplete="current-password"
              className="input-field"
              value={form.password}
              onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
              required
            />
          </div>
          {isWaitingTelegram && (
            <p role="status" className="rounded-xl bg-surface-2 p-3 text-sm text-ink">
              Telegram botga tasdiqlash so&apos;rovi yuborildi. «Ruxsat berish» tugmasini bosing (3 daqiqa).
            </p>
          )}
          {error && <p role="alert" className="text-sm font-medium text-bad">{error}</p>}
          <button type="submit" disabled={isSubmitting} aria-busy={isSubmitting} className="btn-primary w-full">
            {isSubmitting && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
            Kirish
          </button>
        </form>
        {process.env.NODE_ENV !== "production" && demoAccounts.length > 0 && (
          <div className="space-y-1 rounded-2xl bg-surface-2 p-3 text-xs text-muted">
            <p className="font-semibold">Demo kirish (faqat lokal):</p>
            {demoAccounts.map(([email, password]) => (
              <button
                key={email}
                type="button"
                className="block min-h-11 w-full rounded-lg px-2 text-left font-mono hover:bg-surface hover:text-ink"
                onClick={() => setForm({ email, password })}
              >
                {email}
              </button>
            ))}
          </div>
        )}
    </>
  );
}

export type DeviceStatus = "ACTIVE" | "LOCKED" | "WARNING" | "PAID_OFF";

export const DEVICE_STATUS: Record<DeviceStatus, { label: string; cls: string; text: string }> = {
  ACTIVE: { label: "Faol", cls: "badge-active", text: "text-ok" },
  LOCKED: { label: "Bloklangan", cls: "badge-locked", text: "text-bad" },
  WARNING: { label: "Ogohlantirish", cls: "badge-warning", text: "text-warn" },
  PAID_OFF: { label: "To'langan", cls: "badge-paid", text: "text-muted" },
};

export function StatusBadge({ status }: { status: DeviceStatus }) {
  const s = DEVICE_STATUS[status] ?? { label: status, cls: "badge-paid" };
  return <span className={s.cls}>{s.label}</span>;
}

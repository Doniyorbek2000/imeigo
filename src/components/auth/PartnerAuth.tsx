"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  KeyRound,
  Lock,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  Store,
  User,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ownerRequest, type OwnerErrorKey } from "@/components/owner/api";
import { AuthError, AuthField, PasswordField, SubmitButton, authErrorMessage } from "./AuthFields";
import { ScreenGlow } from "@/components/app/ScreenGlow";

type Mode = "login" | "register";
type Props = { onAuthenticated: () => Promise<void> };

const LEGEND =
  "mb-3 flex w-full items-center gap-2 border-b border-slate-200 pb-2 text-xs font-semibold uppercase tracking-wide " +
  "text-slate-600 dark:border-slate-800 dark:text-slate-400 [&_svg]:text-blue-600 dark:[&_svg]:text-blue-400";

const EMPTY_REGISTER = { storeName: "", name: "", city: "Toshkent", phone: "+998", address: "", password: "", code: "" };

/** Sign-in / store sign-up for installment stores: brand panel + animated tabbed form, fully responsive. */
export function PartnerAuth({ onAuthenticated }: Props) {
  const { t } = useApp();
  const a = t.auth;
  const p = t.partnerPage;
  const m = t.myPhones;
  const [mode, setMode] = useState<Mode>("login");
  const [login, setLogin] = useState({ id: "", password: "" });
  const [reg, setReg] = useState(EMPTY_REGISTER);
  // Sign-up proves the store's phone (its login) with an SMS code; a changed number needs a new code.
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const awaitingCode = codeSentTo !== null && codeSentTo === reg.phone;
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<{ message: string; nonce: number } | null>(null);

  // The /login role chooser links here with ?mode=register.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("mode") === "register") setMode("register");
  }, []);

  const fail = (message: string) => setError((prev) => ({ message, nonce: (prev?.nonce ?? 0) + 1 }));
  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
  };

  const post = async (url: string, body: unknown) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { res, data: await res.json().catch(() => ({})) };
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const id = login.id.trim();
      const { res, data } = await post(
        "/api/auth/login",
        id.includes("@") ? { email: id, password: login.password } : { storePhone: id, password: login.password },
      );
      if (!res.ok) return fail(authErrorMessage(res.status, a));
      if (!data.partnerStore) return fail(a.errNotPartner);
      setError(null);
      await onAuthenticated();
    } catch {
      fail(a.errGeneric);
    } finally {
      setIsLoading(false);
    }
  };

  const failKey = (key: OwnerErrorKey) => fail(m.errors[key] ?? a.errGeneric);

  const sendCode = async () => {
    const err = await ownerRequest("/api/auth/otp", "POST", { phone: reg.phone, purpose: "STORE_REGISTER" });
    if (err) return failKey(err);
    setCodeSentTo(reg.phone);
    setError(null);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      if (!awaitingCode) return await sendCode();
      const err = await ownerRequest("/api/auth/register", "POST", reg);
      if (err) return failKey(err);
      setError(null);
      await onAuthenticated();
    } finally {
      setIsLoading(false);
    }
  };

  const resend = async () => {
    setIsLoading(true);
    await sendCode();
    setIsLoading(false);
  };

  const setRegField = (key: keyof typeof EMPTY_REGISTER) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setReg((r) => ({ ...r, [key]: key === "code" ? e.target.value.replace(/\D/g, "") : e.target.value }));

  const isLogin = mode === "login";

  return (
    <div className="relative isolate mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10 lg:py-14 standalone:pt-[calc(env(safe-area-inset-top)+1rem)]">
      <ScreenGlow />
      {/* Teal-kit sheet: brand panel in the hero gradient, the form on a white card. */}
      <div className="grid overflow-hidden rounded-[1.75rem] border border-white bg-white/90 shadow-[0_10px_30px_-12px_rgba(13,148,136,0.25)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] dark:border-slate-800 dark:bg-slate-900/90">
        <BrandPanel title={a.panelTitle} text={a.panelText} benefits={a.benefits} mdmHint={p.mdmHint} />

        <div className="relative p-4 sm:p-8 lg:p-10">
          <Tabs mode={mode} onChange={switchMode} loginLabel={p.loginTab} registerLabel={p.registerTab} />

          <div key={mode} id={`auth-panel-${mode}`} role="tabpanel" aria-labelledby={`auth-tab-${mode}`} className="animate-fade-up">
            <h1 className="mt-6 font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              {isLogin ? a.loginTitle : a.registerTitle}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {isLogin ? a.loginSubtitle : a.registerSubtitle}
            </p>

            {isLogin ? (
              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                {process.env.NODE_ENV !== "production" && (
                  <button
                    type="button"
                    onClick={() => setLogin({ id: "malika@smartstore.uz", password: "Partner123!" })}
                    className="min-h-11 w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-2 text-left font-mono text-[11px] text-slate-600 transition-colors hover:border-blue-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400"
                  >
                    {p.demoCredentials} malika@smartstore.uz / Partner123!
                  </button>
                )}
                <AuthField
                  label={p.loginId}
                  icon={Phone}
                  required
                  autoComplete="username"
                  inputMode="tel"
                  value={login.id}
                  onChange={(e) => setLogin((l) => ({ ...l, id: e.target.value }))}
                  placeholder="+998 90 123 45 67"
                />
                <PasswordField
                  label={p.password}
                  icon={Lock}
                  required
                  autoComplete="current-password"
                  value={login.password}
                  onChange={(e) => setLogin((l) => ({ ...l, password: e.target.value }))}
                  showLabel={a.showPassword}
                  hideLabel={a.hidePassword}
                />
                <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
                <SubmitButton isLoading={isLoading} label={p.loginBtn} loadingLabel={a.submitting} icon={ArrowRight} />
                <SwitchLine text={a.noAccount} action={p.registerTab} onClick={() => switchMode("register")} />
              </form>
            ) : (
              <form onSubmit={handleRegister} className="mt-6 space-y-6">
                <fieldset className="space-y-4">
                  <legend className={LEGEND}>
                    <Store aria-hidden className="h-3.5 w-3.5" />
                    {a.sectionStore}
                  </legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <AuthField label={p.storeName} icon={Building2} required autoComplete="organization" value={reg.storeName} onChange={setRegField("storeName")} className="sm:col-span-2" />
                    <AuthField label={p.name} icon={User} required autoComplete="name" value={reg.name} onChange={setRegField("name")} className="sm:col-span-2" />
                    <AuthField label={p.city} icon={MapPin} required autoComplete="address-level2" value={reg.city} onChange={setRegField("city")} />
                    <AuthField label={p.address} icon={MapPin} autoComplete="street-address" value={reg.address} onChange={setRegField("address")} />
                  </div>
                </fieldset>

                <fieldset className="space-y-4">
                  <legend className={LEGEND}>
                    <Lock aria-hidden className="h-3.5 w-3.5" />
                    {a.sectionAccount}
                  </legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <AuthField label={p.phone} icon={Phone} type="tel" required autoComplete="tel" inputMode="tel" placeholder="+998 90 123 45 67" value={reg.phone} onChange={setRegField("phone")} />
                    <PasswordField
                      label={p.password}
                      icon={Lock}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={reg.password}
                      onChange={setRegField("password")}
                      hint={a.passwordHint}
                      showLabel={a.showPassword}
                      hideLabel={a.hidePassword}
                    />
                  </div>
                  {awaitingCode && (
                    <>
                      <p role="status" className="flex gap-2 rounded-2xl bg-blue-50 px-4 py-3 text-sm leading-5 text-blue-900 dark:bg-blue-500/10 dark:text-blue-100">
                        <MessageSquare aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                        {m.codeSent.replace("{phone}", codeSentTo ?? "")}
                      </p>
                      <AuthField
                        label={m.codeLabel}
                        icon={KeyRound}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="\d{4}"
                        maxLength={4}
                        required
                        value={reg.code}
                        onChange={setRegField("code")}
                        className="[&_input]:border-blue-600 [&_input]:font-mono [&_input]:text-lg [&_input]:font-semibold [&_input]:tracking-[0.5em] [&_input]:tabular-nums dark:[&_input]:border-blue-400"
                      />
                      <div className="-mt-2 flex justify-end">
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => void resend()}
                          className="inline-flex min-h-11 items-center rounded-lg px-1 text-sm font-semibold text-blue-700 underline-offset-4 hover:underline disabled:opacity-60 dark:text-blue-400"
                        >
                          {m.resendCode}
                        </button>
                      </div>
                    </>
                  )}
                </fieldset>

                <p className="flex gap-2 rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50 to-emerald-50/60 p-4 text-xs leading-relaxed text-teal-950 dark:border-teal-500/30 dark:from-teal-500/10 dark:to-emerald-500/5 dark:text-teal-100">
                  <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                  {a.reviewNote}
                </p>
                <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
                <SubmitButton
                  isLoading={isLoading}
                  label={awaitingCode ? p.registerBtn : m.sendCode}
                  loadingLabel={a.submitting}
                  icon={awaitingCode ? ArrowRight : MessageSquare}
                />
                <SwitchLine text={a.haveAccount} action={p.loginTab} onClick={() => switchMode("login")} />
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

type TabsProps = { mode: Mode; onChange: (m: Mode) => void; loginLabel: string; registerLabel: string };

/** Segmented control with a sliding pill; arrow keys move between the two tabs. */
function Tabs({ mode, onChange, loginLabel, registerLabel }: TabsProps) {
  const tabs: Array<[Mode, string]> = [["login", loginLabel], ["register", registerLabel]];
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const next = mode === "login" ? "register" : "login";
    onChange(next);
    document.getElementById(`auth-tab-${next}`)?.focus();
  };
  return (
    <div role="tablist" aria-orientation="horizontal" onKeyDown={onKey} className="relative grid grid-cols-2 rounded-2xl bg-slate-100 p-1 dark:bg-slate-950">
      <span
        aria-hidden
        className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-[0.9rem] bg-white shadow-sm transition-transform duration-200 ease-out dark:border-slate-700 dark:bg-slate-800 ${
          mode === "register" ? "translate-x-full" : "translate-x-0"
        }`}
      />
      {tabs.map(([id, label]) => (
        <button
          key={id}
          id={`auth-tab-${id}`}
          type="button"
          role="tab"
          aria-selected={mode === id}
          aria-controls={`auth-panel-${id}`}
          tabIndex={mode === id ? 0 : -1}
          onClick={() => onChange(id)}
          className={`relative z-10 min-h-11 rounded-[0.9rem] text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-teal-600 ${
            mode === id ? "text-teal-800 dark:text-white" : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function SwitchLine({ text, action, onClick }: { text: string; action: string; onClick: () => void }) {
  return (
    <p className="text-center text-sm text-slate-600 dark:text-slate-400">
      {text}{" "}
      <button type="button" onClick={onClick} className="inline-flex min-h-11 items-center font-bold text-teal-700 underline-offset-4 hover:underline dark:text-teal-300">
        {action}
      </button>
    </p>
  );
}

type BrandProps = { title: string; text: string; benefits: string[]; mdmHint: string };

/** Left (top on mobile) panel: the "why", on the app's teal hero gradient. */
function BrandPanel({ title, text, benefits, mdmHint }: BrandProps) {
  return (
    <aside className="relative overflow-hidden bg-gradient-to-br from-teal-500 via-teal-700 to-teal-900 p-4 text-white sm:p-8 lg:p-10">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10" />
      <div className="flex items-center gap-3 lg:block">
        <div aria-hidden className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 lg:h-16 lg:w-16">
          <Store className="h-6 w-6 lg:h-8 lg:w-8" />
          <ShieldCheck className="absolute -bottom-1.5 -right-1.5 h-6 w-6 rounded-full bg-emerald-600 p-1 text-white ring-2 ring-teal-700 lg:h-7 lg:w-7" />
        </div>
        <div className="lg:mt-8">
          <h2 className="font-display text-base font-extrabold leading-snug sm:text-xl lg:text-3xl">{title}</h2>
          <p className="mt-2 hidden text-sm leading-relaxed text-teal-50/90 sm:block lg:text-base">{text}</p>
        </div>
      </div>

      <ul className="mt-8 hidden space-y-3 lg:block">
        {benefits.map((b, i) => (
          <li key={b} className="flex animate-fade-up items-start gap-3 text-sm text-teal-50" style={{ animationDelay: `${150 + i * 90}ms` }}>
            <BadgeCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-emerald-200" />
            {b}
          </li>
        ))}
      </ul>

      {/* MDM is a separate Next app mounted at /mdm, so a plain anchor (not next/link). */}
      <a
        href="/mdm/dashboard"
        className="relative mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/15 px-4 text-xs font-semibold text-white ring-1 ring-white/25 transition-colors duration-150 hover:bg-white/25 focus-visible:outline-white sm:text-sm lg:mt-8"
      >
        {mdmHint}
        <ArrowRight aria-hidden className="h-4 w-4" />
      </a>
    </aside>
  );
}

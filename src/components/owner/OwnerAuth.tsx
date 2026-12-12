"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, AtSign, KeyRound, Lock, Mail, MessageSquare, Phone, User } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AuthError, AuthField, PasswordField, SubmitButton } from "@/components/auth/AuthFields";
import { ownerRequest, type OwnerErrorKey } from "./api";

type Mode = "login" | "register" | "reset";

const linkClass =
  "inline-flex items-center rounded-lg px-1 text-sm font-semibold text-blue-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-60 dark:text-blue-400";

/** Phone + password sign-in; sign-up and password reset prove the number with an SMS code first. */
export function OwnerAuth({ onAuthenticated }: { onAuthenticated: () => Promise<void> }) {
  const { t } = useApp();
  const m = t.myPhones;
  const [mode, setMode] = useState<Mode>("login");
  const [form, setForm] = useState({ login: "", phone: "+998", name: "", email: "", password: "", code: "" });
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<{ message: string; nonce: number } | null>(null);

  // The /login role chooser links here with ?mode=register.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("mode") === "register") setMode("register");
  }, []);

  const needsCode = mode !== "login";
  const awaitingCode = needsCode && codeSentTo === form.phone;

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const switchMode = (next: Mode) => {
    setMode(next);
    setCodeSentTo(null);
    setForm((f) => ({ ...f, code: "" }));
    setError(null);
  };

  const showError = (err: OwnerErrorKey) =>
    setError((prev) => ({ message: m.errors[err] ?? m.errors.GENERIC, nonce: (prev?.nonce ?? 0) + 1 }));

  const sendCode = async () => {
    const err = await ownerRequest("/api/auth/otp", "POST", {
      phone: form.phone,
      purpose: mode === "reset" ? "RESET" : "REGISTER",
      email: mode === "register" ? form.email : undefined,
    });
    if (err) return err;
    setCodeSentTo(form.phone);
    setError(null);
    return null;
  };

  const submit = async (): Promise<OwnerErrorKey | null> => {
    if (mode === "login") {
      const id = form.login.trim();
      return ownerRequest("/api/auth/login", "POST", id.includes("@") ? { email: id, password: form.password } : { phone: id, password: form.password });
    }
    if (!awaitingCode) return sendCode();
    return mode === "register"
      ? ownerRequest("/api/auth/owner-register", "POST", form)
      : ownerRequest("/api/auth/owner-reset", "POST", { phone: form.phone, code: form.code, password: form.password });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    const wasAwaitingCode = awaitingCode;
    const err = await submit();
    setIsLoading(false);
    if (err) return showError(err);
    if (mode === "login" || wasAwaitingCode) await onAuthenticated();
  };

  const resend = async () => {
    setIsLoading(true);
    const err = await sendCode();
    setIsLoading(false);
    if (err) showError(err);
  };

  const submitLabel =
    mode === "login" ? m.loginBtn : !awaitingCode ? m.sendCode : mode === "register" ? m.registerBtn : m.resetBtn;
  // Kit: "SMS kod olish" carries the sms glyph, every other step an arrow.
  const submitIcon = needsCode && !awaitingCode ? MessageSquare : ArrowRight;

  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
      {needsCode && (
        <div className="flex items-center justify-between">
          {mode === "reset" ? (
            <button
              type="button"
              onClick={() => switchMode("login")}
              aria-label={m.backToLogin}
              title={m.backToLogin}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-900 transition hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <ArrowLeft aria-hidden className="h-5 w-5" />
            </button>
          ) : (
            <span />
          )}
          <span className="font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-400">
            {awaitingCode ? 2 : 1} / 2
          </span>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold leading-[30px] tracking-[-0.25px] text-slate-900 dark:text-slate-100">
          {mode === "reset" ? m.resetTitle : m.authTitle}
        </h2>
        <p className="text-sm leading-5 text-slate-600 dark:text-slate-400">{mode === "reset" ? m.resetIntro : m.authIntro}</p>
      </div>

      {mode !== "reset" && (
        <div role="group" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(["login", "register"] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={mode === key}
              onClick={() => switchMode(key)}
              className={`min-h-11 rounded-lg text-sm font-semibold transition duration-150 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                mode === key
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              }`}
            >
              {key === "login" ? m.tabLogin : m.tabRegister}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {mode === "login" ? (
          <AuthField
            label={m.loginIdLabel}
            icon={AtSign}
            hint={m.loginIdHint}
            placeholder="+998 90 123 45 67"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={form.login}
            onChange={set("login")}
          />
        ) : (
          <AuthField
            label={m.phoneLabel}
            icon={Phone}
            hint={m.phoneHint}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            value={form.phone}
            onChange={set("phone")}
            className="[&_input]:font-mono [&_input]:font-semibold [&_input]:tracking-[0.5px] [&_input]:tabular-nums"
          />
        )}
        {mode === "register" && (
          <>
            <AuthField label={m.nameLabel} icon={User} autoComplete="name" required maxLength={80} value={form.name} onChange={set("name")} />
            <AuthField
              label={m.emailLabel}
              icon={Mail}
              hint={m.emailHint}
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              maxLength={254}
              value={form.email}
              onChange={set("email")}
            />
          </>
        )}
        {(mode !== "reset" || awaitingCode) && (
          <PasswordField
            label={mode === "reset" ? m.newPasswordLabel : m.passwordLabel}
            icon={Lock}
            hint={mode === "login" ? undefined : t.auth.passwordHint}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            minLength={6}
            value={form.password}
            onChange={set("password")}
            showLabel={t.auth.showPassword}
            hideLabel={t.auth.hidePassword}
          />
        )}
        {awaitingCode && (
          <>
            <p role="status" className="flex gap-2 rounded-xl bg-blue-50 px-4 py-3 text-sm leading-5 text-blue-900 dark:bg-blue-500/10 dark:text-blue-100">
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
              value={form.code}
              onChange={set("code")}
              className="[&_input]:border-blue-600 [&_input]:font-mono [&_input]:text-lg [&_input]:font-semibold [&_input]:tracking-[0.5em] [&_input]:tabular-nums dark:[&_input]:border-blue-400"
            />
            <div className="-mt-2 flex justify-end">
              <button type="button" disabled={isLoading} onClick={() => void resend()} className={`${linkClass} min-h-11`}>
                {m.resendCode}
              </button>
            </div>
          </>
        )}
        <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
        <SubmitButton isLoading={isLoading} label={submitLabel} loadingLabel={m.loading} icon={submitIcon} />
      </form>

      {mode === "login" && (
        <button type="button" onClick={() => switchMode("reset")} className={`${linkClass} -mt-2 min-h-11 self-center`}>
          {m.forgotLink}
        </button>
      )}
    </section>
  );
}

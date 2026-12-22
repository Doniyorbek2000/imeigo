"use client";

import { useEffect, useState } from "react";
import { Lock, Mail, Phone, Trash2, UserRound } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AuthError, AuthField, PasswordField } from "@/components/auth/AuthFields";
import type { OwnerAccount } from "@/lib/owner";
import { ownerRequest } from "./api";
import { CARD, CTA } from "./styles";

const BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-2xl px-5 text-sm font-bold transition duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-60";
const PRIMARY = CTA;
const SECONDARY = "bg-teal-50 text-teal-900 hover:bg-teal-100 dark:bg-teal-500/15 dark:text-teal-100 dark:hover:bg-teal-500/25";

/** The account's phone, an owner's optional email login with add / change / remove, and account deletion. */
export function AccountCard({ onNotice, onDeleted }: { onNotice: (message: string) => void; onDeleted: () => void }) {
  const { t } = useApp();
  const m = t.myPhones;
  const [account, setAccount] = useState<OwnerAccount | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<{ message: string; nonce: number } | null>(null);

  useEffect(() => {
    fetch("/api/auth/owner-account", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<{ account: OwnerAccount }>) : null))
      .then((data) => setAccount(data?.account ?? null))
      .catch(() => setAccount(null)); // card is optional: the phone list still works without it
  }, []);

  if (!account?.canDelete) return null;

  const save = async (value: string) => {
    setIsSaving(true);
    const err = await ownerRequest("/api/auth/owner-account", "POST", { email: value });
    setIsSaving(false);
    if (err) {
      setError((prev) => ({ message: m.errors[err] ?? m.errors.GENERIC, nonce: (prev?.nonce ?? 0) + 1 }));
      return;
    }
    const email = value.trim().toLowerCase() || null;
    setAccount({ ...account, email });
    setDraft(null);
    setError(null);
    onNotice(email ? m.emailSaved : m.emailRemoved);
  };

  return (
    <section className={`flex flex-col gap-3 p-4 sm:p-5 ${CARD}`}>
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-emerald-700 text-white ring-4 ring-teal-100 dark:ring-teal-500/20">
          <UserRound aria-hidden className="h-6 w-6" />
        </span>
        <h2 className="min-w-0 font-display text-lg font-extrabold leading-6 text-slate-900 dark:text-white">{m.accountTitle}</h2>
      </div>
      <dl className="rounded-2xl bg-slate-50 px-4 text-sm dark:bg-slate-800/60">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 py-2.5">
          <dt className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Phone aria-hidden className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            {m.accountPhone}
          </dt>
          <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">{account.phone}</dd>
        </div>
        {account.isOwner && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-t border-slate-200/80 py-2.5 dark:border-slate-700">
            <dt className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
              <Mail aria-hidden className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              {m.accountEmail}
            </dt>
            <dd
              className={
                account.email
                  ? "break-all text-xs font-semibold text-teal-800 dark:text-teal-300"
                  : "text-xs font-semibold text-slate-600 dark:text-slate-400"
              }
            >
              {account.email ?? m.emailNone}
            </dd>
          </div>
        )}
      </dl>

      {!account.isOwner ? null : draft === null ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDraft(account.email ?? "")}
            className={`${BUTTON} ${PRIMARY}`}
          >
            {account.email ? m.emailChange : m.emailAdd}
          </button>
          {account.email && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void save("")}
              className={`${BUTTON} ${SECONDARY}`}
            >
              {m.emailRemove}
            </button>
          )}
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save(draft);
          }}
        >
          <AuthField
            label={m.accountEmail}
            icon={Mail}
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            maxLength={254}
            required
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={isSaving} className={`${BUTTON} ${PRIMARY}`}>
              {isSaving ? m.loading : m.emailSave}
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
              className={`${BUTTON} ${SECONDARY}`}
            >
              {m.cancel}
            </button>
          </div>
        </form>
      )}

      <DeleteAccount onDeleted={onDeleted} />
    </section>
  );
}

/** In-app account deletion (App Store 5.1.1(v), Google Play). Asks for the password again before deleting. */
function DeleteAccount({ onDeleted }: { onDeleted: () => void }) {
  const { t } = useApp();
  const m = t.myPhones;
  const [isOpen, setIsOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<{ message: string; nonce: number } | null>(null);

  const submit = async () => {
    setIsDeleting(true);
    const err = await ownerRequest("/api/auth/owner-account", "DELETE", { password });
    setIsDeleting(false);
    if (err) {
      setError((prev) => ({ message: m.errors[err] ?? m.errors.GENERIC, nonce: (prev?.nonce ?? 0) + 1 }));
      return;
    }
    onDeleted();
  };

  if (!isOpen) {
    return (
      <div className="border-t border-slate-200 pt-1 dark:border-slate-800">
        {/* Kit danger row ("Hisobdan chiqish"): label left, glyph right. */}
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl text-sm font-semibold text-rose-700 hover:text-rose-800 focus-visible:outline-2 focus-visible:outline-teal-600 dark:text-rose-400 dark:hover:text-rose-300"
        >
          {m.accDeleteStart}
          <Trash2 aria-hidden className="h-[18px] w-[18px]" />
        </button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-3 rounded-[1.5rem] border border-rose-200 bg-rose-50/80 p-4 dark:border-rose-500/30 dark:bg-rose-500/10"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-red-700 text-white shadow-sm">
          <Trash2 aria-hidden className="h-5 w-5" />
        </span>
        <h3 className="text-base font-bold text-rose-900 dark:text-rose-200">{m.accDeleteTitle}</h3>
      </div>
      <p className="text-sm leading-5 text-rose-900 dark:text-rose-100/90">{m.accDeleteText}</p>
      <PasswordField
        label={m.accDeletePasswordLabel}
        icon={Lock}
        autoComplete="current-password"
        required
        maxLength={200}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        showLabel={t.auth.showPassword}
        hideLabel={t.auth.hidePassword}
      />
      <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={isDeleting || !password}
          className={`${BUTTON} bg-rose-600 text-white hover:bg-rose-700`}
        >
          {isDeleting ? m.loading : m.accDeleteConfirm}
        </button>
        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            setPassword("");
            setError(null);
          }}
          className={`${BUTTON} bg-white text-slate-900 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800`}
        >
          {m.cancel}
        </button>
      </div>
    </form>
  );
}

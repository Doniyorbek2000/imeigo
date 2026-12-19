"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Hash, Phone, Plus, Smartphone, Tag, UserRound, Users } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AuthError, AuthField, SubmitButton } from "@/components/auth/AuthFields";
import { BarcodeScanButton } from "@/components/BarcodeScanButton";
import { ownerRequest } from "./api";
import { TransferPanel } from "./TransferPanel";

const EMPTY = { imei: "", imei2: "", serialNumber: "", label: "", holderName: "", holderPhone: "", backupPhone: "" };
const digitsOnly = (v: string) => v.replace(/[^\d\s-]/g, "");
// Kit: IMEI and serial numbers in Red Hat Mono with tabular figures.
const MONO = "[&_input]:font-mono [&_input]:font-semibold [&_input]:tracking-[0.5px] [&_input]:tabular-nums";

/** Saves one phone; the box scanner fills both IMEIs at once. `forOther` adds the holder's name and number. */
export function AddPhoneForm({ onAdded, forOther = false }: { onAdded: () => Promise<void>; forOther?: boolean }) {
  const { t } = useApp();
  const m = t.myPhones;
  const [form, setForm] = useState(EMPTY);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<{ message: string; nonce: number } | null>(null);
  const [wallet, setWallet] = useState<{ price: number; balance: number } | null>(null);
  // Set when the IMEI is saved by another account: the transfer panel replaces the plain error.
  const [transferImei, setTransferImei] = useState<string | null>(null);

  const loadWallet = () =>
    fetch("/api/wallet", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { price?: number; balance?: number } | null) => setWallet(d && typeof d.price === "number" ? { price: d.price, balance: d.balance ?? 0 } : null))
      .catch(() => setWallet(null));

  useEffect(() => {
    void loadWallet();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    const body = forOther ? form : { ...form, holderName: "", holderPhone: "" };
    const err = await ownerRequest("/api/my-phones", "POST", body);
    setIsSaving(false);
    if (err === "OWNED_BY_OTHER") {
      setError(null);
      setTransferImei(form.imei.replace(/\D/g, ""));
      return;
    }
    if (err) {
      setError((prev) => ({ message: m.errors[err] ?? m.errors.GENERIC, nonce: (prev?.nonce ?? 0) + 1 }));
      return;
    }
    setError(null);
    setForm(EMPTY);
    void loadWallet();
    await onAdded();
  };

  return (
    <section
      id={forOther ? "add-other" : undefined}
      aria-labelledby={forOther ? "add-other-title" : "add-phone-title"}
      className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={forOther ? "add-other-title" : "add-phone-title"} className="flex items-center gap-3 text-lg font-semibold leading-6 text-slate-900 dark:text-slate-100">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
            {forOther ? <Users aria-hidden className="h-5 w-5" /> : <Plus aria-hidden className="h-5 w-5" />}
          </span>
          {forOther ? m.addOtherTitle : m.addTitle}
        </h2>
        <BarcodeScanButton
          onDetected={(imeis) => {
            setTransferImei(null);
            setForm((f) => ({ ...f, imei: imeis[0] ?? f.imei, imei2: imeis[1] ?? f.imei2 }));
          }}
        />
      </div>

      {forOther && <p className="mt-2 text-sm leading-5 text-slate-600 dark:text-slate-400">{m.addOtherIntro}</p>}

      <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
        {forOther && (
          <>
            <AuthField
              label={m.holderNameLabel}
              icon={UserRound}
              required
              autoComplete="off"
              maxLength={80}
              value={form.holderName}
              onChange={(e) => setForm((f) => ({ ...f, holderName: e.target.value }))}
            />
            <AuthField
              label={m.holderPhoneLabel}
              icon={Phone}
              required
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder="+998 90 123 45 67"
              maxLength={40}
              value={form.holderPhone}
              onChange={(e) => setForm((f) => ({ ...f, holderPhone: e.target.value }))}
            />
          </>
        )}
        <AuthField
          label={m.imeiLabel}
          icon={Smartphone}
          hint={m.imeiHint}
          inputMode="numeric"
          autoComplete="off"
          required
          maxLength={19}
          value={form.imei}
          onChange={(e) => {
            setTransferImei(null);
            setForm((f) => ({ ...f, imei: digitsOnly(e.target.value) }));
          }}
          className={MONO}
        />
        <AuthField
          label={m.imei2Label}
          icon={Smartphone}
          inputMode="numeric"
          autoComplete="off"
          maxLength={19}
          value={form.imei2}
          onChange={(e) => setForm((f) => ({ ...f, imei2: digitsOnly(e.target.value) }))}
          className={MONO}
        />
        <AuthField
          label={m.serialLabel}
          icon={Hash}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={24}
          value={form.serialNumber}
          onChange={(e) => setForm((f) => ({ ...f, serialNumber: e.target.value.toUpperCase() }))}
          className={MONO}
        />
        <AuthField
          label={m.labelLabel}
          icon={Tag}
          placeholder={m.labelPlaceholder}
          maxLength={40}
          value={form.label}
          onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
        />
        <AuthField
          label={m.backupPhoneLabel}
          icon={Phone}
          hint={m.backupPhoneHint}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          required
          placeholder="+998 90 123 45 67"
          maxLength={40}
          value={form.backupPhone}
          onChange={(e) => setForm((f) => ({ ...f, backupPhone: e.target.value }))}
        />
        <div className="space-y-3 sm:col-span-2">
          {wallet && wallet.price > 0 && (
            <p className="text-sm text-slate-700 dark:text-slate-300">
              {m.priceNote.replace("{price}", wallet.price.toLocaleString("ru-RU")).replace("{balance}", wallet.balance.toLocaleString("ru-RU"))}{" "}
              {wallet.balance < wallet.price && (
                <Link href="/wallet" className="native-ios:hidden font-semibold text-blue-700 underline underline-offset-4 dark:text-blue-300">
                  {m.topupLink}
                </Link>
              )}
            </p>
          )}
          <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
          <SubmitButton isLoading={isSaving} label={m.addBtn} loadingLabel={m.loading} icon={Plus} />
        </div>
      </form>
      {transferImei && (
        <div className="mt-4">
          <TransferPanel
            imei={transferImei}
            price={wallet?.price ?? 0}
            onDone={async () => {
              setTransferImei(null);
              setForm(EMPTY);
              void loadWallet();
              await onAdded();
            }}
          />
        </div>
      )}
    </section>
  );
}

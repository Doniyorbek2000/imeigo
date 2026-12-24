"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, ShoppingBag } from "lucide-react";
import { APPLE_TOPUP_IDS, APPLE_TOPUPS } from "@/lib/apple-topups";

/** The slice of @capgo/native-purchases the page uses; the iOS app injects it through the Capacitor bridge. */
interface AppleTx {
  transactionId: string;
  jwsRepresentation?: string;
}
interface NativePurchases {
  getProducts(o: {
    productIdentifiers: string[];
  }): Promise<{ products: { identifier: string; priceString: string }[] }>;
  purchaseProduct(o: {
    productIdentifier: string;
    appAccountToken: string;
    isConsumable: boolean;
    autoAcknowledgePurchases: boolean;
  }): Promise<AppleTx>;
  finishTransaction(o: { transactionId: string }): Promise<void>;
  getUnfinishedTransactions(): Promise<{ transactions: AppleTx[] }>;
}

function plugin(): NativePurchases | null {
  const cap = (
    window as unknown as {
      Capacitor?: { Plugins?: { NativePurchases?: NativePurchases } };
    }
  ).Capacitor;
  return cap?.Plugins?.NativePurchases ?? null;
}

const som = (n: number) => n.toLocaleString("ru-RU").replace(/,/g, " ");

/** Hands a purchase to the server; true once it is credited (or was already), and only then is it finished. */
async function deliver(np: NativePurchases, tx: AppleTx): Promise<boolean> {
  if (!tx.jwsRepresentation) return false;
  const res = await fetch("/api/wallet/apple", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jws: tx.jwsRepresentation }),
  });
  if (!res.ok) return false;
  await np.finishTransaction({ transactionId: tx.transactionId });
  return true;
}

type Labels = {
  title: string;
  hint: string;
  credit: string;
  credited: string;
  failed: string;
  unavailable: string;
  note: string;
};

/** App Store build: wallet top-up packs bought through In-App Purchase (App Review 3.1.1). */
export function AppleTopup({
  accountToken,
  labels,
  onCredited,
  className,
}: {
  accountToken: string;
  labels: Labels;
  onCredited: () => void;
  className: string;
}) {
  const [prices, setPrices] = useState<Record<string, string> | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const recovered = useRef(false);

  useEffect(() => {
    const np = plugin();
    if (!np) return setPrices({});
    np.getProducts({ productIdentifiers: APPLE_TOPUP_IDS })
      .then(({ products }) =>
        setPrices(
          Object.fromEntries(
            products.map((p) => [p.identifier, p.priceString]),
          ),
        ),
      )
      .catch(() => setPrices({}));
    // A purchase paid earlier but not credited (app closed, no network): deliver it now.
    if (recovered.current) return;
    recovered.current = true;
    np.getUnfinishedTransactions()
      .then(async ({ transactions }) => {
        const results = await Promise.all(
          transactions.map((tx) => deliver(np, tx).catch(() => false)),
        );
        if (results.some(Boolean)) onCredited();
      })
      .catch(() => undefined);
  }, [onCredited]);

  const buy = useCallback(
    async (productId: string) => {
      const np = plugin();
      if (!np) return setMessage({ ok: false, text: labels.unavailable });
      setBusyId(productId);
      setMessage(null);
      try {
        const tx = await np.purchaseProduct({
          productIdentifier: productId,
          appAccountToken: accountToken,
          isConsumable: true,
          autoAcknowledgePurchases: false,
        });
        const ok = await deliver(np, tx).catch(() => false);
        setMessage({
          ok,
          text: ok
            ? labels.credited.replace("{amount}", som(APPLE_TOPUPS[productId]))
            : labels.failed,
        });
        if (ok) onCredited();
      } catch (error) {
        // Closing the App Store sheet is not an error worth showing.
        if (
          !/cancel/i.test(
            error instanceof Error ? error.message : String(error),
          )
        )
          setMessage({ ok: false, text: labels.unavailable });
      } finally {
        setBusyId(null);
      }
    },
    [accountToken, labels, onCredited],
  );

  const available = prices ? APPLE_TOPUP_IDS.filter((id) => prices[id]) : [];

  return (
    <section className={`space-y-4 ${className}`}>
      <h2 className="flex items-center gap-3 text-base font-bold text-slate-900 dark:text-white">
        <span
          aria-hidden
          className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-700 text-white shadow-sm"
        >
          <ShoppingBag className="h-5 w-5" />
        </span>
        {labels.title}
      </h2>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        {labels.hint}
      </p>
      {prices === null ? (
        <div
          role="status"
          aria-busy="true"
          className="flex h-24 items-center justify-center"
        >
          <Loader2 aria-hidden className="h-6 w-6 animate-spin text-teal-600" />
        </div>
      ) : available.length === 0 ? (
        <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
          {labels.unavailable}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {available.map((id) => (
            <button
              key={id}
              type="button"
              disabled={busyId !== null}
              onClick={() => void buy(id)}
              className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-teal-100 bg-gradient-to-br from-teal-50 to-emerald-50 px-2 text-center transition-transform active:scale-95 disabled:opacity-60 dark:border-teal-500/30 dark:from-teal-500/15 dark:to-emerald-500/10"
            >
              <span className="font-display text-lg font-extrabold tabular-nums text-teal-900 dark:text-white">
                {busyId === id ? (
                  <Loader2 aria-hidden className="h-5 w-5 animate-spin" />
                ) : (
                  labels.credit.replace("{amount}", som(APPLE_TOPUPS[id]))
                )}
              </span>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {prices?.[id]}
              </span>
            </button>
          ))}
        </div>
      )}
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`flex items-start gap-1.5 text-sm font-semibold ${message.ok ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}
        >
          {message.ok && (
            <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          {message.text}
        </p>
      )}
      <p className="text-xs text-slate-600 dark:text-slate-400">
        {labels.note}
      </p>
    </section>
  );
}

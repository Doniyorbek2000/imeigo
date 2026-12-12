import { CheckCircle2, Loader2 } from "lucide-react";

export function MarkPaidButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-ok/40 bg-ok-soft px-3 text-xs font-semibold text-ok-ink transition-colors hover:border-ok disabled:cursor-wait disabled:opacity-60"
    >
      {busy ? <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 aria-hidden className="h-3.5 w-3.5" />}
      To&apos;landi
    </button>
  );
}

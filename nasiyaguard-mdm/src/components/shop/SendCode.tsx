"use client";

import { useState } from "react";
import { Loader2, MessageSquare } from "lucide-react";
import { postShop } from "./post";

/** Sends the buyer an SMS code; the buyer tells it to the seller, who types it into the form around this button. */
export function SendCode({ body }: { body: Record<string, unknown> }) {
  const [isBusy, setIsBusy] = useState(false);
  const [result, setResult] = useState<{ isOk: boolean; text: string } | null>(null);

  async function send() {
    setIsBusy(true);
    const sent = await postShop(body);
    setResult(sent.error ? { isOk: false, text: sent.error } : { isOk: true, text: `Kod ${String(sent.masked)} raqamiga yuborildi. Xaridordan so'rab kiriting.` });
    setIsBusy(false);
  }

  return (
    <div className="space-y-2">
      <button type="button" onClick={() => void send()} disabled={isBusy} aria-busy={isBusy} className="btn-secondary w-full">
        {isBusy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <MessageSquare aria-hidden className="h-4 w-4" />}
        Xaridorga SMS kod yuborish
      </button>
      {result && <p role={result.isOk ? "status" : "alert"} className={`text-sm font-medium ${result.isOk ? "text-ok" : "text-bad"}`}>{result.text}</p>}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, MessageCircle, Send, UserPlus } from "lucide-react";
import { errorText, Modal, type Notice } from "@/components/ui";
import { PanelSection, SectionMessage } from "@/components/PanelShell";
import { timeAgo } from "@/components/dashboard/model";
import { BASE_PATH } from "@/lib/base-path";
import type { InboxState, OpenThread } from "@/lib/instagram";

type State = InboxState & { isOwner: boolean };
type Thread = State["threads"][number];

const POLL_MS = 15_000;
const OFFLINE = "Server bilan aloqa yo'q. Qayta urinib ko'ring.";
const RESULTS: Record<string, NonNullable<Notice>> = {
  ok: { tone: "ok", text: "Instagram ulandi. Yangi xabarlar shu yerda ko'rinadi." },
  denied: { tone: "error", text: "Instagram'da ruxsat berilmadi." },
  taken: { tone: "error", text: "Bu akkaunt boshqa do'konga ulangan yoki sizda boshqa akkaunt ulangan. Avval uni uzing." },
  none: { tone: "error", text: "Instagram akkaunt tanlanmadi. Biznes yoki kreator akkauntingizni belgilang." },
  many: { tone: "error", text: "Bir nechta akkaunt tanlandi. Qayta ulab, faqat bittasini belgilang." },
  off: { tone: "error", text: "Instagram hali yoqilmagan." },
  error: { tone: "error", text: "Instagram ulanmadi. Qayta urinib ko'ring." },
};

async function post(body: object): Promise<string | null> {
  try {
    const res = await fetch(`${BASE_PATH}/api/instagram`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return res.ok ? null : await errorText(res);
  } catch {
    return OFFLINE;
  }
}

/** Runs now and then every POLL_MS while the page is on screen. */
function usePolling(load: () => Promise<void>) {
  useEffect(() => {
    void load();
    const timer = setInterval(() => document.visibilityState === "visible" && void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [load]);
}

/** The store's Instagram Direct. Hidden until the platform has its Meta app. */
export function InstagramPanel({ onNotice, onLead }: { onNotice: (notice: Notice) => void; onLead: (name: string) => void }) {
  const [state, setState] = useState<State | null>(null);
  const [open, setOpen] = useState<Thread | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${BASE_PATH}/api/instagram`);
      if (res.ok) setState((await res.json()) as State);
    } catch {
      // Offline: the next poll loads it.
    }
  }, []);
  usePolling(load);

  useEffect(() => {
    const url = new URL(window.location.href);
    const result = RESULTS[url.searchParams.get("instagram") ?? ""];
    if (!result) return;
    onNotice(result);
    url.searchParams.delete("instagram");
    window.history.replaceState(null, "", url);
  }, [onNotice]);

  if (!state?.isConfigured) return null;
  const { account, threads, isOwner } = state;

  async function disconnect() {
    if (!confirm("Instagram uzilsinmi? Paneldagi barcha yozishmalar o'chiriladi, Instagram'ning o'zida ular qoladi.")) return;
    const failed = await post({ action: "disconnect" });
    onNotice(failed ? { tone: "error", text: failed } : { tone: "ok", text: "Instagram uzildi." });
    await load();
  }

  return (
    <PanelSection
      id="instagram" title={account ? `Instagram: ${account.username}` : "Instagram"} icon={MessageCircle}
      action={isOwner && account && <button type="button" onClick={() => void disconnect()} className="btn-secondary px-3 text-xs">Uzish</button>}
    >
      {!account || account.isBroken ? (
        <div className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm leading-5 text-muted">
          <p className="min-w-0 flex-1 basis-60">{account ? "Instagram ulanishi uzilgan. Akkauntni qayta ulang, yozishmalar saqlanib qoladi." : "Mijozlar yozgan xabarlarga shu yerdan javob bering. Instagram akkauntingiz biznes yoki kreator turida bo'lsin."}</p>
          {isOwner ? <a href={`${BASE_PATH}/api/instagram/connect`} className="btn-primary">Instagram&apos;ni ulash</a> : <p>Uni do&apos;kon egasi ulaydi.</p>}
        </div>
      ) : threads.length === 0 ? (
        <SectionMessage>Hali xabar yo&apos;q. Ulangandan keyin kelgan xabarlar ko&apos;rinadi.</SectionMessage>
      ) : null}
      {threads.length > 0 && (
        <ul className="max-h-96 divide-y divide-line overflow-y-auto">
          {threads.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => setOpen(t)} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left text-sm transition-colors hover:bg-surface-2">
                <span className="min-w-0">
                  <span className="block font-semibold text-ink">{t.name}{t.username && <span className="font-normal text-muted"> @{t.username}</span>}</span>
                  <span className="block truncate text-muted">{t.lastText}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1 text-xs text-muted">
                  {timeAgo(t.lastAt)}
                  {t.unread > 0 && <span className="badge-locked">{t.unread} ta yangi</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && <ThreadDialog thread={open} onLead={() => { setOpen(null); onLead(open.name); }} onClose={() => { setOpen(null); void load(); }} />}
    </PanelSection>
  );
}

function ThreadDialog({ thread, onLead, onClose }: { thread: Thread; onLead: () => void; onClose: () => void }) {
  const [data, setData] = useState<OpenThread | null>(null);
  const [text, setText] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLUListElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${BASE_PATH}/api/instagram?thread=${encodeURIComponent(thread.id)}`);
      if (res.ok) setData((await res.json()) as OpenThread);
      else setError(await errorText(res));
    } catch {
      setError(OFFLINE);
    }
  }, [thread.id]);
  usePolling(load);

  const lastId = data?.messages.at(-1)?.id;
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [lastId]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setError("");
    const failed = await post({ action: "reply", threadId: thread.id, text });
    if (failed) setError(failed);
    else {
      setText("");
      await load();
    }
    setIsBusy(false);
  }

  return (
    <Modal title={thread.name} icon={MessageCircle} onClose={onClose}>
      {!data ? (
        !error && <SectionMessage isLoading>Yuklanmoqda...</SectionMessage>
      ) : (
        <ul ref={listRef} tabIndex={0} aria-label="Xabarlar" className="flex max-h-[45vh] flex-col gap-2 overflow-y-auto rounded-2xl bg-surface-2 p-3 text-sm">
          {data.messages.map((m) => (
            <li key={m.id} className={`max-w-[85%] rounded-2xl px-3 py-2 ${m.isOut ? "self-end bg-accent text-white" : "self-start bg-surface text-ink"}`}>
              <span className="sr-only">{m.isOut ? "Siz: " : "Mijoz: "}</span>
              <span className="whitespace-pre-wrap break-words">{m.text}</span>
              <span className={`block text-[11px] ${m.isOut ? "text-white/80" : "text-muted"}`}>{timeAgo(m.createdAt)}{m.author && `, ${m.author}`}</span>
            </li>
          ))}
        </ul>
      )}
      {data && !data.canReply && (
        <p role="status" className="rounded-2xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm leading-5 text-warn-ink">
          Mijoz yozganiga 24 soatdan oshgan. Instagram bu yerdan javobga ruxsat bermaydi, Instagram ilovasida yozing.
        </p>
      )}
      {data?.canReply && (
        <form onSubmit={send} className="flex items-end gap-2">
          <div className="flex-1">
            <label htmlFor="ig-reply" className="field-label">Javob</label>
            <textarea id="ig-reply" rows={2} required maxLength={1000} className="input-field resize-y" value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <button type="submit" disabled={isBusy} aria-busy={isBusy} aria-label="Yuborish" className="btn-primary">
            {isBusy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Send aria-hidden className="h-4 w-4" />}
          </button>
        </form>
      )}
      {error && <p role="alert" className="text-sm font-medium text-bad">{error}</p>}
      <button type="button" onClick={onLead} className="btn-secondary w-full"><UserPlus aria-hidden className="h-4 w-4" />Murojaatlarga qo&apos;shish</button>
    </Modal>
  );
}

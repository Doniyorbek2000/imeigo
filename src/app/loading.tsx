/**
 * Shown the moment a link is tapped, while the server renders the next page: every page is dynamic (per-request
 * CSP nonce), so without this boundary the old screen stayed frozen for a network round trip with no feedback.
 */
export default function Loading() {
  const card = "rounded-[1.75rem] bg-slate-200/70 dark:bg-slate-800/70";
  return (
    <div
      role="status"
      aria-busy="true"
      className="mx-auto max-w-md animate-pulse space-y-4 px-4 pb-6 pt-4 standalone:pt-[calc(env(safe-area-inset-top)+1rem)] sm:py-8"
    >
      <div className="h-9 w-40 rounded-full bg-slate-200/70 dark:bg-slate-800/70" />
      <div className={`h-36 ${card}`} />
      <div className={`h-24 ${card}`} />
      <div className={`h-24 ${card}`} />
    </div>
  );
}

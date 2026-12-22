import { BRAND_LOGO_SRC } from "@/lib/brand-mark";

/** The IMEGO logo as decoration (home hero, profile card, empty states); size it with className. */
export function ShieldBadge({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static brand PNG, sized by the caller
    <img src={BRAND_LOGO_SRC} alt="" aria-hidden width={512} height={512} decoding="async" className={`object-contain ${className ?? ""}`} />
  );
}

import Link from "next/link";
import { Activity, CreditCard, Lock, ShieldCheck, Store, Zap } from "lucide-react";

const FEATURES = [
  { icon: Lock, title: "Masofadan bloklash", desc: "Muddati o'tgan nasiyalarda qurilmani bir tugma bilan bloklang" },
  { icon: CreditCard, title: "To'lov integratsiyasi", desc: "Click/Payme to'lovidan keyin qurilma avtomatik ochiladi" },
  { icon: Activity, title: "Real vaqt monitoringi", desc: "Barcha qurilmalar holati, batareyasi va joylashuvi" },
];

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-3xl space-y-8">
        <div className="overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-teal-500 via-teal-700 to-teal-900 p-8 text-white sm:p-10">
          <div className="mb-6 inline-flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent">
              <ShieldCheck aria-hidden className="h-7 w-7" />
            </span>
            <h1 className="text-3xl font-bold tracking-tight">NasiyaGuard MDM</h1>
          </div>
          <p className="max-w-xl text-lg leading-7 text-white/90">
            Nasiyaga sotilgan telefonlarni masofadan boshqarish va himoyalash platformasi
          </p>
          <p className="mt-2 text-sm text-white/80">B2B MDM SaaS — O&apos;zbekiston mobil do&apos;konlari uchun</p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/dashboard" className="btn-primary px-6 text-base">
              <Store aria-hidden className="h-5 w-5" />
              Do&apos;kon paneli
            </Link>
            <Link
              href="/super-admin"
              className="btn-primary bg-white/10 px-6 text-base hover:bg-white/20"
            >
              <Zap aria-hidden className="h-5 w-5" />
              Super Admin panel
            </Link>
          </div>
        </div>

        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <li key={title} className="rounded-2xl border border-line bg-surface p-5">
              <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
                <Icon aria-hidden className="h-5 w-5" />
              </span>
              <h2 className="text-base font-semibold text-ink">{title}</h2>
              <p className="mt-1 text-sm leading-5 text-muted">{desc}</p>
            </li>
          ))}
        </ul>

        {process.env.NODE_ENV !== "production" && (
          <div className="space-y-2 rounded-2xl border border-line bg-surface p-5 text-sm">
            <p className="font-semibold text-muted">Demo kirish ma&apos;lumotlari (faqat lokal):</p>
            <div className="space-y-1 font-mono text-xs text-ink">
              <p><span className="font-semibold text-accent-ink">Super Admin:</span> superadmin@nasiyaguard.uz / SuperAdmin123!</p>
              <p><span className="font-semibold text-ok">Do&apos;kon admin 1:</span> malika@nasiyaguard.uz / Store123!</p>
              <p><span className="font-semibold text-ok">Do&apos;kon admin 2:</span> baraka@nasiyaguard.uz / Store123!</p>
            </div>
          </div>
        )}

        <p className="text-center text-xs text-muted">© 2026 NasiyaGuard MDM — nasiya telefonlar uchun masofaviy boshqaruv.</p>
      </div>
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { SearchX } from "lucide-react";

export const metadata: Metadata = {
  title: "Sahifa topilmadi",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
      <SearchX aria-hidden className="h-12 w-12 text-slate-400" />
      <h1 className="mt-4 text-2xl font-extrabold text-slate-900 dark:text-white">Sahifa topilmadi</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        Bu manzil mavjud emas yoki ko&apos;chirilgan. Telefon IMEI raqamini bosh sahifada tekshirishingiz mumkin.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-5 text-sm font-bold text-white transition-colors hover:bg-blue-700"
      >
        IMEI tekshirish
      </Link>
    </div>
  );
}

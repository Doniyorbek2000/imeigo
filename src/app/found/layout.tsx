import type { Metadata } from "next";

const TITLE = "Telefon topib oldingizmi? Egasiga xabar bering";
const DESCRIPTION =
  "Topilgan telefonning IMEI raqamini kiriting: telefon yo'qolgan deb belgilangan bo'lsa, egasining raqami shu yerda chiqadi: qo'ng'iroq qilib, telefonni qaytaring.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/found" },
  openGraph: { url: "/found", title: TITLE, description: DESCRIPTION },
  twitter: { title: TITLE, description: DESCRIPTION },
};

export default function FoundLayout({ children }: { children: React.ReactNode }) {
  return children;
}

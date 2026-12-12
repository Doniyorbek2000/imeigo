import type { Metadata } from "next";

const TITLE = "Zero-PII IMEI tekshiruv API — nasiya platformalari uchun";
const DESCRIPTION =
  "Qurilma faol nasiyada ekanini mijozning shaxsiy ma'lumotini ochmasdan tekshiring: API kalit bilan ishlaydigan Zero-PII REST API, javobda F.I.Sh., telefon yoki qarz summasi yo'q.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/b2b" },
  openGraph: { url: "/b2b", title: TITLE, description: DESCRIPTION },
  twitter: { title: TITLE, description: DESCRIPTION },
};

export default function B2bLayout({ children }: { children: React.ReactNode }) {
  return children;
}

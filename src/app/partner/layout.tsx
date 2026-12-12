import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Nasiya do'konlari uchun kabinet",
  description: "Nasiyaga sotilgan telefonlarni IMEI bazasiga kiritish va boshqarish uchun do'kon kabineti.",
  alternates: { canonical: "/partner" },
  robots: { index: false, follow: true },
};

export default function PartnerLayout({ children }: { children: React.ReactNode }) {
  return children;
}

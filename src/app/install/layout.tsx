import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ilovani telefonga o'rnatish",
  description: "IMEGO ilovasini telefonga o'rnatish: Android uchun Google Play'dan, iPhone uchun Safari orqali bosh ekranga qo'shish. Bosqichma-bosqich ko'rsatma.",
  alternates: { canonical: "/install" },
};

export default function InstallLayout({ children }: { children: React.ReactNode }) {
  return children;
}

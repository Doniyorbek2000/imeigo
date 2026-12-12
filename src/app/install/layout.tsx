import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ilovani telefonga o'rnatish",
  description: "IMEGO ilovasini Android va iPhone'ga Play Market va App Store'siz, to'g'ridan-to'g'ri saytdan o'rnating.",
  alternates: { canonical: "/install" },
};

export default function InstallLayout({ children }: { children: React.ReactNode }) {
  return children;
}

import type { Metadata } from "next";
import { HistoryScreen } from "@/components/app/HistoryScreen";

export const metadata: Metadata = {
  title: "Tarix",
  alternates: { canonical: "/history" },
  robots: { index: false, follow: false },
};

export default function HistoryPage() {
  return <HistoryScreen />;
}

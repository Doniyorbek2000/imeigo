import type { Metadata } from "next";
import { SettingsScreen } from "@/components/app/SettingsScreen";

export const metadata: Metadata = {
  title: "Sozlamalar",
  alternates: { canonical: "/settings" },
  robots: { index: false, follow: false },
};

export default function SettingsPage() {
  return <SettingsScreen />;
}

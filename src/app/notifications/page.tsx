import type { Metadata } from "next";
import { NotificationsScreen } from "@/components/app/NotificationsScreen";

export const metadata: Metadata = {
  title: "Bildirishnomalar",
  alternates: { canonical: "/notifications" },
  robots: { index: false, follow: false },
};

export default function NotificationsPage() {
  return <NotificationsScreen />;
}

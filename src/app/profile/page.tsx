import type { Metadata } from "next";
import { ProfileScreen } from "@/components/app/ProfileScreen";

export const metadata: Metadata = {
  title: "Profil",
  alternates: { canonical: "/profile" },
  robots: { index: false, follow: false },
};

export default function ProfilePage() {
  return <ProfileScreen />;
}

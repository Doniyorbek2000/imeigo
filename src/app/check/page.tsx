import type { Metadata } from "next";
import { ImeiCheckerClient } from "@/components/ImeiCheckerClient";

// The app's check tab; the same checker is the website's home page, so "/" stays canonical.
export const metadata: Metadata = {
  title: "IMEI tekshirish",
  alternates: { canonical: "/" },
  robots: { index: false, follow: true },
};

export default function CheckPage() {
  return <ImeiCheckerClient />;
}

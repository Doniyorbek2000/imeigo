import type { Metadata } from "next";
import { WalletScreen } from "@/components/app/WalletScreen";

export const metadata: Metadata = {
  title: "Hamyon",
  alternates: { canonical: "/wallet" },
  robots: { index: false, follow: false },
};

export default function WalletPage() {
  return <WalletScreen />;
}

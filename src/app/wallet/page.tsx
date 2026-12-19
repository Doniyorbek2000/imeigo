import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { WalletScreen } from "@/components/app/WalletScreen";
import { isIosStoreApp } from "@/lib/install-detect";

export const metadata: Metadata = {
  title: "Hamyon",
  alternates: { canonical: "/wallet" },
  robots: { index: false, follow: false },
};

export default async function WalletPage() {
  // App Review 3.1.1: no top-up or promo codes outside In-App Purchase in the App Store build.
  if (isIosStoreApp((await headers()).get("user-agent") ?? "")) redirect("/profile");
  return <WalletScreen />;
}

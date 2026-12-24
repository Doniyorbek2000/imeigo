import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { WalletScreen } from "@/components/app/WalletScreen";
import { hasAppleIap, isIosStoreApp } from "@/lib/install-detect";

export const metadata: Metadata = {
  title: "Hamyon",
  alternates: { canonical: "/wallet" },
  robots: { index: false, follow: false },
};

export default async function WalletPage() {
  // App Review 3.1.1: the App Store build tops up only through In-App Purchase; older builds without it get no wallet.
  const ua = (await headers()).get("user-agent") ?? "";
  if (isIosStoreApp(ua) && !hasAppleIap(ua)) redirect("/profile");
  return <WalletScreen appleIap={hasAppleIap(ua)} />;
}

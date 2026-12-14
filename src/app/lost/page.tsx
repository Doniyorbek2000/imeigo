import type { Metadata } from "next";
import { LostScreen } from "@/components/app/LostScreen";

export const metadata: Metadata = {
  title: "Telefon yo'qoldi yoki o'g'irlandi — SMS-kod bilan belgilash",
  description: "Telefonga biriktirilgan raqamga SMS-kod keladi: kodni kiritib, telefonni IMEGO bazasida darhol yo'qolgan yoki o'g'irlangan deb belgilang.",
  alternates: { canonical: "/lost" },
};

export default function LostPage() {
  return <LostScreen />;
}

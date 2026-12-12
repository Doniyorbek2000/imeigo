import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mening telefonlarim",
  description: "Telefoningiz IMEI raqamlarini saqlang va o'g'irlansa bitta tugma bilan xabar bering.",
  alternates: { canonical: "/my-phones" },
  robots: { index: false, follow: true },
};

export default function MyPhonesLayout({ children }: { children: React.ReactNode }) {
  return children;
}

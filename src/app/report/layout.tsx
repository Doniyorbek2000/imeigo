import type { Metadata } from "next";

const TITLE = "O'g'irlangan yoki yo'qolgan telefon haqida xabar berish";
const DESCRIPTION =
  "Telefoningiz o'g'irlangan yoki yo'qolganmi? IMEI raqamini kiriting: admin tekshirgach, bu telefonni tekshirgan har bir xaridor \"Xavfli\" ogohlantirishini ko'radi.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/report" },
  openGraph: { url: "/report", title: TITLE, description: DESCRIPTION },
  twitter: { title: TITLE, description: DESCRIPTION },
};

export default function ReportLayout({ children }: { children: React.ReactNode }) {
  return children;
}

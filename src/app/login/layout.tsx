import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Kirish va ro'yxatdan o'tish",
  description: "Foydalanuvchi, hamkor do'kon yoki nasiya savdo do'koni sifatida kiring yoki ro'yxatdan o'ting.",
  alternates: { canonical: "/login" },
  robots: { index: false, follow: true },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}

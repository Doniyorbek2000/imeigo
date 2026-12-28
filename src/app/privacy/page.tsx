import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { SITE_NAME } from "@/lib/seo";

// Linked from the Play Store / App Store listings; keep it in step with what the app really collects.
const CONTACT_EMAIL = "victorucbot@gmail.com";
const UPDATED = "2026-12-28";
const OPERATOR_UZ = `"TGROUP" MChJ (STIR 312 963 267), Namangan viloyati, Chust tumani, Bofanda MFY, Xamid Olimjon ko'chasi, 115-uy`;
const OPERATOR_EN = `TGROUP LLC (tax ID 312 963 267, D-U-N-S 319879785), 115 Xamid Olimjon street, Bofanda, Chust, Namangan region, Uzbekistan`;

export const metadata: Metadata = {
  title: "Maxfiylik siyosati / Privacy Policy",
  description: `${SITE_NAME} ilovasi va sayti qanday ma'lumot to'plashi, nima uchun va qanday o'chirish mumkinligi.`,
  alternates: { canonical: "/privacy" },
};

type Section = { title: string; items: string[] };

const UZ: Section[] = [
  {
    title: "Kim javobgar",
    items: [`${SITE_NAME} (imei.temdon.uz va Android/iOS ilovasi) operatori — ${OPERATOR_UZ}. Savollar uchun: ${CONTACT_EMAIL}.`],
  },
  {
    title: "Qanday ma'lumot to'playmiz",
    items: [
      "IMEI tekshiruvi: siz kiritgan IMEI yoki seriya raqami. Ro'yxatdan o'tish shart emas, xaridor haqida shaxsiy ma'lumot so'ralmaydi.",
      "\"Mening telefonlarim\" akkaunti: telefon raqamingiz, ismingiz, parolingiz (faqat xesh ko'rinishida), ixtiyoriy email va siz saqlagan telefonlarning IMEI/seriya raqamlari.",
      "O'g'irlik/yo'qotish xabari: IMEI, holat tavsifi va bog'lanish uchun telefon raqami. Raqamingizni faqat admin ko'radi.",
      "Nasiya do'konlari: do'kon nomi, manzil, telefon, STIR/JSHSHIR, shartnoma raqami va telefon IMEI'lari.",
      "Do'kon panelidagi yozuvlar: xaridor va kafilning ismi, telefoni, to'lov jadvali va shartnomasi. Shartnomani ilovada imzolasangiz, imzo vaqti, IP manzil va qurilma turi dalil sifatida saqlanadi. Bu yozuvlarni o'sha do'kon ko'radi.",
      "Do'konga ariza havolasi: siz yozgan ism, telefon raqami va izoh. Ular faqat o'sha do'konga ko'rinadi.",
      "Do'kon xodimlari: ism, telefon, ish vaqti va oylik hisobi. Ish boshlanganda joylashuv bir marta do'kon joyi bilan solishtiriladi va saqlanmaydi.",
      "Instagram ulangan do'konlar: do'konga yozgan mijozning Instagram ismi, foydalanuvchi nomi va xabarlari. Ular faqat o'sha do'kon javob berishi uchun ko'rsatiladi, reklama uchun ishlatilmaydi va sotilmaydi.",
      "Telefonga biriktirilgan raqamlar: egasining va ixtiyoriy ikkinchi SIM raqami. Ular faqat telefon yo'qolganda SMS-kod yuborish uchun ishlatiladi.",
      "Topilgan telefon xabari: topgan kishining ismi, telefon raqami va xabari. Ular telefon egasiga va adminga ko'rsatiladi.",
      "Hamyon: balans va to'ldirish/yechish tarixi. Payme yoki Click orqali to'lovda karta ma'lumotlari Payme yoki Click'da qoladi, biz ularni ko'rmaymiz va saqlamaymiz.",
      "Texnik ma'lumot: suiiste'molga qarshi so'rovlar sonini cheklash uchun IP manzil (vaqtincha, xotirada), kirish sessiyasi cookie'si, til va mavzu sozlamasi (qurilmangizda).",
    ],
  },
  {
    title: "Kamera",
    items: [
      "Kamera faqat IMEI shtrix-kodini skanerlash uchun, siz \"Skaner\"ni bosganingizda ishlaydi. Tasvir qurilmangizda tahlil qilinadi va serverga yuborilmaydi.",
    ],
  },
  {
    title: "Nima uchun ishlatamiz",
    items: [
      "IMEI bo'yicha nasiya, o'g'irlik va blok holatini ko'rsatish; akkauntingizga kirish; o'g'irlik xabarlarini admin tekshiruvi; SMS orqali tasdiqlash kodlarini yuborish.",
      "Ma'lumotlarni sotmaymiz, reklama uchun ishlatmaymiz va uchinchi shaxslarga bermaymiz. SMS kodlar Eskiz.uz orqali yuboriladi (faqat telefon raqami va kod).",
    ],
  },
  {
    title: "Saqlash va xavfsizlik",
    items: [
      "Barcha ulanishlar HTTPS orqali shifrlangan. Parollar bcrypt xeshi ko'rinishida saqlanadi.",
      "Ma'lumotlar akkauntingiz mavjud ekan saqlanadi. SMS kodlar 5 daqiqa amal qiladi va bir martalik.",
    ],
  },
  {
    title: "Akkauntni o'chirish",
    items: [
      "Ilovada yoki saytda: \"Telefonlarim\" → \"Akkauntni o'chirish\" → parolni kiriting. Akkaunt, saqlangan telefonlar va kirish ma'lumotlari darhol butunlay o'chiriladi.",
      "E'lon qilingan o'g'irlik xabarlari xaridorlarni ogohlantirish uchun muallifsiz saqlanib qoladi.",
      `Ilovaga kira olmasangiz, ${CONTACT_EMAIL} manziliga telefon raqamingizni yozing — 30 kun ichida o'chiramiz.`,
    ],
  },
  {
    title: "Instagram ma'lumotlarini o'chirish",
    items: [
      "Do'kon egasi: panelda \"Mijozlar\" → \"Instagram\" → \"Uzish\". Ulanish kaliti va paneldagi barcha yozishmalar darhol o'chiriladi.",
      `Do'konga Instagram'da yozgan mijoz: ${CONTACT_EMAIL} manziliga Instagram foydalanuvchi nomingizni va do'kon nomini yozing. Yozishmangizni 30 kun ichida o'chiramiz.`,
    ],
  },
  {
    title: "Bolalar",
    items: ["Xizmat 18 yoshdan kattalar uchun mo'ljallangan va bolalardan ataylab ma'lumot to'plamaydi."],
  },
];

const EN: Section[] = [
  {
    title: "Who we are",
    items: [`${SITE_NAME} (imei.temdon.uz and the Android/iOS app) is operated by ${OPERATOR_EN}. Contact: ${CONTACT_EMAIL}.`],
  },
  {
    title: "What we collect",
    items: [
      "IMEI checks: the IMEI or serial number you enter. No account is needed and no buyer personal data is requested.",
      "\"My phones\" account: phone number, name, password (stored only as a hash), optional email, and the IMEI/serial numbers of phones you save.",
      "Theft/loss reports: IMEI, a description and a contact phone number, visible only to our administrators.",
      "Installment stores: store name, address, phone, tax ID, contract number and device IMEIs.",
      "Store panel records: the buyer's and guarantor's name, phone, payment schedule and contract. If you sign a contract in the app, the time, IP address and device type are kept as proof. Only that store sees these records.",
      "Store request form: the name, phone number and note you enter. Only that store sees them.",
      "Store staff: name, phone, working hours and pay. When work starts, the location is compared once with the shop's place and is not stored.",
      "Stores that connect Instagram: the Instagram name, username and messages of customers who write to the store. They are shown only to that store so it can reply, and are never sold or used for advertising.",
      "Numbers linked to a phone: the holder's and an optional second SIM number, used only to send an SMS code when the phone is lost.",
      "Found-phone messages: the finder's name, phone number and message, shown to the phone's owner and our administrators.",
      "Wallet: balance and top-up/charge history. When paying with Payme or Click, card details stay with Payme or Click; we never see or store them.",
      "Technical data: IP address held briefly in memory for rate limiting, a sign-in session cookie, and language/theme preferences stored on your device.",
    ],
  },
  {
    title: "Camera",
    items: [
      "The camera is used only to scan an IMEI barcode when you tap \"Scan\". Frames are processed on your device and are never uploaded.",
    ],
  },
  {
    title: "How we use it",
    items: [
      "To show installment, theft and lock status for an IMEI, sign you in, review theft reports, and send SMS verification codes.",
      "We do not sell your data, use it for advertising, or share it with third parties. SMS codes are delivered through Eskiz.uz (phone number and code only).",
    ],
  },
  {
    title: "Storage and security",
    items: [
      "All traffic is encrypted with HTTPS. Passwords are stored as bcrypt hashes.",
      "Data is kept while your account exists. SMS codes expire after 5 minutes and work only once.",
    ],
  },
  {
    title: "Deleting your account",
    items: [
      "In the app or on the website: \"My phones\" → \"Delete account\" → enter your password. Your account, saved phones and sign-in data are deleted immediately and permanently.",
      "Published theft reports remain without your name so buyers are still warned.",
      `If you cannot sign in, email ${CONTACT_EMAIL} with your phone number and we will delete the account within 30 days.`,
    ],
  },
  {
    title: "Deleting Instagram data",
    items: [
      "Store owner: in the panel open \"Mijozlar\" → \"Instagram\" → \"Uzish\" (disconnect). The access token and every stored conversation are deleted at once.",
      `Customer who wrote to a store on Instagram: email your Instagram username and the store's name to ${CONTACT_EMAIL}. We delete the conversation within 30 days.`,
    ],
  },
  {
    title: "Children",
    items: ["The service is intended for adults (18+) and does not knowingly collect data from children."],
  },
];

function PolicySections({ sections }: { sections: Section[] }) {
  return (
    <div className="space-y-6">
      {sections.map((s) => (
        <section key={s.title}>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{s.title}</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {s.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 standalone:py-5 sm:px-6 sm:py-12">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">
        <ShieldCheck aria-hidden className="h-7 w-7 text-blue-600 dark:text-blue-400" />
        Maxfiylik siyosati
      </h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Yangilangan / Updated: {UPDATED}</p>

      <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <PolicySections sections={UZ} />
      </div>

      <h2 id="en" lang="en" className="mt-10 text-xl font-extrabold text-slate-900 dark:text-white">
        Privacy Policy (English)
      </h2>
      <div lang="en" className="mt-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <PolicySections sections={EN} />
      </div>
    </div>
  );
}

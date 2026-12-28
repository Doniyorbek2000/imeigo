import { tashkentDay } from "./payment-due";

export interface ContractInput {
  number: string;
  date: number;
  store: { name: string; ownerName: string; phone: string; city: string };
  buyer: { name: string; phone: string };
  phone: { model: string; imei: string; imei2?: string | null; serialNumber: string };
  /** Money paid at the counter, on top of the installment sum. */
  downPayment: number;
  debt: number;
  schedule: { dueDate: string; amount: number }[];
  guarantor: { name: string; phone: string } | null;
  autoLockDays: number | null;
  /** False for an iPhone: the contract must not promise a lock or an app that does not exist there. */
  canLock: boolean;
}

const MONEY = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
// Plain spaces: the text is hashed and printed, so it must not depend on ICU's kind of space.
const som = (n: number) => `${MONEY.format(n).replace(/\s/g, " ")} so'm`;
const day = (ms: number) => tashkentDay(ms).split("-").reverse().join(".");

/** The contract as people read and sign it. Passport data is written by hand on the printed copy; we do not store it. */
export function contractText(c: ContractInput): string {
  const lockClause = c.autoLockDays
    ? `To'lov kunidan ${c.autoLockDays} kun o'tib ham to'lov tushmasa, Sotuvchi Telefondan foydalanishni masofadan vaqtincha cheklashi mumkin.`
    : "To'lov kechiksa, Sotuvchi Xaridorni ogohlantirib, Telefondan foydalanishni masofadan vaqtincha cheklashi mumkin.";
  const lines = [
    `MUDDATLI TO'LOV SHARTNOMASI № ${c.number}`,
    `${c.store.city}, ${day(c.date)}`,
    "",
    `Sotuvchi: ${c.store.name}, vakili ${c.store.ownerName}, tel. ${c.store.phone}.`,
    `Xaridor: ${c.buyer.name}, tel. ${c.buyer.phone}.`,
    ...(c.guarantor ? [`Kafil: ${c.guarantor.name}, tel. ${c.guarantor.phone}.`] : []),
    "",
    "1. SHARTNOMA MAZMUNI",
    `1.1. Sotuvchi Xaridorga quyidagi telefonni muddatli to'lov sharti bilan sotadi: ${c.phone.model}, IMEI ${c.phone.imei}${c.phone.imei2 ? `, IMEI 2 ${c.phone.imei2}` : ""}${c.phone.serialNumber ? `, seriya raqami ${c.phone.serialNumber}` : ""} (keyingi o'rinlarda "Telefon").`,
    `1.2. Umumiy narx: ${som(c.downPayment + c.debt)}. Boshlang'ich to'lov: ${som(c.downPayment)}. Bo'lib to'lanadigan summa: ${som(c.debt)}.`,
    "",
    "2. TO'LOV JADVALI",
    ...c.schedule.map((s, i) => `${i + 1}) ${day(Date.parse(s.dueDate))}: ${som(s.amount)}`),
    "2.1. Xaridor qarzni istalgan vaqtda, to'liq yoki qisman, qo'shimcha to'lovsiz muddatidan oldin to'lashi mumkin.",
    "",
    c.canLock ? "3. MULK HUQUQI VA TELEFONNI CHEKLASH" : "3. MULK HUQUQI",
    "3.1. To'liq to'langunga qadar Telefon Sotuvchining mulki bo'lib qoladi. Xaridor uni sotishi, garovga qo'yishi yoki boshqa shaxsga berib yuborishi mumkin emas.",
    ...(c.canLock ? [
      `3.2. ${lockClause} Favqulodda qo'ng'iroqlar cheklanmaydi. To'lov tushgach cheklov olib tashlanadi.`,
      "3.3. Xaridor Telefonga boshqaruv ilovasi o'rnatilishiga va Telefon IMEI raqami IMEGO bazasida \"nasiyada\" deb ko'rinishiga rozi. Ilova xabarlar, rasmlar va fayllarni o'qimaydi. Telefon joylashuvi faqat qarz undirish zarurati bo'lganda so'raladi.",
      "3.4. Qarz to'liq to'langach, cheklovlar olib tashlanadi va Telefon Xaridorning mulkiga o'tadi.",
    ] : [
      "3.2. To'lov kechiksa, Sotuvchi Xaridorni ogohlantiradi va qarzni qonunchilikda belgilangan tartibda undirishi mumkin.",
      "3.3. Xaridor Telefon IMEI raqami IMEGO bazasida \"nasiyada\" deb ko'rinishiga rozi.",
      "3.4. Qarz to'liq to'langach, Telefon Xaridorning mulkiga o'tadi.",
    ]),
    "",
    "4. TARAFLAR MAJBURIYATLARI",
    "4.1. Sotuvchi ishlaydigan Telefonni va uning hujjatlarini topshiradi, har bir to'lovni qayd etadi.",
    "4.2. Xaridor to'lovlarni jadval bo'yicha to'laydi, telefon raqami yoki manzili o'zgarsa, Sotuvchiga xabar beradi.",
    ...(c.guarantor
      ? ["4.3. Xaridor to'lamagan qarz uchun Kafil Sotuvchi oldida Xaridor bilan birga javob beradi. Kafil shartnoma va to'lov jadvali bilan tanishdi."]
      : []),
    "",
    "5. YAKUNIY QOIDALAR",
    "5.1. Nizolar muzokara yo'li bilan, kelishilmasa, O'zbekiston Respublikasi qonunchiligiga muvofiq sudda hal qilinadi.",
    "5.2. Shartnoma imzolangan paytdan kuchga kiradi va majburiyatlar to'liq bajarilguncha amal qiladi.",
  ];
  return lines.join("\n");
}

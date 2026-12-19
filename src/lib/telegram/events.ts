import { InlineKeyboard } from "grammy";
import { moderateImeiRecord, setPartnerVerification, type StoredImeiRecord } from "../store";
import { heldPhoneName } from "../holder-privacy";
import { walletOwner } from "../wallet";
import { som } from "./bot-kit";
import { mdmCall } from "./mdm-client";
import { notifyAdmins, notifyUser } from "./notify";

const ROLE_LABEL: Record<string, string> = { USER: "Foydalanuvchi", PARTNER: "Do'kon", ADMIN: "Admin" };

/**
 * Money moved by a payment provider: a receipt to the account owner and a line to every admin.
 * `amount` is in so'm, negative when the provider reversed a payment. Never throws.
 */
export async function announceWalletPayment(userId: string, amount: number, provider: string, receipt?: string | null): Promise<void> {
  try {
    const owner = await walletOwner(userId);
    if (!owner) return;
    const credit = amount > 0;
    await notifyUser(
      userId,
      credit
        ? `✅ Hamyon to'ldirildi: +${som(amount)} (${provider}).\n💳 Balans: ${som(owner.balance)}.${receipt ? `\n🧾 Chek: ${receipt}` : ""}`
        : `↩️ ${provider} to'lovi bekor qilindi: −${som(-amount)}.\n💳 Balans: ${som(owner.balance)}.`,
      new InlineKeyboard().text("💳 Hamyon", "w:show"),
    );
    await notifyAdmins(
      [
        credit ? `💰 To'lov: +${som(amount)} · ${provider}` : `↩️ Qaytarildi: −${som(-amount)} · ${provider}`,
        `👤 ${owner.name} · ${ROLE_LABEL[owner.role] ?? owner.role}${owner.phone ? ` · 📞 ${owner.phone}` : ""}`,
        `💳 Balansi: ${som(owner.balance)}`,
        receipt ? `🧾 ${receipt}` : null,
      ]
        .filter(Boolean)
        .join("\n"),
    );
  } catch (err) {
    console.error("[telegram-events] wallet payment", err);
  }
}

/**
 * Domain actions that also tell the people concerned on Telegram. The web routes and the bot both call
 * these, so a decision made in either place sends the same messages. Notifications never fail the action.
 */

const STATUS_UZ: Record<string, string> = {
  STOLEN: "O'g'irlangan",
  LOST: "Yo'qolgan",
  INSTALLMENT: "Nasiyada",
  MDM_LOCKED: "MDM blok",
  PAID_OFF: "Kredit yopilgan",
  CLEAN: "Toza",
};

function deviceLine(r: Pick<StoredImeiRecord, "brand" | "model" | "imei">): string {
  return `📱 ${[r.brand, r.model].filter(Boolean).join(" ") || "Telefon"}\nIMEI: ${r.imei}`;
}

/** The device line for a user's own notice: a phone they registered for someone else is named without its IMEI. */
async function deviceLineFor(userId: string, r: Parameters<typeof deviceLine>[0]): Promise<string> {
  const held = await heldPhoneName(userId, r.imei);
  return held ? `📱 ${held}` : deviceLine(r);
}

/** A buyer/owner report waits for review: admins get it with approve/reject buttons. */
export async function announceNewReport(record: StoredImeiRecord): Promise<void> {
  if (record.moderationStatus !== "PENDING") return;
  const text = [
    `🆕 Yangi ariza: ${STATUS_UZ[record.status] ?? record.status}`,
    deviceLine(record),
    record.storeName ? `🏪 ${record.storeName}` : null,
    record.description ? `📝 ${record.description.slice(0, 300)}` : null,
  ]
    .filter(Boolean)
    .join("\n");
  await notifyAdmins(text, new InlineKeyboard().text("✅ Tasdiqlash", `a:ok:${record.id}`).text("❌ Rad etish", `a:no:${record.id}`));
}

/** A stolen/lost report without an IMEI: an admin has to find the IMEI before it can warn buyers. */
export async function announceLostTicket(t: { status: string; model: string; ownerName: string; phone: string; extraPhone: string | null; description: string }): Promise<void> {
  await notifyAdmins(
    [
      `🆘 IMEI'siz ariza: ${STATUS_UZ[t.status] ?? t.status}`,
      `📱 ${t.model}`,
      `👤 ${t.ownerName} · 📞 ${t.phone}${t.extraPhone ? ` · ${t.extraPhone}` : ""}`,
      `📝 ${t.description.slice(0, 300)}`,
      "IMEI'ni topib, admin panelidagi «IMEI'siz arizalar» bo'limida kiriting.",
    ].join("\n"),
  );
}

export async function announceNewPartner(p: { id: string; storeName: string; city: string; phone: string }): Promise<void> {
  await notifyAdmins(
    `🏪 Yangi hamkor do'kon ro'yxatdan o'tdi\n${p.storeName} (${p.city})\n📞 ${p.phone}\n\nSTIR/hujjatlarini tekshirib, tasdiqlang.`,
    new InlineKeyboard().text("✅ Tasdiqlash", `a:ver:${p.id}`),
  );
}

export async function announceNewDispute(d: { id: string; imei: string; phone: string; message: string }): Promise<void> {
  await notifyAdmins(
    `⚖️ Yangi e'tiroz\nIMEI: ${d.imei}\n📞 ${d.phone}\n📝 ${d.message.slice(0, 300)}`,
    new InlineKeyboard().text("✔️ Hal qilindi", `a:res:${d.id}`),
  );
}

/**
 * A finder left their contact for a phone. The reporting owner gets the finder's contact (the finder agreed to share it);
 * admins get everything, so they can connect the two when the owner has no Telegram linked.
 */
export async function announceFoundPhone(f: {
  id: string;
  imei: string;
  ownerUserId: string | null;
  finderName: string;
  finderPhone: string;
  message: string | null;
  device: string | null;
  matched: boolean;
}): Promise<void> {
  const finder = [`👤 ${f.finderName}`, f.finderPhone ? `📞 ${f.finderPhone}` : null, f.message ? `📝 ${f.message.slice(0, 300)}` : null].filter(Boolean).join("\n");
  const device = `📱 ${f.device ?? "Telefon"}\nIMEI: ${f.imei}`;
  const held = f.ownerUserId ? await heldPhoneName(f.ownerUserId, f.imei) : null;
  await notifyUser(f.ownerUserId, `📢 Yo'qolgan telefoningizni topgan odam bog'lanmoqchi!\n${held ? `📱 ${held}` : device}\n\n${finder}`);
  await notifyAdmins(
    `📢 Topilgan telefon xabari${f.matched ? "" : " (bazada yo'qolgan deb belgilanmagan)"}\n${device}\n\nTopgan odam:\n${finder}${
      f.matched && !f.ownerUserId ? "\n\nEgasining hisobi yo'q: arizadagi raqam orqali bog'laning." : ""
    }`,
    new InlineKeyboard().text("✔️ Yopish", `a:fcl:${f.id}`),
  );
}

export async function announceNewUser(u: { name: string; phone: string | null }): Promise<void> {
  await notifyAdmins(`👤 Yangi foydalanuvchi ro'yxatdan o'tdi\n${u.name}${u.phone ? `\n📞 ${u.phone}` : ""}`);
}

/** Admin decision on a pending record; the submitter (owner or store) hears the outcome. */
export async function moderateReport(recordId: string, action: "APPROVE" | "REJECT") {
  const result = await moderateImeiRecord(recordId, action);
  const record = result.data;
  if (record?.submittedById) {
    const verdict =
      action === "APPROVE"
        ? "✅ Arizangiz tasdiqlandi: telefon bazada ko'rsatilmoqda."
        : "❌ Arizangiz rad etildi. Savollar bo'lsa, botga yozing.";
    await notifyUser(record.submittedById, `${verdict}\n${await deviceLineFor(record.submittedById, record)}`);
  }
  return result;
}

/** Verifying a store publishes its waiting records (see setPartnerVerification); the store owner is told. */
export async function verifyPartner(partnerId: string, verified: boolean) {
  const result = await setPartnerVerification(partnerId, verified);
  if (result.data) {
    // The store's installment (MDM) login follows the same decision; null = no MDM panel opened yet.
    await mdmCall("web-verify", { webUserId: result.data.userId }, { verified });
    await notifyUser(
      result.data.userId,
      verified
        ? `✅ "${result.data.storeName}" do'koni tasdiqlandi. Endi kiritgan yozuvlaringiz darhol bazada ko'rinadi.`
        : `⚠️ "${result.data.storeName}" do'konining tasdig'i bekor qilindi.`,
    );
  }
  return result;
}

/** A status set with an SMS code (owner or a store with the customer's code): the account and admins hear of it. */
export async function announceVerifiedStatus(p: {
  ownerUserId: string;
  device: Pick<StoredImeiRecord, "brand" | "model" | "imei">;
  status: "STOLEN" | "LOST" | "FOUND";
  by: string;
}): Promise<void> {
  const label = p.status === "FOUND" ? "Topildi (ariza yopildi)" : `${STATUS_UZ[p.status]} (moderatsiyada)`;
  const text = (device: string) => `🔐 SMS-kod bilan tasdiqlandi: ${label}\n${device}\n👤 ${p.by}`;
  await Promise.all([notifyUser(p.ownerUserId, text(await deviceLineFor(p.ownerUserId, p.device))), notifyAdmins(text(deviceLine(p.device)))]);
}

/** An admin set a status by IMEI: accounts that saved the phone are told. */
export async function announceAdminStatus(ownerIds: string[], imei: string, status: string): Promise<void> {
  const label = status === "CLEAN" ? "Toza (ochiq yozuvlar yopildi)" : (STATUS_UZ[status] ?? status);
  await Promise.all(
    ownerIds.map(async (id) => {
      const held = await heldPhoneName(id, imei);
      await notifyUser(id, `ℹ️ Administrator telefon holatini o'zgartirdi: ${label}\n${held ? `📱 ${held}` : `IMEI: ${imei}`}`);
    }),
  );
}

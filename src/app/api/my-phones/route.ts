import { NextRequest, NextResponse } from "next/server";
import { parseOptionalImei2, parseOptionalSerial, validateImeiLuhn } from "@/lib/luhn";
import { addOwnedPhone, HOLDER_NAME_MAX, listOwnedPhones, normalizeUzPhone, OWNER_LABEL_MAX } from "@/lib/owner";
import { listFoundReportsForOwner } from "@/lib/found";
import { hideHolderData } from "@/lib/holder-privacy";
import { rateLimit } from "@/lib/rate-limit";
import { chargeForRecord, recordPrice, refundCharge } from "@/lib/wallet";
import { requireSession } from "./session";

export async function GET() {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const [{ data }, found] = await Promise.all([listOwnedPhones(session.userId), listFoundReportsForOwner(session.userId)]);
  // `found`: finders of phones this user reported lost (their contact was shared with consent).
  // A phone registered for someone else goes out without its data, here and in its finders' messages.
  const heldImeis = new Set(data.filter((p) => p.holderName).flatMap((p) => [p.imei, p.imei2]));
  return NextResponse.json({
    phones: data.map(hideHolderData),
    found: found.map((f) => (heldImeis.has(f.imei) ? { ...f, imei: "" } : f)),
    removePrice: recordPrice(session.role), // shown in the delete confirmation
  });
}

/** Saves one of the owner's phones. Body: { imei, imei2?, serialNumber?, label?, holderName?, holderPhone?, backupPhone } */
export async function POST(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const limited = rateLimit(request, "owned-phone-add", 30, 60 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const luhn = validateImeiLuhn(typeof body?.imei === "string" ? body.imei : "");
  if (!luhn.isValid) return NextResponse.json({ error: "INVALID_IMEI" }, { status: 400 });
  const imei2 = parseOptionalImei2(body?.imei2, luhn.normalized);
  if (imei2 === "invalid") return NextResponse.json({ error: "INVALID_IMEI2" }, { status: 400 });
  const serial = parseOptionalSerial(body?.serialNumber);
  if (serial === "invalid") return NextResponse.json({ error: "INVALID_SERIAL" }, { status: 400 });
  const label = typeof body?.label === "string" ? body.label.trim().slice(0, OWNER_LABEL_MAX) || null : null;
  // Someone else's phone: both the holder's name and number are required, so a finder's message can reach them.
  const holderName = typeof body?.holderName === "string" ? body.holderName.trim().slice(0, HOLDER_NAME_MAX) || null : null;
  const holderRaw = typeof body?.holderPhone === "string" ? body.holderPhone.trim().slice(0, 40) : "";
  // Numbers are kept as 998XXXXXXXXX: the lost-phone SMS code is sent to them and matched exactly.
  const holderPhone = holderRaw ? normalizeUzPhone(holderRaw) : null;
  if (holderName || holderRaw) {
    if (!holderName || holderName.length < 2) return NextResponse.json({ error: "INVALID_HOLDER_NAME" }, { status: 400 });
    if (!holderPhone) return NextResponse.json({ error: "INVALID_HOLDER_PHONE" }, { status: 400 });
  }
  const backupRaw = typeof body?.backupPhone === "string" ? body.backupPhone.trim().slice(0, 40) : "";
  // Required since 2026-12-17: without a second number a lost phone has no one to prove it by SMS.
  const backupPhone = normalizeUzPhone(backupRaw);
  if (!backupPhone) return NextResponse.json({ error: "INVALID_BACKUP_PHONE" }, { status: 400 });
  // The lost-phone code goes to this number, so it must not be the SIM that stays inside a stolen phone.
  const mainPhone = holderPhone ?? normalizeUzPhone(session.email.replace(/^(?:tel|shop):/, ""));
  if (backupPhone === mainPhone) return NextResponse.json({ error: "SAME_BACKUP_PHONE" }, { status: 400 });

  // Paid from the wallet first; a refused or failed save gives the money back.
  // The wallet history is the registrar's too: no IMEI there for someone else's phone.
  const noteName = holderName ? "boshqa shaxs telefoni" : luhn.normalized;
  const charge = await chargeForRecord(session.userId, session.role, `Telefon: ${noteName}`);
  if ("error" in charge) return NextResponse.json(charge, { status: 402 });
  const refund = () => refundCharge(session.userId, charge.charged, `Qaytarildi: ${noteName}`);

  let data: Awaited<ReturnType<typeof addOwnedPhone>>["data"];
  try {
    ({ data } = await addOwnedPhone({
      userId: session.userId,
      imei: luhn.normalized,
      imei2,
      serialNumber: serial,
      label,
      holderName,
      holderPhone,
      backupPhone,
    }));
  } catch (err) {
    await refund();
    throw err;
  }
  if ("error" in data) {
    await refund();
    return NextResponse.json({ error: data.error }, { status: data.error === "LIMIT" ? 400 : 409 });
  }
  return NextResponse.json({ phone: hideHolderData(data.phone) }, { status: 201 });
}

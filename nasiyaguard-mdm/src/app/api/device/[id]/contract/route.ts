import { NextRequest, NextResponse } from "next/server";
import { getMdmSession } from "@/lib/auth";
import { createContract, getContract } from "@/lib/contract";
import { normalizeUzPhone } from "@/lib/new-store";
import { deliver } from "@/lib/notices";
import { findDeviceById } from "@/lib/store";

type Params = { params: Promise<{ id: string }> };

const MAX_DOWN_PAYMENT = 1_000_000_000;
const MAX_NAME = 120;

async function ownDevice(req: NextRequest, params: Params["params"]) {
  const session = await getMdmSession(req);
  if (session?.role !== "STORE_ADMIN" || !session.storeId) {
    return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  }
  const device = await findDeviceById((await params).id);
  if (!device || device.storeId !== session.storeId) {
    return NextResponse.json({ error: "Qurilma topilmadi" }, { status: 404 });
  }
  return device;
}

export async function GET(req: NextRequest, { params }: Params) {
  const device = await ownDevice(req, params);
  if (device instanceof NextResponse) return device;
  return NextResponse.json({ contract: await getContract(device.id) });
}

/** POST { downPayment, guarantorName?, guarantorPhone? } — writes the contract and tells the buyer it waits for a signature. */
export async function POST(req: NextRequest, { params }: Params) {
  const device = await ownDevice(req, params);
  if (device instanceof NextResponse) return device;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;

  const downPayment = Number(body?.downPayment ?? 0);
  if (!Number.isInteger(downPayment) || downPayment < 0 || downPayment > MAX_DOWN_PAYMENT) {
    return NextResponse.json({ error: "Boshlang'ich to'lovni tekshiring" }, { status: 400 });
  }
  const name = typeof body?.guarantorName === "string" ? body.guarantorName.replace(/\s+/g, " ").trim().slice(0, MAX_NAME) : "";
  const rawPhone = typeof body?.guarantorPhone === "string" ? body.guarantorPhone.trim() : "";
  const phone = normalizeUzPhone(rawPhone);
  if ((name || rawPhone) && (!name || !phone)) {
    return NextResponse.json({ error: "Kafilning ismi va telefonini to'liq kiriting (+998 XX XXX XX XX)" }, { status: 400 });
  }
  if (phone && phone === device.customerPhone) {
    return NextResponse.json({ error: "Kafil raqami xaridor raqamidan boshqa bo'lsin" }, { status: 400 });
  }

  const contract = await createContract(device, { downPayment, guarantor: name && phone ? { name, phone } : null });
  if (contract === "SIGNED") return NextResponse.json({ error: "Shartnoma imzolangan, uni o'zgartirib bo'lmaydi" }, { status: 409 });
  if (contract === "NO_SCHEDULE") return NextResponse.json({ error: "Avval to'lov jadvali bo'lsin" }, { status: 409 });

  const text = `📄 ${device.model}: muddatli to'lov shartnomasi № ${contract.number} imzolashga tayyor.\nIMEGO ilovasida "Mening telefonlarim" bo'limini oching, shartnomani o'qing va SMS kod bilan imzolang.`;
  for (const signer of [contract.buyerPhone, contract.guarantorPhone]) if (signer) void deliver({ phone: signer }, text);
  return NextResponse.json({ contract }, { status: 201 });
}

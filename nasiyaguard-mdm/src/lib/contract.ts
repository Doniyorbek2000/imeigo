import crypto from "crypto";
import type { Contract } from "@prisma/client";
import { contractText } from "./contract-text";
import { tashkentDay } from "./payment-due";
import { prisma } from "./prisma";
import { canCommand, getStoreById, toStoredSchedule, withDb, writeDemoDb, type StoredContract, type StoredDevice, type StoredPaymentSchedule } from "./store";

export type SignerRole = "BUYER" | "GUARANTOR";

export interface ContractForSigner {
  id: string;
  number: string;
  storeName: string;
  model: string;
  role: SignerRole;
  text: string;
  textHash: string;
  signedAt: string | null;
}

const MAX_LISTED = 20;
const sha256 = (text: string) => crypto.createHash("sha256").update(text, "utf8").digest("hex");

function toStored(c: Contract): StoredContract {
  return {
    ...c,
    createdAt: c.createdAt.toISOString(),
    buyerSignedAt: c.buyerSignedAt?.toISOString() ?? null,
    guarantorSignedAt: c.guarantorSignedAt?.toISOString() ?? null,
  };
}

export async function getContract(deviceId: string): Promise<StoredContract | null> {
  return withDb<StoredContract | null>(
    async () => {
      const row = await prisma.contract.findUnique({ where: { deviceId } });
      return row && toStored(row);
    },
    (db) => db.contracts?.find((c) => c.deviceId === deviceId) ?? null
  );
}

/** Writes the contract of a sale, replacing an unsigned draft. "SIGNED": somebody already signed the current one. */
export async function createContract(
  device: StoredDevice,
  terms: { downPayment: number; guarantor: { name: string; phone: string } | null },
  now = Date.now()
): Promise<StoredContract | "SIGNED" | "NO_SCHEDULE"> {
  const [store, schedule] = await Promise.all([
    getStoreById(device.storeId),
    withDb<StoredPaymentSchedule[]>(
      async () => (await prisma.paymentSchedule.findMany({ where: { deviceId: device.id }, orderBy: { dueDate: "asc" } })).map(toStoredSchedule),
      (db) => db.paymentSchedules.filter((s) => s.deviceId === device.id).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    ),
  ]);
  if (!store || schedule.length === 0) return "NO_SCHEDULE";

  const number = `${tashkentDay(now).replace(/-/g, "")}-${device.imei.slice(-5)}`;
  const text = contractText({
    number,
    date: now,
    store,
    buyer: { name: device.customerName, phone: device.customerPhone },
    phone: device,
    downPayment: terms.downPayment,
    debt: schedule.reduce((sum, s) => sum + s.amount, 0),
    schedule,
    guarantor: terms.guarantor,
    autoLockDays: store.autoLockDays ?? null,
    canLock: canCommand(device.platform, "LOCK"),
  });
  const data = {
    deviceId: device.id,
    number,
    text,
    textHash: sha256(text),
    buyerPhone: device.customerPhone,
    guarantorName: terms.guarantor?.name ?? null,
    guarantorPhone: terms.guarantor?.phone ?? null,
  };
  return withDb<StoredContract | "SIGNED">(
    async () => {
      const unsigned = { deviceId: device.id, buyerSignedAt: null, guarantorSignedAt: null };
      return prisma.$transaction(async (tx) => {
        await tx.contract.deleteMany({ where: unsigned });
        if (await tx.contract.findUnique({ where: { deviceId: device.id } })) return "SIGNED" as const;
        return toStored(await tx.contract.create({ data }));
      });
    },
    (db) => {
      const old = db.contracts?.find((c) => c.deviceId === device.id);
      if (old?.buyerSignedAt || old?.guarantorSignedAt) return "SIGNED";
      const contract: StoredContract = {
        ...data,
        id: crypto.randomUUID(),
        buyerSignedAt: null, buyerSignedIp: null, buyerSignedAgent: null,
        guarantorSignedAt: null, guarantorSignedIp: null, guarantorSignedAgent: null,
        createdAt: new Date(now).toISOString(),
      };
      db.contracts = [...(db.contracts ?? []).filter((c) => c.deviceId !== device.id), contract];
      writeDemoDb(db);
      return contract;
    }
  );
}

/** Contracts where this SMS-checked number is the buyer or the guarantor. */
export async function contractsForPhone(phone: string): Promise<ContractForSigner[]> {
  const rows = await withDb<{ contract: StoredContract; model: string; storeName: string }[]>(
    async () => {
      const found = await prisma.contract.findMany({
        where: { OR: [{ buyerPhone: phone }, { guarantorPhone: phone }] },
        include: { device: { include: { store: true } } },
        orderBy: { createdAt: "desc" },
        take: MAX_LISTED,
      });
      return found.map(({ device, ...c }) => ({ contract: toStored(c), model: device.model, storeName: device.store.name }));
    },
    (db) =>
      (db.contracts ?? [])
        .filter((c) => c.buyerPhone === phone || c.guarantorPhone === phone)
        .slice(-MAX_LISTED)
        .reverse()
        .map((contract) => {
          const device = db.devices.find((d) => d.id === contract.deviceId);
          return { contract, model: device?.model ?? "", storeName: db.stores.find((s) => s.id === device?.storeId)?.name ?? "" };
        })
  );
  return rows.map(({ contract: c, model, storeName }) => {
    const role: SignerRole = c.buyerPhone === phone ? "BUYER" : "GUARANTOR";
    return {
      id: c.id, number: c.number, storeName, model, role, text: c.text, textHash: c.textHash,
      signedAt: role === "BUYER" ? c.buyerSignedAt : c.guarantorSignedAt,
    };
  });
}

/**
 * Signs for the owner of `phone`. `textHash` is the hash of the text they were shown, so a contract the store
 * rewrote in the meantime is not signed unseen. False when there is nothing (left) to sign.
 */
export async function signContract(input: { id: string; phone: string; textHash: string; ip: string; userAgent: string }): Promise<boolean> {
  const { id, phone, textHash, ip, userAgent } = input;
  const mine = (await contractsForPhone(phone)).find((c) => c.id === id);
  if (!mine || mine.textHash !== textHash || mine.signedAt) return false;
  const now = new Date();
  const isBuyer = mine.role === "BUYER";
  return withDb<boolean>(
    async () => {
      const signed = isBuyer
        ? await prisma.contract.updateMany({
            where: { id, textHash, buyerPhone: phone, buyerSignedAt: null },
            data: { buyerSignedAt: now, buyerSignedIp: ip, buyerSignedAgent: userAgent },
          })
        : await prisma.contract.updateMany({
            where: { id, textHash, guarantorPhone: phone, guarantorSignedAt: null },
            data: { guarantorSignedAt: now, guarantorSignedIp: ip, guarantorSignedAgent: userAgent },
          });
      return signed.count === 1;
    },
    (db) => {
      const at = now.toISOString();
      db.contracts = db.contracts?.map((c) =>
        c.id !== id ? c
          : isBuyer ? { ...c, buyerSignedAt: at, buyerSignedIp: ip, buyerSignedAgent: userAgent }
          : { ...c, guarantorSignedAt: at, guarantorSignedIp: ip, guarantorSignedAgent: userAgent }
      );
      writeDemoDb(db);
      return true;
    }
  );
}

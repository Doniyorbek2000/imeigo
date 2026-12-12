import { PrismaClient } from "@prisma/client";
import { buildDemoSeed } from "../src/lib/demo-seed";

const prisma = new PrismaClient();

const date = (iso: string | null) => (iso ? new Date(iso) : null);

async function main() {
  const seed = await buildDemoSeed();

  for (const s of seed.stores) {
    const data = { ...s, createdAt: new Date(s.createdAt) };
    await prisma.store.upsert({ where: { id: s.id }, update: data, create: data });
  }
  for (const u of seed.users) {
    const data = { ...u, createdAt: new Date(u.createdAt) };
    await prisma.user.upsert({ where: { email: u.email }, update: data, create: data });
  }
  for (const d of seed.devices) {
    const data = { ...d, lastSeen: date(d.lastSeen), createdAt: new Date(d.createdAt) };
    await prisma.device.upsert({ where: { id: d.id }, update: data, create: data });
  }
  for (const p of seed.paymentSchedules) {
    const data = { ...p, dueDate: new Date(p.dueDate), paidAt: date(p.paidAt) };
    await prisma.paymentSchedule.upsert({ where: { id: p.id }, update: data, create: data });
  }
  for (const c of seed.commandLogs) {
    const data = { ...c, executedAt: date(c.executedAt), createdAt: new Date(c.createdAt) };
    await prisma.commandLog.upsert({ where: { id: c.id }, update: data, create: data });
  }

  console.log(`Seeded ${seed.stores.length} stores, ${seed.devices.length} devices.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

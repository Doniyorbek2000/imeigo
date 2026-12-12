/**
 * Creates or resets MDM accounts in PostgreSQL.
 *   npx tsx scripts/create-account.ts superadmin <email> <password>
 *   npx tsx scripts/create-account.ts store <email> <password> "<store name>" "<owner name>" <phone> [city]
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const MIN_PASSWORD = 10;
const [kind, emailRaw, password, storeName, ownerName, phone, city = "Toshkent"] =
  process.argv.slice(2);

async function main() {
  if (!emailRaw || !password || password.length < MIN_PASSWORD) {
    throw new Error(`email and password (>=${MIN_PASSWORD} chars) are required`);
  }
  const email = emailRaw.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 10);
  const prisma = new PrismaClient();
  try {
    if (kind === "superadmin") {
      await prisma.user.upsert({
        where: { email },
        update: { passwordHash, role: "SUPER_ADMIN", storeId: null },
        create: { email, passwordHash, role: "SUPER_ADMIN" },
      });
      console.log(`SUPER_ADMIN ready: ${email}`);
      return;
    }
    if (kind === "store") {
      if (!storeName || !ownerName || !phone) throw new Error("store name, owner name and phone are required");
      const store = await prisma.store.create({
        data: { name: storeName, ownerName, phone, city, isVerified: true },
      });
      await prisma.user.upsert({
        where: { email },
        update: { passwordHash, role: "STORE_ADMIN", storeId: store.id },
        create: { email, passwordHash, role: "STORE_ADMIN", storeId: store.id },
      });
      console.log(`STORE_ADMIN ready: ${email} -> ${store.name} (${store.id})`);
      return;
    }
    throw new Error('first argument must be "superadmin" or "store"');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

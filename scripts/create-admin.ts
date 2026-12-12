/**
 * Creates or resets an ADMIN (moderator) account in PostgreSQL.
 * Usage: npx tsx scripts/create-admin.ts <email> <password> [name]
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const [email, password, name = "Administrator"] = process.argv.slice(2);
const MIN_PASSWORD = 10;

async function main() {
  if (!email || !password || password.length < MIN_PASSWORD) {
    throw new Error(`Usage: create-admin.ts <email> <password (>=${MIN_PASSWORD} chars)> [name]`);
  }
  const prisma = new PrismaClient();
  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const normalized = email.trim().toLowerCase();
    await prisma.user.upsert({
      where: { email: normalized },
      update: { passwordHash, role: "ADMIN", name },
      create: { email: normalized, passwordHash, role: "ADMIN", name },
    });
    console.log(`ADMIN ready: ${normalized}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

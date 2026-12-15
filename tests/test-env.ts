// Loaded before every test file: tests get their own throwaway demo DB, so a test run never
// overwrites the developer's .local-demo-db.json (stores, logins and devices used by `next dev`).
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const file = path.join(os.tmpdir(), `test-demo-db-${process.pid}.json`);
process.env.DEMO_DB_PATH = file;
process.on("exit", () => fs.rmSync(file, { force: true }));

// No cross-app calls to the developer's running servers: a local .env (loaded later by Prisma, which
// never overrides a variable that is already set) may point these at `next dev`. Tests that need one set it.
for (const key of ["IMEI_REGISTRY_URL", "IMEI_REGISTRY_API_KEY", "MDM_BOT_SECRET", "MDM_INTERNAL_URL"]) process.env[key] = "";

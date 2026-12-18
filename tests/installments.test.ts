import test from "node:test";
import assert from "node:assert/strict";
import { mdmCall } from "../src/lib/telegram/mdm-client";

test("buyer installments are asked from the MDM by the buyer's number only, with the shared secret", async (t) => {
  const env = { ...process.env };
  t.after(() => {
    process.env = env;
  });
  process.env.MDM_BOT_SECRET = "bridge-test-secret";
  process.env.MDM_INTERNAL_URL = "http://mdm.test/mdm";
  let sent: { url: string; secret: string | null; body: Record<string, unknown> } | null = null;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    sent = { url, secret: new Headers(init.headers).get("x-bot-secret"), body: JSON.parse(String(init.body)) };
    return Response.json({ installments: [] });
  });

  assert.deepEqual(await mdmCall("buyer", { buyerPhone: "+998901234567" }, {}), { installments: [] });
  assert.deepEqual(sent, {
    url: "http://mdm.test/mdm/api/bot",
    secret: "bridge-test-secret",
    body: { action: "buyer", buyerPhone: "+998901234567" },
  });
});

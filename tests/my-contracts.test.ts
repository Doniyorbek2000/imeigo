import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST as mdmNotify } from "../src/app/api/internal/mdm-notify/route";
import { issueOtp, verifyOtp } from "../src/lib/otp";

const call = (secret: string, body: unknown) =>
  mdmNotify(new NextRequest("http://localhost/api/internal/mdm-notify", { method: "POST", headers: { "x-bot-secret": secret }, body: JSON.stringify(body) }));

test("the internal notify route needs the shared secret and a valid recipient", async (t) => {
  const old = process.env.MDM_BOT_SECRET;
  t.after(() => { process.env.MDM_BOT_SECRET = old; });
  process.env.MDM_BOT_SECRET = "";
  assert.equal((await call("", { phone: "+998901234567", text: "x" })).status, 403, "off without a secret");
  process.env.MDM_BOT_SECRET = "s3cret";
  assert.equal((await call("wrong!", { phone: "+998901234567", text: "x" })).status, 403);
  assert.equal((await call("s3cret", { phone: "998901234567", text: "x" })).status, 400);
  assert.equal((await call("s3cret", { phone: "+998901234567" })).status, 400);
  const res = await call("s3cret", { phone: "+998900000099", text: "x" });
  assert.deepEqual([res.status, await res.json()], [200, { found: false }]);
});

test("a signing code works for its own contract only", async () => {
  const phone = "998901230077";
  const issued = await issueOtp(phone, "SIGN", Date.now(), "contract-a");
  assert.ok("code" in issued);
  assert.equal(await verifyOtp(phone, "SIGN", issued.code, Date.now(), "contract-b"), false);
  assert.equal(await verifyOtp(phone, "SIGN", issued.code, Date.now(), "contract-a"), true);
  assert.equal(await verifyOtp(phone, "SIGN", issued.code, Date.now(), "contract-a"), false);
});

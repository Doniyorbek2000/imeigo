import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { getStoreLogo, parseLogo, setStoreLogo, storeLogoPath } from "../src/lib/store-logo";
import { GET } from "../src/app/api/store-logo/[storeId]/route";
import { PATCH } from "../src/app/api/dashboard/logo/route";

const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

test("only a small PNG is taken as a logo", () => {
  assert.ok(parseLogo(PIXEL));
  assert.equal(parseLogo(Buffer.from("<svg onload=alert(1)>".padEnd(60)).toString("base64")), null);
  assert.equal(parseLogo(undefined), null);
  assert.equal(parseLogo("A".repeat(400_000)), null);
  const huge = Buffer.from(PIXEL, "base64");
  huge.writeUInt32BE(5000, 16);
  assert.equal(parseLogo(huge.toString("base64")), null, "a picture that unpacks to a huge bitmap is refused");
});

test("a store's logo is served to its phones under an address of its own version, and can be removed", async () => {
  const get = (id: string) => GET(new NextRequest(`http://x/api/store-logo/${id}`), { params: Promise.resolve({ storeId: id }) });
  await setStoreLogo("store-001", parseLogo(PIXEL));
  assert.match((await storeLogoPath("store-001"))!, /^\/api\/store-logo\/store-001\?v=\d+$/);
  const res = await get("store-001");
  assert.equal(res.headers.get("content-type"), "image/png");
  assert.equal(Buffer.from(await res.arrayBuffer()).toString("base64"), PIXEL);
  assert.equal((await get("store-002")).status, 404, "another store has none");
  await setStoreLogo("store-001", null);
  assert.equal(await getStoreLogo("store-001"), null);
  assert.equal(await storeLogoPath("store-001"), null);
});

test("nobody changes a logo without signing in", async () => {
  const res = await PATCH(new NextRequest("http://x/api/dashboard/logo", { method: "PATCH", body: JSON.stringify({ png: PIXEL }) }));
  assert.equal(res.status, 401);
});

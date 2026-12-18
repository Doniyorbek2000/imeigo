import test from "node:test";
import assert from "node:assert/strict";
import { buildValidImei } from "../src/lib/luhn";
import { addPartnerRecord } from "../src/lib/partner-records";
import { getPartnerStore } from "../src/lib/store";
import { lookupImei } from "../src/lib/imei-service";

const randomImei = () => buildValidImei(`35891247${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`);

test("a store's installment mark shows on any IMEI check with the store's name and number; a repeat is refused", async () => {
  const store = await getPartnerStore("partner_store_1");
  assert.ok(store?.verified, "seed store is verified, so its records publish at once");
  const imei = randomImei();

  const added = await addPartnerRecord(store, store.userId, { imei }, "INSTALLMENT");
  assert.ok("record" in added, JSON.stringify(added));

  const check = await lookupImei(imei);
  assert.equal(check.activeRecord?.status, "INSTALLMENT");
  assert.equal(check.activeRecord?.storeName, store.storeName);
  assert.equal(check.activeRecord?.contactInfo, store.phone, "other stores must be able to call the seller");

  assert.deepEqual(await addPartnerRecord(store, store.userId, { imei }, "INSTALLMENT"), { error: "DUPLICATE" });
});

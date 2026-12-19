import test from "node:test";
import assert from "node:assert/strict";
import { buildValidImei } from "../src/lib/luhn";
import { addOwnedPhone, listOwnedPhones, registerOwnerAccount } from "../src/lib/owner";
import { heldPhoneName, hideHolderData } from "../src/lib/holder-privacy";

const digits = (n: number) => String(Math.floor(Math.random() * 10 ** n)).padStart(n, "0");
const randomImei = () => buildValidImei(`35891245${digits(6)}`);

async function ownerId(): Promise<string> {
  const { data } = await registerOwnerAccount({ phone12: `99891${digits(7)}`, name: "Ro'yxatchi", password: "secret123" });
  assert.ok(data.user);
  return data.user.id;
}

test("the registrar of someone else's phone gets none of its data back", async () => {
  const userId = await ownerId();
  const imei = randomImei();
  const imei2 = randomImei();
  const { data: added } = await addOwnedPhone({
    userId, imei, imei2, serialNumber: "SN12345678", label: null,
    holderName: "Alisher Valiyev", holderPhone: "998901234567", backupPhone: "998937654321",
  });
  assert.ok("phone" in added);

  const [view] = (await listOwnedPhones(userId)).data.map(hideHolderData);
  const json = JSON.stringify(view);
  for (const secret of [imei, imei2, "SN12345678", "Alisher", "Valiyev", "998901234567", "998937654321"]) {
    assert.ok(!json.includes(secret), `${secret} must not reach the registrar`);
  }
  assert.equal(view.id, added.phone.id, "the registrar can still report it lost");
  assert.equal(view.holderName, "Al***** Va*****");
  assert.equal(await heldPhoneName(userId, imei), "Al***** Va*****");
  assert.equal(await heldPhoneName(userId, imei2), "Al***** Va*****");
});

test("the owner's own phone stays fully visible", async () => {
  const userId = await ownerId();
  const imei = randomImei();
  const { data: added } = await addOwnedPhone({ userId, imei, imei2: null, serialNumber: null, label: null, backupPhone: "998937654321" });
  assert.ok("phone" in added);
  assert.deepEqual(hideHolderData(added.phone), added.phone);
  assert.equal(await heldPhoneName(userId, imei), null);
});

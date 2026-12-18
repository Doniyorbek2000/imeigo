import test from "node:test";
import assert from "node:assert/strict";
import { buildValidImei } from "../src/lib/luhn";
import { parseCommunityReport, parseNoImeiReport } from "../src/lib/community-report";
import { closeLostTicket, contactLine, createLostTicket, listOpenLostTickets, resolveLostTicket } from "../src/lib/lost-ticket";
import { lookupImei } from "../src/lib/imei-service";
import { lostCodeTargets } from "../src/lib/phone-status";

test("the LOST code goes to the second SIM, not the number that may be inside the stolen phone", () => {
  assert.deepEqual(lostCodeTargets([{ backupPhone: "998995112811" }], "998901112233"), ["998995112811"]);
  assert.deepEqual(lostCodeTargets([{ backupPhone: "998995112811" }, { backupPhone: "998995112811" }], "998901112233"), ["998995112811"]);
  // Saved before the second SIM was required: nowhere else to send it.
  assert.deepEqual(lostCodeTargets([{ backupPhone: null }], "998901112233"), ["998901112233"]);
});

const base = {
  status: "STOLEN",
  phone: "+998 90 123 45 67",
  description: "Chorsu bozorida avtobusda o'g'irlandi, kechqurun.",
  consent: true,
};

test("a report without an IMEI needs the model and the owner's name; the extra number is optional but checked", () => {
  assert.deepEqual(parseNoImeiReport({ ...base, ownerName: "Ali Valiyev" }), { error: "INVALID_MODEL" });
  assert.deepEqual(parseNoImeiReport({ ...base, model: "Galaxy A55" }), { error: "INVALID_NAME" });
  assert.deepEqual(parseNoImeiReport({ ...base, model: "Galaxy A55", ownerName: "Ali", extraPhone: "12" }), { error: "INVALID_EXTRA_PHONE" });
  const ok = parseNoImeiReport({ ...base, model: "  Galaxy   A55 ", ownerName: "Ali Valiyev", extraPhone: "+998 91 000 11 22" });
  assert.ok("data" in ok);
  assert.equal(ok.data.model, "Galaxy A55");
  assert.equal(ok.data.extraPhone, "+998 91 000 11 22");
  // The IMEI form takes the extra number the same way.
  const withImei = parseCommunityReport({ ...base, imei: buildValidImei("35891246000001"), extraPhone: "" });
  assert.ok("data" in withImei && withImei.data.extraPhone === null);
});

test("an admin who finds the IMEI publishes the ticket at once, with both numbers on the record", async () => {
  const imei = buildValidImei(`35891246${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`);
  const ticket = await createLostTicket({
    status: "STOLEN",
    model: "Galaxy A55",
    ownerName: "Ali Valiyev",
    phone: "+998901234567",
    extraPhone: "+998911112233",
    description: "Chorsu bozorida avtobusda o'g'irlandi, kechqurun.",
    caseNumber: null,
    submittedById: null,
  });
  assert.ok((await listOpenLostTickets()).some((t) => t.id === ticket.id));

  const record = await resolveLostTicket(ticket.id, imei, "Admin");
  assert.ok(record);
  assert.equal(record.contactInfo, contactLine("+998901234567", "+998911112233"));
  assert.equal(record.moderationStatus, "APPROVED");
  assert.equal((await lookupImei(imei)).verdict, "DANGER", "buyers see it right away");
  assert.ok(!(await listOpenLostTickets()).some((t) => t.id === ticket.id));
  assert.equal(await resolveLostTicket(ticket.id, imei, "Admin"), null, "a done ticket cannot publish twice");

  const other = await createLostTicket({ status: "LOST", model: "iPhone 13", ownerName: "Vali", phone: "+998901234567", extraPhone: null, description: "Taksida qoldirib ketdim, Yunusobodda.", caseNumber: null, submittedById: null });
  assert.equal(await closeLostTicket(other.id), true);
  assert.equal(await closeLostTicket(other.id), false);
});

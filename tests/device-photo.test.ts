import test from "node:test";
import assert from "node:assert/strict";
import { pickEntity } from "../src/lib/device-photo";

const hits = [
  { id: "Q2", label: "Samsung Galaxy S23 series", description: "line of high-end Android smartphones" },
  { id: "Q3", label: "Samsung Galaxy S23 Ultra", description: "smartphone model" },
  { id: "Q1", label: "Samsung Galaxy S23", description: "smartphone model, part of the Samsung Galaxy S23 series" },
];

test("device photo: picks the exact model, with or without the brand in the label", () => {
  assert.equal(pickEntity(hits, "Samsung", "Galaxy S23"), "Q1");
  assert.equal(pickEntity(hits, "Samsung", "Samsung Galaxy S23"), "Q1");
  assert.equal(pickEntity([{ id: "Q9", label: "iPhone 15 Pro", description: "smartphone by Apple" }], "Apple", "iPhone 15 Pro"), "Q9");
});

test("device photo: never a near match or a non-phone item", () => {
  assert.equal(pickEntity(hits, "Samsung", "Galaxy S23 FE"), null);
  assert.equal(pickEntity([{ id: "Q5", label: "Nokia N900", description: "album" }], "Nokia", "N900"), null);
  assert.equal(pickEntity(hits, "Samsung", ""), null);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { compareVersions, isAppVersion } from "../src/lib/app-version";
import { getAppReleases, setAppRelease } from "../src/lib/app-release";

test("compareVersions compares numerically, part by part", () => {
  assert.ok(compareVersions("1.3", "1.4") < 0);
  assert.ok(compareVersions("1.10", "1.9") > 0);
  assert.equal(compareVersions("1.3", "1.3.0"), 0);
  assert.ok(compareVersions("2", "1.99") > 0);
  assert.ok(compareVersions("1.4-dev", "1.3") > 0);
});

test("isAppVersion accepts dotted numbers only", () => {
  for (const ok of ["1", "1.4", "10.2.3", "1.2.3.4"]) assert.ok(isAppVersion(ok), ok);
  for (const bad of ["", "1.", "v1.4", "1.4-beta", "1..2", "1.2.3.4.5", 14]) assert.equal(isAppVersion(bad), false, String(bad));
});

test("a saved release is returned per platform with its store link", async () => {
  await setAppRelease("android", "9.9", true);
  const r = await getAppReleases();
  assert.equal(r.android?.version, "9.9");
  assert.equal(r.android?.force, true);
  assert.match(r.android?.storeUrl ?? "", /^https:\/\/play\.google\.com\/store\/apps\/details\?id=uz\.temdon\.imei$/);
  await setAppRelease("android", "1.3", false);
  assert.equal((await getAppReleases()).android?.force, false);
});

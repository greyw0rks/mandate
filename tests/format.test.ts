import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { test } from "node:test";
import { dateTime, longDate, monthYear, shortDate } from "../lib/format";

test("dates and timestamps render deterministically in UTC", () => {
  assert.equal(dateTime("2026-12-22T10:21:00.000Z"), "22 Dec · 10:21 UTC");
  assert.equal(dateTime("2026-12-22T23:30:00.000Z"), "22 Dec · 23:30 UTC");
  assert.equal(shortDate("2026-12-22T23:30:00.000Z"), "22 Dec");
  assert.equal(shortDate("2026-12-22"), "22 Dec");
  assert.equal(longDate("2026-12-22"), "22 Dec 2026");
  assert.equal(monthYear("2026-12-22"), "Dec 2026");
  assert.equal(dateTime("not-a-date"), "not-a-date");
});

test("formatting is identical across server and browser timezones", () => {
  const compiled = path.join(__dirname, "..", "lib", "format.js");
  const script = `
    const { dateTime, shortDate, longDate, monthYear } = require(process.argv[1]);
    const values = [
      "2026-12-22T10:21:00.000Z",
      "2026-12-22T23:30:00.000Z",
      "2026-12-22T00:15:00.000Z",
      "2026-12-22",
      "2027-01-01T00:05:00.000Z",
    ];
    console.log(JSON.stringify({
      dateTime: values.map((value) => dateTime(value)),
      shortDate: values.map((value) => shortDate(value)),
      longDate: values.map((value) => longDate(value)),
      monthYear: values.map((value) => monthYear(value)),
    }));
  `;
  const zones = ["UTC", "Africa/Lagos", "America/Los_Angeles", "Pacific/Kiritimati", "Pacific/Pago_Pago"];
  const outputs = zones.map((zone) =>
    execFileSync(process.execPath, ["-e", script, compiled], {
      env: { ...process.env, TZ: zone },
      encoding: "utf8",
    }).trim(),
  );
  for (const output of outputs) assert.equal(output, outputs[0]);
  assert.deepEqual(JSON.parse(outputs[0]), {
    dateTime: ["22 Dec · 10:21 UTC", "22 Dec · 23:30 UTC", "22 Dec · 00:15 UTC", "22 Dec · 00:00 UTC", "1 Jan · 00:05 UTC"],
    shortDate: ["22 Dec", "22 Dec", "22 Dec", "22 Dec", "1 Jan"],
    longDate: ["22 Dec 2026", "22 Dec 2026", "22 Dec 2026", "22 Dec 2026", "1 Jan 2027"],
    monthYear: ["Dec 2026", "Dec 2026", "Dec 2026", "Dec 2026", "Jan 2027"],
  });
});

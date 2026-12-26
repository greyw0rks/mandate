import assert from "node:assert/strict";
import test from "node:test";
import { newInvoice, samePurchase, confirmedReceipt, pendingInvoice, rememberInvoice } from "../lib/invoices";
import { billingPeriod } from "../lib/format";
import { validCadence, cadenceLabel } from "../lib/cadence";
import type { Charge } from "../lib/types";

test("fresh purchases never use the shared demo invoice", () => {
  const ids = new Set(Array.from({ length: 100 }, () => newInvoice("reel")));
  assert.equal(ids.size, 100);
  assert.ok(!ids.has("inv_reel_demo_001"));
});

test("receipt reconciliation requires the same confirmed purchase and amount", () => {
  const p = { invoiceId: newInvoice("reel"), merchantId: "reel", mandateId: "m1", amount: 15 };
  const c = { ...p, status: "confirmed" } as Charge;
  assert.equal(confirmedReceipt([c], p), c);
  assert.equal(confirmedReceipt([{ ...c, status: "declined" }], p), undefined);
  for (const changed of [{ merchantId: "stack" }, { amount: 40 }, { mandateId: "m2" }, { invoiceId: "other" }]) {
    assert.equal(samePurchase(c, { ...p, ...changed }), false);
  }
});

test("reload retains the unresolved invoice until reconciliation", () => {
  const values = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: (key: string) => values.get(key),
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  } });
  try {
    const purchase = { merchantId: "reel", mandateId: "m1", amount: 15, invoiceId: newInvoice("reel") };
    rememberInvoice("live", purchase);
    assert.deepEqual(pendingInvoice("live"), purchase);
    assert.equal(pendingInvoice("demo"), null);
    rememberInvoice("live", null);
    assert.equal(pendingInvoice("live"), null);
  } finally {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});

test("unsupported recurring terms are rejected, legacy records describe actual rules", () => {
  for (const days of [0, 14, 90, -1, 180, 30.5]) assert.equal(validCadence("fixed", days), false);
  for (const days of [30, 365]) assert.ok(validCadence("fixed", days));
  assert.ok(validCadence("one-time", 0));
  assert.ok(validCadence("agent", 0));
  assert.equal(cadenceLabel(90, "fixed"), "Monthly (UTC)");
});

test("calendar caps roll at UTC month and year boundaries including leap day", () => {
  assert.equal(billingPeriod(30, new Date("2028-02-29T23:59:59Z")), "2028-02");
  assert.equal(billingPeriod(30, new Date("2028-03-01T00:00:00Z")), "2028-03");
  assert.equal(billingPeriod(365, new Date("2028-12-31T23:59:59Z")), "2028");
  assert.equal(billingPeriod(365, new Date("2028-12-31T19:00:00-05:00")), "2029");
});

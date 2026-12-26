import assert from "node:assert/strict";
import { test } from "node:test";
import { ATOMIC_UNITS, roundAmount, toAmount, toAtomic } from "../lib/stellar/amounts";

test("whole and fractional USDC amounts convert to seven-decimal atomic units", () => {
  assert.equal(toAtomic(15), 150_000_000n);
  assert.equal(toAtomic("15.00"), 150_000_000n);
  assert.equal(toAtomic(15.01), 150_100_000n);
  assert.equal(toAtomic(0.0000001), 1n);
  assert.equal(toAtomic(14.9999999), 149_999_999n);
  assert.equal(toAtomic(0), 0n);
  assert.equal(ATOMIC_UNITS, 10_000_000n);
});

test("amounts with more than seven decimals are rejected, not rounded", () => {
  assert.throws(() => toAtomic(15.01000001), /at most seven decimal places/);
  assert.throws(() => toAtomic("15.000000001"), /at most seven decimal places/);
  assert.throws(() => toAtomic(15.01000000001), /at most seven decimal places/);
});

test("negative, non-numeric and infinite amounts are rejected", () => {
  assert.throws(() => toAtomic(-1), /non-negative/);
  assert.throws(() => toAtomic(Number.NaN), /non-negative/);
  assert.throws(() => toAtomic(Number.POSITIVE_INFINITY), /non-negative/);
  assert.throws(() => toAtomic("not-a-number"), /non-negative/);
});

test("atomic units round-trip back to USDC amounts", () => {
  assert.equal(toAmount(150_100_000n), 15.01);
  assert.equal(toAmount("150000000"), 15);
  assert.equal(toAmount(null), 0);
  assert.equal(toAmount(undefined), 0);
  assert.equal(roundAmount(15.01000004), 15.01);
});

test("15.00 and 15.01 are distinct at the contract boundary", () => {
  assert.equal(toAtomic(15.01) - toAtomic(15), 100_000n);
});

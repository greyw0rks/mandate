import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { checkRateLimit } from "../lib/stellar/rate-limit";

test("twelve attempts per minute are allowed, the thirteenth is blocked", () => {
  const key = `activation:test-${Date.now()}-a`;
  for (let index = 0; index < 12; index += 1) {
    const result = checkRateLimit(key, 12, 60_000);
    assert.equal(result.allowed, true);
    assert.equal(result.remaining, 11 - index);
    assert.equal(result.retryAfterSeconds, 0);
  }
  const blocked = checkRateLimit(key, 12, 60_000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds >= 1 && blocked.retryAfterSeconds <= 60);
});

test("buckets are isolated by key", () => {
  const key = `activation:test-${Date.now()}-b`;
  const other = `activation:test-${Date.now()}-c`;
  for (let index = 0; index < 12; index += 1) checkRateLimit(key, 12, 60_000);
  assert.equal(checkRateLimit(key, 12, 60_000).allowed, false);
  assert.equal(checkRateLimit(other, 12, 60_000).allowed, true);
});

test("attempts are allowed again after the window expires", () => {
  mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  try {
    const key = `activation:test-${Math.random()}`;
    for (let index = 0; index < 3; index += 1) {
      assert.equal(checkRateLimit(key, 3, 60_000).allowed, true);
    }
    assert.equal(checkRateLimit(key, 3, 60_000).allowed, false);
    mock.timers.tick(60_001);
    assert.equal(checkRateLimit(key, 3, 60_000).allowed, true);
  } finally {
    mock.timers.reset();
  }
});

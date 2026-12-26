import assert from "node:assert/strict";
import { test } from "node:test";
import { contractErrorCode, decodeContractError } from "../lib/stellar/contract-errors";

test("contract error codes are extracted from Stellar RPC messages", () => {
  assert.equal(contractErrorCode(new Error("HostError: Error(Contract, #11)")), 11);
  assert.equal(contractErrorCode("simulation failed: Contract, #25"), 25);
  assert.equal(contractErrorCode(new Error("network timeout")), undefined);
  assert.equal(contractErrorCode(undefined), undefined);
});

test("the release-critical contract errors map to the right user-facing codes", () => {
  assert.equal(decodeContractError(11).code, "over_limit");
  assert.equal(decodeContractError(12).code, "exact_amount");
  assert.equal(decodeContractError(16).code, "duplicate");
  assert.equal(decodeContractError(18).code, "duplicate");
  assert.equal(decodeContractError(19).code, "insufficient_funds");
  assert.equal(decodeContractError(25).code, "agent_budget");
  assert.equal(decodeContractError(26).code, "agent_limit");
  assert.equal(decodeContractError(27).code, "agent_approval");
});

test("every contract error code maps to a non-empty decline", () => {
  for (let code = 1; code <= 32; code += 1) {
    const decoded = decodeContractError(code);
    assert.ok(decoded.code.length > 0);
    assert.ok(decoded.title.length > 0);
    assert.ok(decoded.reason.length > 0);
  }
});

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  API_SCOPES,
  assertMerchantAccess,
  authorizeMerchant,
  authorizeOperator,
  hasScope,
  isSameOriginRequest,
  type MerchantIdentity,
} from "../lib/api-auth";

function request(headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/v1/me", { headers });
}

function keyRequest(key: string, extra: Record<string, string> = {}) {
  return request({ authorization: `Bearer ${key}`, ...extra });
}

function expectApiError(fn: () => unknown, status: number, code: string) {
  assert.throws(fn, (error: unknown) => {
    const candidate = error as { status?: number; code?: string };
    return candidate.status === status && candidate.code === code;
  });
}

beforeEach(() => {
  delete process.env.MANDATE_API_KEYS;
  delete process.env.MANDATE_API_KEY;
  delete process.env.MANDATE_API_MERCHANT;
  delete process.env.MANDATE_API_LABEL;
  delete process.env.MANDATE_REQUIRE_API_KEY;
});

test("JSON key list resolves merchant, label and scopes", () => {
  process.env.MANDATE_API_KEYS = JSON.stringify([
    {
      key: "mdt_test_reel_key",
      merchantId: "reel",
      label: "ReelRank integration key",
      scopes: ["charges:write", "charges:read"],
    },
  ]);
  const identity = authorizeMerchant(keyRequest("mdt_test_reel_key"), "charges:write");
  assert.equal(identity.kind, "api_key");
  assert.equal(identity.merchantId, "reel");
  assert.equal(identity.label, "ReelRank integration key");
  assert.deepEqual(identity.scopes, ["charges:write", "charges:read"]);
  assert.equal(identity.keyHint, "mdt_test_re…_key");
  assert.equal(hasScope(identity, "charges:write"), true);
  assert.equal(hasScope(identity, "mandates:write"), false);
});

test("keys without an explicit scope list receive the merchant defaults", () => {
  process.env.MANDATE_API_KEYS = JSON.stringify([
    { key: "mdt_test_default", merchantId: "quill" },
  ]);
  const identity = authorizeMerchant(keyRequest("mdt_test_default"));
  assert.equal(identity.merchantId, "quill");
  assert.equal(identity.scopes.includes("charges:write"), true);
  assert.equal(identity.scopes.includes("mandates:read"), true);
  assert.equal(identity.scopes.includes("activations:write"), true);
  assert.equal(identity.scopes.includes("mandates:write"), false);
  assert.equal(identity.scopes.includes("agents:write"), false);
});

test("unknown scopes are filtered and an explicit list never falls back to defaults", () => {
  process.env.MANDATE_API_KEYS = JSON.stringify([
    { key: "mdt_test_limited", merchantId: "reel", scopes: ["charges:read", "root:everything"] },
    { key: "mdt_test_empty", merchantId: "reel", scopes: ["bogus:scope"] },
  ]);
  const limited = authorizeMerchant(keyRequest("mdt_test_limited"));
  assert.deepEqual(limited.scopes, ["charges:read"]);
  const empty = authorizeMerchant(keyRequest("mdt_test_empty"));
  assert.deepEqual(empty.scopes, []);
  expectApiError(() => authorizeMerchant(keyRequest("mdt_test_empty"), "charges:read"), 403, "insufficient_scope");
});

test("compact key syntax parses merchant and pipe-separated scopes", () => {
  process.env.MANDATE_API_KEYS = "mdt_compact_a:stack:charges:write|charges:read;mdt_compact_b:quill:webhooks:read";
  const stack = authorizeMerchant(keyRequest("mdt_compact_a"), "charges:write");
  assert.equal(stack.merchantId, "stack");
  assert.deepEqual(stack.scopes, ["charges:write", "charges:read"]);
  const quill = authorizeMerchant(keyRequest("mdt_compact_b"), "webhooks:read");
  assert.equal(quill.merchantId, "quill");
  expectApiError(() => authorizeMerchant(keyRequest("mdt_compact_b"), "charges:write"), 403, "insufficient_scope");
});

test("single-key environment variables bind to the configured merchant", () => {
  process.env.MANDATE_API_KEY = "mdt_single_key";
  process.env.MANDATE_API_MERCHANT = "reel";
  const identity = authorizeMerchant(keyRequest("mdt_single_key"), "charges:write");
  assert.equal(identity.merchantId, "reel");
  assert.equal(identity.label, "reel integration key");
  assert.equal(identity.scopes.includes("mandates:write"), false);
});

test("unknown and missing keys are rejected", () => {
  process.env.MANDATE_API_KEYS = JSON.stringify([{ key: "mdt_real_key", merchantId: "reel" }]);
  expectApiError(() => authorizeMerchant(keyRequest("mdt_wrong_key")), 401, "invalid_api_key");
  expectApiError(() => authorizeMerchant(request()), 401, "unauthorized");
  expectApiError(() => authorizeMerchant(request({ origin: "https://evil.example" })), 401, "unauthorized");
});

test("same-origin browser requests resolve to the bundled operator session", () => {
  const viaFetchSite = authorizeMerchant(request({ "sec-fetch-site": "same-origin" }), "mandates:write");
  assert.equal(viaFetchSite.kind, "operator");
  assert.equal(viaFetchSite.merchantId, null);
  assert.deepEqual(viaFetchSite.scopes, [...API_SCOPES]);

  const viaOrigin = authorizeMerchant(request({ host: "localhost:3000", origin: "http://localhost:3000" }));
  assert.equal(viaOrigin.kind, "operator");

  const viaReferer = authorizeMerchant(request({ host: "mandate.example", referer: "https://mandate.example/app" }));
  assert.equal(viaReferer.kind, "operator");

  assert.equal(isSameOriginRequest(request({ host: "localhost:3000", origin: "https://evil.example" })), false);
  assert.equal(isSameOriginRequest(request({ host: "localhost:3000", origin: "not a url" })), false);
});

test("MANDATE_REQUIRE_API_KEY disables the same-origin operator shortcut", () => {
  process.env.MANDATE_REQUIRE_API_KEY = "true";
  expectApiError(
    () => authorizeMerchant(request({ "sec-fetch-site": "same-origin" })),
    401,
    "unauthorized",
  );
});

test("operator-only endpoints reject merchant API keys", () => {
  process.env.MANDATE_API_KEYS = JSON.stringify([
    { key: "mdt_merchant_key", merchantId: "reel", scopes: ["charges:write", "mandates:write"] },
  ]);
  const operator = authorizeOperator(request({ "sec-fetch-site": "same-origin" }));
  assert.equal(operator.kind, "operator");
  expectApiError(() => authorizeOperator(keyRequest("mdt_merchant_key")), 403, "operator_only");
});

test("masked and other-merchant identities are rejected by assertMerchantAccess", () => {
  const reel: MerchantIdentity = {
    kind: "api_key",
    merchantId: "reel",
    label: "ReelRank",
    scopes: ["charges:write"],
    keyHint: "mdt_…",
  };
  const operator: MerchantIdentity = {
    kind: "operator",
    merchantId: null,
    label: "operator",
    scopes: [...API_SCOPES],
    keyHint: null,
  };
  assert.doesNotThrow(() => assertMerchantAccess(reel, "reel"));
  assert.doesNotThrow(() => assertMerchantAccess(operator, "quill"));
  expectApiError(() => assertMerchantAccess(reel, "quill"), 403, "merchant_mismatch");
});

test("operator identities satisfy every scope", () => {
  const operator: MerchantIdentity = {
    kind: "operator",
    merchantId: null,
    label: "operator",
    scopes: [],
    keyHint: null,
  };
  for (const scope of API_SCOPES) {
    assert.equal(hasScope(operator, scope), true);
  }
});

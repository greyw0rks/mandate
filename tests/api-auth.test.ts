import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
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
import { generateApiKey } from "../lib/api-key-crypto";

function request(headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/v1/me", { headers });
}

function keyRequest(key: string, extra: Record<string, string> = {}) {
  return request({ authorization: `Bearer ${key}`, ...extra });
}

async function expectApiError(fn: () => unknown, status: number, code: string) {
  await assert.rejects(
    async () => {
      await fn();
    },
    (error: unknown) => {
      const candidate = error as { status?: number; code?: string };
      return candidate.status === status && candidate.code === code;
    },
  );
}

beforeEach(() => {
  delete process.env.MANDATE_API_KEYS;
  delete process.env.MANDATE_API_KEY;
  delete process.env.MANDATE_API_MERCHANT;
  delete process.env.MANDATE_API_LABEL;
  delete process.env.MANDATE_REQUIRE_API_KEY;
  delete process.env.CONVEX_URL;
  delete process.env.NEXT_PUBLIC_CONVEX_URL;
  process.env.MANDATE_JOURNAL_FILE = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), "mandate-auth-")),
    "journal.json",
  );
});

test("JSON key list resolves merchant, label and scopes", async () => {
  process.env.MANDATE_API_KEYS = JSON.stringify([
    {
      key: "mdt_test_reel_key",
      merchantId: "reel",
      label: "ReelRank integration key",
      scopes: ["charges:write", "charges:read"],
    },
  ]);
  const identity = await authorizeMerchant(keyRequest("mdt_test_reel_key"), "charges:write");
  assert.equal(identity.kind, "api_key");
  assert.equal(identity.merchantId, "reel");
  assert.equal(identity.label, "ReelRank integration key");
  assert.deepEqual(identity.scopes, ["charges:write", "charges:read"]);
  assert.equal(identity.keyHint, "mdt_test_re…_key");
  assert.equal(hasScope(identity, "charges:write"), true);
  assert.equal(hasScope(identity, "mandates:write"), false);
});

test("keys without an explicit scope list receive the merchant defaults", async () => {
  process.env.MANDATE_API_KEYS = JSON.stringify([
    { key: "mdt_test_default", merchantId: "quill" },
  ]);
  const identity = await authorizeMerchant(keyRequest("mdt_test_default"));
  assert.equal(identity.merchantId, "quill");
  assert.equal(identity.scopes.includes("charges:write"), true);
  assert.equal(identity.scopes.includes("mandates:read"), true);
  assert.equal(identity.scopes.includes("activations:write"), true);
  assert.equal(identity.scopes.includes("mandates:write"), false);
  assert.equal(identity.scopes.includes("agents:write"), false);
});

test("unknown scopes are filtered and an explicit list never falls back to defaults", async () => {
  process.env.MANDATE_API_KEYS = JSON.stringify([
    { key: "mdt_test_limited", merchantId: "reel", scopes: ["charges:read", "root:everything"] },
    { key: "mdt_test_empty", merchantId: "reel", scopes: ["bogus:scope"] },
  ]);
  const limited = await authorizeMerchant(keyRequest("mdt_test_limited"));
  assert.deepEqual(limited.scopes, ["charges:read"]);
  const empty = await authorizeMerchant(keyRequest("mdt_test_empty"));
  assert.deepEqual(empty.scopes, []);
  await expectApiError(
    () => authorizeMerchant(keyRequest("mdt_test_empty"), "charges:read"),
    403,
    "insufficient_scope",
  );
});

test("compact key syntax parses merchant and pipe-separated scopes", async () => {
  process.env.MANDATE_API_KEYS = "mdt_compact_a:stack:charges:write|charges:read;mdt_compact_b:quill:webhooks:read";
  const stack = await authorizeMerchant(keyRequest("mdt_compact_a"), "charges:write");
  assert.equal(stack.merchantId, "stack");
  assert.deepEqual(stack.scopes, ["charges:write", "charges:read"]);
  const quill = await authorizeMerchant(keyRequest("mdt_compact_b"), "webhooks:read");
  assert.equal(quill.merchantId, "quill");
  await expectApiError(
    () => authorizeMerchant(keyRequest("mdt_compact_b"), "charges:write"),
    403,
    "insufficient_scope",
  );
});

test("single-key environment variables bind to the configured merchant", async () => {
  process.env.MANDATE_API_KEY = "mdt_single_key";
  process.env.MANDATE_API_MERCHANT = "reel";
  const identity = await authorizeMerchant(keyRequest("mdt_single_key"), "charges:write");
  assert.equal(identity.merchantId, "reel");
  assert.equal(identity.label, "reel integration key");
  assert.equal(identity.scopes.includes("mandates:write"), false);
});

test("hashed console keys authenticate and revoked keys stop working", async () => {
  const generated = generateApiKey();
  const journalFile = process.env.MANDATE_JOURNAL_FILE as string;
  const writeKeys = (active: boolean) =>
    fs.writeFileSync(
      journalFile,
      JSON.stringify({
        version: 1,
        apiKeys: [
          {
            id: generated.id,
            merchantId: "quill",
            label: "Console key",
            scopes: ["charges:read"],
            secretHash: generated.secretHash,
            keyHint: generated.keyHint,
            active,
            createdAt: new Date().toISOString(),
            createdBy: "operator",
          },
        ],
      }),
    );
  writeKeys(true);
  const identity = await authorizeMerchant(keyRequest(generated.key), "charges:read");
  assert.equal(identity.kind, "api_key");
  assert.equal(identity.merchantId, "quill");
  assert.equal(identity.label, "Console key");
  assert.equal(identity.scopes.includes("charges:write"), false);
  await expectApiError(
    () => authorizeMerchant(keyRequest(generated.key), "charges:write"),
    403,
    "insufficient_scope",
  );
  writeKeys(false);
  await expectApiError(
    () => authorizeMerchant(keyRequest(generated.key)),
    401,
    "invalid_api_key",
  );
});

test("unknown and missing keys are rejected", async () => {
  process.env.MANDATE_API_KEYS = JSON.stringify([{ key: "mdt_real_key", merchantId: "reel" }]);
  await expectApiError(() => authorizeMerchant(keyRequest("mdt_wrong_key")), 401, "invalid_api_key");
  await expectApiError(() => authorizeMerchant(request()), 401, "unauthorized");
  await expectApiError(
    () => authorizeMerchant(request({ origin: "https://evil.example" })),
    401,
    "unauthorized",
  );
});

test("same-origin browser requests resolve to the bundled operator session", async () => {
  const viaFetchSite = await authorizeMerchant(request({ "sec-fetch-site": "same-origin" }), "mandates:write");
  assert.equal(viaFetchSite.kind, "operator");
  assert.equal(viaFetchSite.merchantId, null);
  assert.deepEqual(viaFetchSite.scopes, [...API_SCOPES]);

  const viaOrigin = await authorizeMerchant(request({ host: "localhost:3000", origin: "http://localhost:3000" }));
  assert.equal(viaOrigin.kind, "operator");

  const viaReferer = await authorizeMerchant(request({ host: "mandate.example", referer: "https://mandate.example/app" }));
  assert.equal(viaReferer.kind, "operator");

  assert.equal(isSameOriginRequest(request({ host: "localhost:3000", origin: "https://evil.example" })), false);
  assert.equal(isSameOriginRequest(request({ host: "localhost:3000", origin: "not a url" })), false);
});

test("MANDATE_REQUIRE_API_KEY disables the same-origin operator shortcut", async () => {
  process.env.MANDATE_REQUIRE_API_KEY = "true";
  await expectApiError(
    () => authorizeMerchant(request({ "sec-fetch-site": "same-origin" })),
    401,
    "unauthorized",
  );
});

test("operator-only endpoints reject merchant API keys", async () => {
  process.env.MANDATE_API_KEYS = JSON.stringify([
    { key: "mdt_merchant_key", merchantId: "reel", scopes: ["charges:write", "mandates:write"] },
  ]);
  const operator = await authorizeOperator(request({ "sec-fetch-site": "same-origin" }));
  assert.equal(operator.kind, "operator");
  await expectApiError(
    () => authorizeOperator(keyRequest("mdt_merchant_key")),
    403,
    "operator_only",
  );
});

test("masked and other-merchant identities are rejected by assertMerchantAccess", async () => {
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
  await expectApiError(() => assertMerchantAccess(reel, "quill"), 403, "merchant_mismatch");
});

test("operator identities satisfy every scope", async () => {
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

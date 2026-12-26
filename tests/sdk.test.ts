import test from "node:test";
import assert from "node:assert/strict";
import {
  MandateApiError,
  MandateClient,
  isMandateApiError,
  signMandateWebhook,
  verifyMandateWebhook,
} from "../packages/sdk/src/index";
import {
  buildMandateCheckoutUrl,
  formatPaymentCode,
  isValidPaymentCode,
  normalizePaymentCode,
  startCheckout,
} from "../packages/checkout/src/index";
import { MandateAgent } from "../packages/agent/src/index";

test("payment code helpers normalize, format and validate 16 digits", () => {
  assert.equal(normalizePaymentCode("1234 5678-9012 3456"), "1234567890123456");
  assert.equal(formatPaymentCode("1234567890123456"), "1234 5678 9012 3456");
  assert.equal(isValidPaymentCode("1234 5678 9012 3456"), true);
  assert.equal(isValidPaymentCode("1234 5678"), false);
  assert.equal(formatPaymentCode("short"), "short");
});

test("MandateClient sends bearer auth and parses JSON", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return new Response(
      JSON.stringify({
        ok: true,
        mode: "live",
        webhookSigning: { header: "X-Mandate-Signature", format: "", algorithm: "", payload: "" },
        account: { type: "api_key", merchantId: "reelrank", label: "Test", scopes: [], keyHint: null },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  const client = new MandateClient({
    baseUrl: "https://mandate.example/",
    apiKey: "mdt_live_test",
    fetchImpl,
  });
  const me = await client.me();
  assert.equal(me.account.merchantId, "reelrank");
  assert.equal(calls[0].url, "https://mandate.example/api/v1/me");
  const headers = new Headers(calls[0].init?.headers);
  assert.equal(headers.get("authorization"), "Bearer mdt_live_test");
});

test("MandateClient raises MandateApiError for error envelopes", async () => {
  const fetchImpl = (async () =>
    new Response(
      JSON.stringify({ ok: false, error: { code: "insufficient_scope", message: "Missing scope." } }),
      { status: 403, headers: { "content-type": "application/json" } },
    )) as typeof fetch;
  const client = new MandateClient({ baseUrl: "https://mandate.example", fetchImpl });
  await assert.rejects(
    () => client.listMandates(),
    (error: unknown) =>
      isMandateApiError(error) &&
      error instanceof MandateApiError &&
      error.status === 403 &&
      error.code === "insufficient_scope",
  );
});

test("verifyMandateWebhook accepts valid signatures and rejects tampering", async () => {
  const secret = "whsec_test_secret";
  const timestamp = 1_800_000_000;
  const body = JSON.stringify({ id: "evt_1", type: "charge.confirmed" });
  const signature = await signMandateWebhook(secret, timestamp, body);
  const header = `t=${timestamp},v1=${signature}`;

  const valid = await verifyMandateWebhook({
    secret,
    header,
    body,
    now: timestamp * 1000,
  });
  assert.equal(valid.valid, true);

  const tampered = await verifyMandateWebhook({
    secret,
    header,
    body: body.replace("confirmed", "declined"),
    now: timestamp * 1000,
  });
  assert.deepEqual(tampered, { valid: false, reason: "signature_mismatch", timestamp });

  const expired = await verifyMandateWebhook({
    secret,
    header,
    body,
    now: (timestamp + 900) * 1000,
  });
  assert.equal(expired.valid, false);
  if (!expired.valid) assert.equal(expired.reason, "timestamp_out_of_tolerance");

  const malformed = await verifyMandateWebhook({
    secret,
    header: "v1=abc",
    body,
    now: timestamp * 1000,
  });
  assert.equal(malformed.valid, false);
  if (!malformed.valid) assert.equal(malformed.reason, "missing_timestamp");
});

test("buildMandateCheckoutUrl embeds a normalized payment code", () => {
  const url = buildMandateCheckoutUrl({
    baseUrl: "https://mandate.example/",
    merchantId: "reelrank",
    code: "1234567890123456",
  });
  assert.equal(
    url,
    "https://mandate.example/checkout/reelrank?code=1234+5678+9012+3456",
  );
});

test("MandateAgent pre-checks budgets before calling purchase", async () => {
  let purchaseCalls = 0;
  const client = {
    getAgentBudget: async () => ({
      ok: true as const,
      agentId: "agt_dev_01",
      budget: 30,
      spent: 25,
      remaining: 5,
      agent: {},
    }),
    agentPurchase: async () => {
      purchaseCalls += 1;
      return {
        ok: true,
        status: "confirmed",
        code: "approved",
        title: "Approved",
        reason: "ok",
        balanceAfter: 0,
        merchantBalanceAfter: 0,
      };
    },
  } as unknown as MandateClient;

  const agent = new MandateAgent({ client, agentId: "agt_dev_01" });
  const tooMuch = await agent.checkBudget(10);
  assert.equal(tooMuch.allowed, false);

  const declined = await agent.purchaseWithinBudget({ amount: 10 });
  assert.equal(declined.ok, false);
  assert.equal(declined.code, "agent_budget");
  assert.equal(purchaseCalls, 0);

  const allowed = await agent.purchaseWithinBudget({ amount: 4 });
  assert.equal(allowed.ok, true);
  assert.equal(purchaseCalls, 1);
});

test("startCheckout requests a merchant activation and returns a hosted URL", async () => {
  const requests: unknown[] = [];
  const client = {
    requestActivation: async (input: unknown) => {
      requests.push(input);
      return {
        ok: true as const,
        activation: {
          id: "act_123",
          code: "1234567890123456",
          merchantId: "reelrank",
        },
      };
    },
  } as unknown as MandateClient;

  const started = await startCheckout(client, {
    merchantId: "reelrank",
    baseUrl: "https://mandate.example",
    code: "1234-5678-9012-3456",
  });
  assert.equal(started.displayCode, "1234 5678 9012 3456");
  assert.equal(started.activationId, "act_123");
  assert.ok(started.checkoutUrl?.includes("/checkout/reelrank"));
  assert.deepEqual(requests[0], { code: "1234567890123456", merchantId: "reelrank" });
});

import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";

const BASE = process.env.MANDATE_BASE_URL || "http://localhost:3000";

// A hosted server cannot deliver to a listener on the developer's loopback.
const callback = process.env.MANDATE_TEST_HOOK_URL;
const portOverride = Number(process.env.MANDATE_TEST_HOOK_PORT ?? 0);
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(BASE).hostname) && !callback) {
  throw new Error("Hosted verification requires MANDATE_TEST_HOOK_URL and MANDATE_TEST_HOOK_PORT. See docs/judging.md.");
}
if (callback && (new URL(callback).protocol !== "https:" || !Number.isInteger(portOverride) ||
    portOverride < 1 || portOverride > 65535)) {
  throw new Error("Forward a dedicated HTTPS callback to a valid local test port.");
}

function loadKey() {
  if (process.env.MANDATE_API_KEY) return process.env.MANDATE_API_KEY;
  try {
    const source = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
    const line = source
      .split(/\r?\n/)
      .find((entry) => entry.startsWith("MANDATE_API_KEYS="));
    if (!line) return "";
    const raw = line.slice("MANDATE_API_KEYS=".length).trim();
    const unwrapped = raw.startsWith("'") || raw.startsWith('"')
      ? raw.slice(1, -1).replaceAll("\\'", "'")
      : raw;
    const parsed = JSON.parse(unwrapped);
    return Array.isArray(parsed) && parsed[0]?.key ? String(parsed[0].key) : "";
  } catch {
    return "";
  }
}

const key = loadKey();
if (!key) {
  console.error("No MANDATE_API_KEY found in env or .env.local MANDATE_API_KEYS.");
  process.exit(1);
}

const results = [];
function check(name, condition, detail = "") {
  results.push({ name, ok: Boolean(condition), detail });
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function api(path, init = {}) {
  const response = await fetch(`${BASE}${path}`, init);
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { response, body };
}

const anonymous = await api("/api/v1/me");
check("unauthenticated /me returns 401", anonymous.response.status === 401, anonymous.body?.error?.code);

const badKey = await api("/api/v1/me", { headers: { Authorization: "Bearer mdt_live_not_a_real_key" } });
check("unknown key returns 401", badKey.response.status === 401, badKey.body?.error?.code);

const me = await api("/api/v1/me", { headers: { Authorization: `Bearer ${key}` } });
check(
  "valid key resolves merchant and scopes",
  me.response.status === 200 && me.body?.account?.type === "api_key" && String(me.body?.account?.merchantId).length > 0,
  `${me.body?.account?.merchantId} · ${me.body?.account?.keyHint}`,
);
const merchantId = me.body?.account?.merchantId;
const scopes = Array.isArray(me.body?.account?.scopes) ? me.body.account.scopes : [];
const authHeaders = { Authorization: `Bearer ${key}` };
const jsonHeaders = { ...authHeaders, "Content-Type": "application/json" };

const status = await api("/api/v1/chain/status");
check("chain status is reachable", status.response.status === 200 && status.body?.mode === "live", status.body?.mode);

const snapshot = await api("/api/v1/chain/snapshot");
const mandates = snapshot.body?.state?.mandates ?? [];
const charges = snapshot.body?.state?.charges ?? [];
const merchantMandate = mandates.find(
  (mandate) => mandate.merchantId === merchantId && mandate.status === "active" && !mandate.agentId,
);
check("live snapshot exposes an active merchant mandate", Boolean(merchantMandate), merchantMandate?.id);

const listedMandates = await api("/api/v1/mandates", { headers: authHeaders });
check(
  "GET /mandates lists only the calling merchant's mandates",
  listedMandates.response.status === 200 &&
    Array.isArray(listedMandates.body?.mandates) &&
    listedMandates.body.mandates.length > 0 &&
    listedMandates.body.mandates.every((mandate) => mandate.merchantId === merchantId) &&
    listedMandates.body.mandates.some((mandate) => mandate.id === merchantMandate?.id),
  `${listedMandates.body?.mandates?.length ?? 0} mandates`,
);

const listedCharges = await api("/api/v1/charges", { headers: authHeaders });
check(
  "GET /charges lists only the calling merchant's charges",
  listedCharges.response.status === 200 &&
    Array.isArray(listedCharges.body?.charges) &&
    listedCharges.body.charges.length > 0 &&
    listedCharges.body.charges.every((charge) => charge.merchantId === merchantId),
  `${listedCharges.body?.charges?.length ?? 0} charges`,
);

const crossMerchant = await api(`/api/v1/mandates/${merchantMandate?.id ?? "missing"}`, {
  headers: { Authorization: `Bearer ${key}` },
});
check(
  "merchant owns its mandate through GET /mandates/:id",
  crossMerchant.response.status === 200 && crossMerchant.body?.mandate?.merchantId === merchantId,
  String(crossMerchant.response.status),
);

const otherMandate = mandates.find(
  (mandate) => mandate.merchantId !== merchantId && mandate.status !== "revoked",
);
if (otherMandate) {
  const foreignMandate = await api(`/api/v1/mandates/${otherMandate.id}`, { headers: authHeaders });
  check(
    "merchant key cannot read another merchant's mandate",
    foreignMandate.response.status === 403 && foreignMandate.body?.error?.code === "merchant_mismatch",
    foreignMandate.body?.error?.code,
  );
} else {
  check("another merchant's mandate available for isolation check", false);
}

const foreignCharge = charges.find((charge) => charge.merchantId !== merchantId);
if (foreignCharge) {
  const foreignChargeResult = await api(`/api/v1/charges/${foreignCharge.id}`, { headers: authHeaders });
  check(
    "merchant key cannot read another merchant's charge",
    foreignChargeResult.response.status === 403 &&
      foreignChargeResult.body?.error?.code === "merchant_mismatch",
    foreignChargeResult.body?.error?.code,
  );
} else {
  check("another merchant's charge available for isolation check", false);
}

const otherMerchant = ["quill", "stack"].find((candidate) => candidate !== merchantId) ?? "quill";
const crossCharge = await api("/api/v1/charges", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    mandateId: merchantMandate?.id ?? "missing",
    merchantId: otherMerchant,
    invoiceId: "inv_cross_merchant_probe",
    amount: 1,
  }),
});
check(
  "merchant key cannot charge another merchant",
  crossCharge.response.status === 403 && crossCharge.body?.error?.code === "merchant_mismatch",
  crossCharge.body?.error?.code,
);

const vaultMutation = await api("/api/v1/vault", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ action: "withdraw", amount: 1 }),
});
check(
  "merchant key cannot mutate the customer vault",
  vaultMutation.response.status === 403 && vaultMutation.body?.error?.code === "operator_only",
  vaultMutation.body?.error?.code,
);

const batchMutation = await api("/api/v1/settlements/batch", {
  method: "POST",
  headers: authHeaders,
});
check(
  "merchant key cannot trigger a multi-merchant settlement batch",
  batchMutation.response.status === 403 && batchMutation.body?.error?.code === "operator_only",
  batchMutation.body?.error?.code,
);

const pauseTarget = scopes.includes("mandates:write") ? otherMandate : merchantMandate;
const pauseExpected = scopes.includes("mandates:write") ? "merchant_mismatch" : "insufficient_scope";
const pauseAttempt = await api(`/api/v1/mandates/${pauseTarget?.id ?? "missing"}/pause`, {
  method: "POST",
  headers: authHeaders,
});
check(
  "merchant key cannot pause a mandate outside its authority",
  pauseAttempt.response.status === 403 && pauseAttempt.body?.error?.code === pauseExpected,
  pauseAttempt.body?.error?.code,
);

const patchAttempt = await api(`/api/v1/mandates/${pauseTarget?.id ?? "missing"}`, {
  method: "PATCH",
  headers: jsonHeaders,
  body: JSON.stringify({ maxAmount: 1 }),
});
check(
  "merchant key cannot edit a mandate outside its authority",
  patchAttempt.response.status === 403 && patchAttempt.body?.error?.code === pauseExpected,
  patchAttempt.body?.error?.code,
);

const agentId = snapshot.body?.state?.agents?.[0]?.id ?? "agt_verify_missing";
const agentPurchaseAttempt = await api(`/api/v1/agents/${agentId}/purchase`, {
  method: "POST",
  headers: jsonHeaders,
  body: JSON.stringify({ merchantId: otherMerchant, amount: 1 }),
});
const agentPurchaseExpected = scopes.includes("agents:write") ? "merchant_mismatch" : "insufficient_scope";
check(
  "merchant key cannot submit an agent purchase for another merchant",
  agentPurchaseAttempt.response.status === 403 &&
    agentPurchaseAttempt.body?.error?.code === agentPurchaseExpected,
  agentPurchaseAttempt.body?.error?.code,
);

const badJson = await api("/api/v1/charges", {
  method: "POST",
  headers: jsonHeaders,
  body: "{not-json",
});
check(
  "malformed JSON returns 400 invalid_json",
  badJson.response.status === 400 && badJson.body?.error?.code === "invalid_json",
  badJson.body?.error?.code,
);

const shortCode = await api("/api/v1/activations", {
  method: "POST",
  headers: { ...jsonHeaders, "x-forwarded-for": "198.51.100.11" },
  body: JSON.stringify({ code: "1234" }),
});
check(
  "incomplete payment code returns 400 invalid_code",
  shortCode.response.status === 400 && shortCode.body?.error?.code === "invalid_code",
  shortCode.body?.error?.code,
);

const unknownCode = await api("/api/v1/activations", {
  method: "POST",
  headers: { ...jsonHeaders, "x-forwarded-for": "198.51.100.12" },
  body: JSON.stringify({ code: "0000000000000000" }),
});
check(
  "unknown payment code returns 404 not_found",
  unknownCode.response.status === 404 && unknownCode.body?.error?.code === "not_found",
  unknownCode.body?.error?.code,
);

const rateLimitIp = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
let rateLimitedAt = 0;
for (let attempt = 1; attempt <= 13; attempt += 1) {
  const response = await api("/api/v1/activations", {
    method: "POST",
    headers: { ...jsonHeaders, "x-forwarded-for": rateLimitIp },
    body: JSON.stringify({ code: "1111" }),
  });
  if (response.response.status === 429) {
    rateLimitedAt = attempt;
    check(
      "activation code attempts are rate limited at twelve per minute",
      attempt === 13 && response.body?.error?.code === "rate_limited",
      `attempt ${attempt} · ${response.body?.error?.code}`,
    );
    break;
  }
}
if (rateLimitedAt === 0) {
  check("activation code attempts are rate limited at twelve per minute", false, "no 429 returned");
}

const ownCharge = charges.find(
  (charge) => charge.merchantId === merchantId && charge.status === "confirmed" && charge.invoiceId,
);
if (ownCharge) {
  const replay = await api("/api/v1/charges", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      mandateId: ownCharge.mandateId,
      merchantId,
      invoiceId: ownCharge.invoiceId,
      amount: ownCharge.amount,
    }),
  });
  check(
    "invoice replay is idempotent",
    replay.response.status === 200 && replay.body?.status === "confirmed" && replay.body?.charge?.id === ownCharge.id,
    replay.body?.charge?.id ?? replay.body?.error?.code,
  );

  const conflict = await api("/api/v1/charges", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      mandateId: ownCharge.mandateId,
      merchantId,
      invoiceId: ownCharge.invoiceId,
      amount: ownCharge.amount + 1,
    }),
  });
  check("changed invoice terms return 409", conflict.response.status === 409, conflict.body?.error?.code);
} else {
  check("confirmed charge available for idempotency replay", false);
}

const balanceBefore = snapshot.body?.state?.vault?.available ?? 0;
const confirmedBefore = charges.filter(
  (charge) => charge.merchantId === merchantId && charge.status === "confirmed",
).length;
const invoicePrefix = `inv_verify_${Date.now()}`;
const overLimit = await api("/api/v1/charges", {
  method: "POST",
  headers: jsonHeaders,
  body: JSON.stringify({
    mandateId: merchantMandate?.id ?? "missing",
    merchantId,
    invoiceId: `${invoicePrefix}_40`,
    amount: 40,
  }),
});
check(
  "40.00 USDC charge is declined by the contract as over_limit",
  overLimit.response.status === 200 &&
    overLimit.body?.status === "declined" &&
    overLimit.body?.code === "over_limit",
  `${overLimit.body?.status} · ${overLimit.body?.code}`,
);

const justAboveLimit = await api("/api/v1/charges", {
  method: "POST",
  headers: jsonHeaders,
  body: JSON.stringify({
    mandateId: merchantMandate?.id ?? "missing",
    merchantId,
    invoiceId: `${invoicePrefix}_1501`,
    amount: (merchantMandate?.maxAmount ?? 15) + 0.01,
  }),
});
check(
  "charge one cent above the mandate limit is declined by the contract",
  justAboveLimit.response.status === 200 &&
    justAboveLimit.body?.status === "declined" &&
    justAboveLimit.body?.code === "over_limit",
  `${justAboveLimit.body?.status} · ${justAboveLimit.body?.code}`,
);

const afterDeclines = await api("/api/v1/chain/snapshot");
const chargesAfterDeclines = afterDeclines.body?.state?.charges ?? [];
const confirmedAfter = chargesAfterDeclines.filter(
  (charge) => charge.merchantId === merchantId && charge.status === "confirmed",
).length;
check(
  "declined charges leave vault balance and confirmed charge count unchanged",
  afterDeclines.body?.state?.vault?.available === balanceBefore && confirmedAfter === confirmedBefore,
  `vault ${balanceBefore} -> ${afterDeclines.body?.state?.vault?.available} · confirmed ${confirmedBefore} -> ${confirmedAfter}`,
);
check(
  "declined charge requests are recorded for the merchant ledger",
  chargesAfterDeclines.some(
    (charge) =>
      charge.merchantId === merchantId &&
      charge.status === "declined" &&
      charge.invoiceId === `${invoicePrefix}_40`,
  ),
);

let server = null;
let receiveResolve;
const received = new Promise((resolve) => {
  receiveResolve = resolve;
});
let receivedBody = "";
let receivedHeaders = null;
server = createServer((req, res) => {
  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => {
    receivedBody = Buffer.concat(chunks).toString("utf8");
    receivedHeaders = req.headers;
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ received: true }));
    receiveResolve();
  });
});
await new Promise((resolve) => server.listen(portOverride, "127.0.0.1", resolve));
const { port } = server.address();
const hookUrl = callback || `http://127.0.0.1:${port}/hook`;

const created = await api("/api/v1/webhooks", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ url: hookUrl, events: ["webhook.test", "charge.confirmed"] }),
});
check(
  "webhook endpoint registers and returns secret once",
  created.response.status === 200 &&
    Boolean(created.body?.secret) &&
    created.body?.endpoint?.url === hookUrl &&
    !("secret" in (created.body?.endpoint ?? {})),
  created.body?.endpoint?.id,
);

const listed = await api("/api/v1/webhooks", { headers: { Authorization: `Bearer ${key}` } });
check(
  "endpoint list omits the signing secret",
  listed.response.status === 200 && listed.body?.endpoints?.every((endpoint) => !("secret" in endpoint)),
);

const endpointId = created.body?.endpoint?.id;
if (endpointId) {
  const test = await api(`/api/v1/webhooks/${endpointId}/test`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
  });
  await Promise.race([received, new Promise((resolve) => setTimeout(resolve, 20000))]);
  const secret = created.body?.secret;
  const timestampHeader = receivedHeaders?.["x-mandate-timestamp"];
  const signatureHeader = receivedHeaders?.["x-mandate-signature"];
  const timestamp = String(signatureHeader || "").match(/t=(\d+)/)?.[1] ?? timestampHeader;
  const signature = String(signatureHeader || "").match(/v1=([a-f0-9]+)/)?.[1] ?? "";
  const expected = createHmac("sha256", secret).update(`${timestamp}.${receivedBody}`).digest("hex");
  check(
    "test event delivers with valid HMAC signature",
    test.response.status === 200 && test.body?.delivery?.status === "delivered" && expected === signature,
    test.body?.delivery?.status,
  );
  check(
    "delivery headers are present",
    Boolean(receivedHeaders?.["x-mandate-event-id"]) && Boolean(receivedHeaders?.["x-mandate-event"]),
    receivedHeaders?.["x-mandate-event"],
  );

  await api(`/api/v1/webhooks/${endpointId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${key}` },
  });
}

server.close();

const failed = results.filter((result) => !result.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed > 0 ? 1 : 0);

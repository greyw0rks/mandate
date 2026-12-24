import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";

const BASE = process.env.MANDATE_BASE_URL || "http://localhost:3000";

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

const status = await api("/api/v1/chain/status");
check("chain status is reachable", status.response.status === 200 && status.body?.mode === "live", status.body?.mode);

const snapshot = await api("/api/v1/chain/snapshot");
const mandates = snapshot.body?.state?.mandates ?? [];
const charges = snapshot.body?.state?.charges ?? [];
const merchantMandate = mandates.find(
  (mandate) => mandate.merchantId === merchantId && mandate.status === "active" && !mandate.agentId,
);
check("live snapshot exposes an active merchant mandate", Boolean(merchantMandate), merchantMandate?.id);

const crossMerchant = await api(`/api/v1/mandates/${merchantMandate?.id ?? "missing"}`, {
  headers: { Authorization: `Bearer ${key}` },
});
check(
  "merchant owns its mandate through GET /mandates/:id",
  crossMerchant.response.status === 200 && crossMerchant.body?.mandate?.merchantId === merchantId,
  String(crossMerchant.response.status),
);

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
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const hookUrl = `http://127.0.0.1:${port}/hook`;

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
  await Promise.race([received, new Promise((resolve) => setTimeout(resolve, 5000))]);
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

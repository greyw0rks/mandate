export const WEBHOOK_SIGNATURE_HEADER = "X-Mandate-Signature";

export const WEBHOOK_EVENTS = [
  "mandate.created",
  "mandate.activation_requested",
  "mandate.activated",
  "mandate.updated",
  "mandate.paused",
  "mandate.resumed",
  "mandate.revoked",
  "charge.confirmed",
  "charge.declined",
  "settlement.completed",
  "agent.budget_exceeded",
  "webhook.test",
] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export interface MandateAccount {
  type: "api_key" | "operator";
  merchantId: string | null;
  label: string;
  scopes: string[];
  keyHint: string | null;
}

export interface MandateMeResponse {
  ok: true;
  mode: "live" | "sandbox";
  webhookSigning: {
    header: string;
    format: string;
    algorithm: string;
    payload: string;
  };
  account: MandateAccount;
}

export interface MandateSummary {
  id: string;
  code: string;
  merchantId: string;
  status: string;
  maxAmount: number;
  exactAmount?: number | null;
  intervalDays: number;
  intervalLabel: string;
  expiresAt: string;
  autoRenew: boolean;
  [key: string]: unknown;
}

export interface CreateMandateInput {
  merchantId: string;
  type: string;
  maxAmount: number;
  exactAmount?: number;
  intervalDays: number;
  intervalLabel: string;
  expiresAt: string;
  autoRenew: boolean;
  requireRenewalApproval?: boolean;
  billingDay?: number;
  totalCap?: number;
  maxCharges?: number;
  allowPriceIncrease?: boolean;
  description?: string;
  agentId?: string;
}

export interface MandatePatch {
  maxAmount?: number;
  exactAmount?: number | null;
  expiresAt?: string;
  autoRenew?: boolean;
}

export interface ChargeInput {
  mandateId: string;
  merchantId: string;
  amount: number;
  invoiceId?: string;
  source?: string;
  description?: string;
  customerApproved?: boolean;
}

export interface ChargeResult {
  ok: boolean;
  status: "confirmed" | "pending_confirmation" | "declined" | string;
  code: string;
  title: string;
  reason: string;
  charge?: Record<string, unknown>;
  txHash?: string;
  balanceAfter: number;
  merchantBalanceAfter: number;
  budgetRemainingAfter?: number;
  [key: string]: unknown;
}

export interface ActivationResult {
  ok: true;
  activation: {
    id: string;
    code: string;
    merchantId: string;
    status?: string;
    [key: string]: unknown;
  };
  mandate?: MandateSummary;
  [key: string]: unknown;
}

export interface WebhookEndpoint {
  id: string;
  merchantId: string;
  url: string;
  events: string[];
  active: boolean;
  createdAt: string;
}

export interface WebhookDelivery {
  id: string;
  endpointId: string;
  merchantId: string;
  event: string;
  eventId?: string;
  url: string;
  status: "delivered" | "failed" | "pending";
  attempts: number;
  maxAttempts?: number;
  nextAttemptAt?: number;
  statusCode?: number;
  error?: string;
  createdAt: string;
  deliveredAt?: string;
  payload?: unknown;
}

export interface Settlement {
  id: string;
  batchNo: string;
  kind: "batch" | "claim" | string;
  status: string;
  gross: number;
  paid: number;
  txHash: string;
  merchantIds: string[];
  chargeIds: string[];
  createdAt: string;
  [key: string]: unknown;
}

export interface AgentBudget {
  ok: true;
  agentId: string;
  budget: number;
  spent: number;
  remaining: number;
  agent: Record<string, unknown>;
}

export interface CreateAgentInput {
  name: string;
  role: string;
  description: string;
  monthlyBudget: number;
  perTransaction: number;
  approvalThreshold: number;
  allowlist: string[];
  categories: string[];
  expiresAt: string;
}

export interface ApiKeySummary {
  id: string;
  merchantId: string;
  label: string;
  scopes: string[];
  keyHint: string;
  active: boolean;
  createdAt: string | null;
  createdBy: string;
  source: "console" | "environment";
  revocable: boolean;
}

export interface AutomationRun {
  id: string;
  kind: string;
  status: string;
  detail: string;
  txHash?: string;
  batchNo?: string;
  startedAt: string;
  finishedAt: string;
}

export interface AutomationStatus {
  enabled: boolean;
  intervalMinutes: number;
  lastRun: AutomationRun | null;
}

export interface MandateClientOptions {
  baseUrl: string;
  apiKey?: string;
  headers?: Record<string, string>;
  fetchImpl?: typeof fetch;
}

export interface MandateRequestOptions {
  headers?: Record<string, string>;
  query?: Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
}

export class MandateApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "MandateApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function isMandateApiError(error: unknown): error is MandateApiError {
  return error instanceof MandateApiError;
}

function buildUrl(
  baseUrl: string,
  path: string,
  query?: MandateRequestOptions["query"],
): string {
  const normalized = baseUrl.replace(/\/+$/, "");
  const apiPath = path.startsWith("/api/") ? path : `/api/v1${path.startsWith("/") ? path : `/${path}`}`;
  const url = new URL(path.startsWith("http") ? path : `${normalized}${apiPath}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

export class MandateClient {
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly headers: Record<string, string>;
  private readonly fetchImpl: typeof fetch;

  constructor(options: MandateClientOptions) {
    if (!options?.baseUrl) throw new Error("MandateClient requires a baseUrl.");
    this.baseUrl = options.baseUrl;
    this.apiKey = options.apiKey;
    this.headers = options.headers ?? {};
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async request<T>(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    body?: unknown,
    options?: MandateRequestOptions,
  ): Promise<T> {
    const headers = new Headers({ accept: "application/json", ...this.headers });
    if (this.apiKey) headers.set("authorization", `Bearer ${this.apiKey}`);
    if (body !== undefined) headers.set("content-type", "application/json");
    for (const [key, value] of Object.entries(options?.headers ?? {})) headers.set(key, value);

    const response = await this.fetchImpl(buildUrl(this.baseUrl, path, options?.query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: options?.signal,
      cache: "no-store",
    });

    const text = await response.text();
    let payload: unknown = null;
    if (text) {
      try {
        payload = JSON.parse(text) as unknown;
      } catch {
        payload = null;
      }
    }
    if (!response.ok) {
      const record = payload as { error?: { code?: string; message?: string } } | null;
      throw new MandateApiError(
        response.status,
        record?.error?.code ?? `http_${response.status}`,
        record?.error?.message ?? `MANDATE API responded with HTTP ${response.status}.`,
        payload,
      );
    }
    return payload as T;
  }

  me(options?: MandateRequestOptions) {
    return this.request<MandateMeResponse>("GET", "/me", undefined, options);
  }

  listMandates(options?: MandateRequestOptions) {
    return this.request<{ ok: true; mandates: MandateSummary[] }>("GET", "/mandates", undefined, options);
  }

  createMandate(input: CreateMandateInput, options?: MandateRequestOptions) {
    return this.request<{ ok: true; mandate: MandateSummary; txHash?: string }>(
      "POST",
      "/mandates",
      input,
      options,
    );
  }

  getMandate(id: string, options?: MandateRequestOptions) {
    return this.request<{ ok: true; mandate: MandateSummary }>(
      "GET",
      `/mandates/${encodeURIComponent(id)}`,
      undefined,
      options,
    );
  }

  updateMandate(id: string, patch: MandatePatch, options?: MandateRequestOptions) {
    return this.request<{ ok: true; mandate: MandateSummary; txHash?: string }>(
      "PATCH",
      `/mandates/${encodeURIComponent(id)}`,
      patch,
      options,
    );
  }

  pauseMandate(id: string, options?: MandateRequestOptions) {
    return this.request<{ ok: true; mandate: MandateSummary; txHash?: string }>(
      "POST",
      `/mandates/${encodeURIComponent(id)}/pause`,
      {},
      options,
    );
  }

  resumeMandate(id: string, options?: MandateRequestOptions) {
    return this.request<{ ok: true; mandate: MandateSummary; txHash?: string }>(
      "POST",
      `/mandates/${encodeURIComponent(id)}/resume`,
      {},
      options,
    );
  }

  revokeMandate(id: string, options?: MandateRequestOptions) {
    return this.request<{ ok: true; mandate: MandateSummary; txHash?: string }>(
      "POST",
      `/mandates/${encodeURIComponent(id)}/revoke`,
      {},
      options,
    );
  }

  approveRenewal(id: string, options?: MandateRequestOptions) {
    return this.request<ChargeResult>(
      "POST",
      `/mandates/${encodeURIComponent(id)}/renewal`,
      {},
      options,
    );
  }

  listCharges(options?: MandateRequestOptions) {
    return this.request<{ ok: true; charges: Array<Record<string, unknown>> }>(
      "GET",
      "/charges",
      undefined,
      options,
    );
  }

  createCharge(input: ChargeInput, options?: MandateRequestOptions) {
    return this.request<ChargeResult>("POST", "/charges", input, options);
  }

  getCharge(id: string, options?: MandateRequestOptions) {
    return this.request<{ ok: true; charge: Record<string, unknown> }>(
      "GET",
      `/charges/${encodeURIComponent(id)}`,
      undefined,
      options,
    );
  }

  requestActivation(input: { code: string; merchantId?: string }, options?: MandateRequestOptions) {
    return this.request<ActivationResult>("POST", "/activations", input, options);
  }

  approveActivation(
    id: string,
    input: { merchantId?: string; accountRef?: string } = {},
    options?: MandateRequestOptions,
  ) {
    return this.request<{ ok: true; mandate: MandateSummary; txHash?: string }>(
      "POST",
      `/activations/${encodeURIComponent(id)}/approve`,
      input,
      options,
    );
  }

  listWebhooks(options?: MandateRequestOptions) {
    return this.request<{ ok: true; endpoints: WebhookEndpoint[] }>(
      "GET",
      "/webhooks",
      undefined,
      options,
    );
  }

  createWebhook(
    input: { url: string; events?: string[]; merchantId?: string; description?: string },
    options?: MandateRequestOptions,
  ) {
    return this.request<{ ok: true; endpoint: WebhookEndpoint; secret: string }>(
      "POST",
      "/webhooks",
      input,
      options,
    );
  }

  deleteWebhook(id: string, options?: MandateRequestOptions) {
    return this.request<{ ok: true }>(
      "DELETE",
      `/webhooks/${encodeURIComponent(id)}`,
      undefined,
      options,
    );
  }

  testWebhook(id: string, options?: MandateRequestOptions) {
    return this.request<{ ok: true; delivery: WebhookDelivery }>(
      "POST",
      `/webhooks/${encodeURIComponent(id)}/test`,
      {},
      options,
    );
  }

  listWebhookDeliveries(limit = 50, options?: MandateRequestOptions) {
    return this.request<{ ok: true; deliveries: WebhookDelivery[] }>(
      "GET",
      "/webhooks/deliveries",
      undefined,
      { ...options, query: { limit, ...options?.query } },
    );
  }

  retryWebhookDelivery(id: string, options?: MandateRequestOptions) {
    return this.request<{ ok: true; delivery: WebhookDelivery }>(
      "POST",
      `/webhooks/deliveries/${encodeURIComponent(id)}/retry`,
      {},
      options,
    );
  }

  listSettlements(options?: MandateRequestOptions) {
    return this.request<{ ok: true; settlements: Settlement[] }>(
      "GET",
      "/settlements",
      undefined,
      options,
    );
  }

  claimSettlement(merchantId: string, options?: MandateRequestOptions) {
    return this.request<{ ok: true; settlement: Settlement; txHash?: string }>(
      "POST",
      "/settlements/claim",
      { merchantId },
      options,
    );
  }

  createSettlementBatch(options?: MandateRequestOptions) {
    return this.request<{ ok: true; settlement: Settlement; txHash?: string }>(
      "POST",
      "/settlements/batch",
      {},
      options,
    );
  }

  settlementAutomation(options?: MandateRequestOptions) {
    return this.request<{ ok: true; automation: AutomationStatus }>(
      "GET",
      "/settlements/automation",
      undefined,
      options,
    );
  }

  listAgents(options?: MandateRequestOptions) {
    return this.request<{ ok: true; agents: Array<Record<string, unknown>> }>(
      "GET",
      "/agents",
      undefined,
      options,
    );
  }

  createAgent(input: CreateAgentInput, options?: MandateRequestOptions) {
    return this.request<{ ok: true; agent: Record<string, unknown> }>(
      "POST",
      "/agents",
      input,
      options,
    );
  }

  getAgentBudget(id: string, options?: MandateRequestOptions) {
    return this.request<AgentBudget>(
      "GET",
      `/agents/${encodeURIComponent(id)}/budget`,
      undefined,
      options,
    );
  }

  agentPurchase(
    id: string,
    input: { amount: number; merchantId?: string; description?: string },
    options?: MandateRequestOptions,
  ) {
    return this.request<ChargeResult>(
      "POST",
      `/agents/${encodeURIComponent(id)}/purchase`,
      input,
      options,
    );
  }

  approveAgentActivity(id: string, activityId: string, options?: MandateRequestOptions) {
    return this.request<ChargeResult>(
      "POST",
      `/agents/${encodeURIComponent(id)}/approve`,
      { activityId },
      options,
    );
  }

  declineAgentActivity(id: string, activityId: string, options?: MandateRequestOptions) {
    return this.request<{ ok: true }>(
      "POST",
      `/agents/${encodeURIComponent(id)}/decline`,
      { activityId },
      options,
    );
  }

  revokeAgent(id: string, options?: MandateRequestOptions) {
    return this.request<{ ok: true; txHash?: string }>(
      "POST",
      `/agents/${encodeURIComponent(id)}/revoke`,
      {},
      options,
    );
  }

  listApiKeys(options?: MandateRequestOptions) {
    return this.request<{ ok: true; keys: ApiKeySummary[] }>(
      "GET",
      "/keys",
      undefined,
      options,
    );
  }

  createApiKey(
    input: { merchantId?: string; label?: string; scopes?: string[] },
    options?: MandateRequestOptions,
  ) {
    return this.request<{ ok: true; key: string; apiKey: ApiKeySummary }>(
      "POST",
      "/keys",
      input,
      options,
    );
  }

  revokeApiKey(id: string, options?: MandateRequestOptions) {
    return this.request<{ ok: true; apiKey: ApiKeySummary }>(
      "DELETE",
      `/keys/${encodeURIComponent(id)}`,
      undefined,
      options,
    );
  }

  getVault(options?: MandateRequestOptions) {
    return this.request<{ ok: true; mode: string; vault: Record<string, unknown>; chain: Record<string, unknown> }>(
      "GET",
      "/vault",
      undefined,
      options,
    );
  }

  vaultAction(
    action: "deposit" | "withdraw",
    amount: number,
    options?: MandateRequestOptions,
  ) {
    return this.request<Record<string, unknown>>("POST", "/vault", { action, amount }, options);
  }
}

export function createMandateClient(options: MandateClientOptions): MandateClient {
  return new MandateClient(options);
}

export interface VerifyMandateWebhookOptions {
  secret: string;
  header: string | null | undefined;
  body: string;
  toleranceSeconds?: number;
  now?: number;
}

export type MandateWebhookVerification =
  | {
      valid: true;
      timestamp: number;
      signature: string;
    }
  | {
      valid: false;
      reason:
        | "malformed_header"
        | "missing_timestamp"
        | "missing_signature"
        | "timestamp_out_of_tolerance"
        | "signature_mismatch";
      timestamp?: number;
    };

const encoder = new TextEncoder();

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle) {
    throw new Error("Web Crypto is required to sign or verify MANDATE webhooks.");
  }
  const key = await cryptoApi.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await cryptoApi.subtle.sign("HMAC", key, encoder.encode(message));
  return toHex(signature);
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return diff === 0;
}

export async function signMandateWebhook(
  secret: string,
  timestamp: number,
  body: string,
): Promise<string> {
  return hmacSha256Hex(secret, `${timestamp}.${body}`);
}

export async function verifyMandateWebhook(
  options: VerifyMandateWebhookOptions,
): Promise<MandateWebhookVerification> {
  const rawHeader = options.header?.trim();
  if (!rawHeader) return { valid: false, reason: "malformed_header" };

  const parts = rawHeader.split(",").map((part) => part.trim()).filter(Boolean);
  let timestamp: number | null = null;
  let signature: string | null = null;
  for (const part of parts) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key === "t" && /^\d+$/.test(value)) timestamp = Number(value);
    if (key === "v1" && /^[0-9a-f]+$/i.test(value)) signature = value.toLowerCase();
  }
  if (timestamp === null) return { valid: false, reason: "missing_timestamp" };
  if (!signature) return { valid: false, reason: "missing_signature" };

  const tolerance = Math.max(0, options.toleranceSeconds ?? 300);
  const nowSeconds = Math.floor((options.now ?? Date.now()) / 1000);
  if (Math.abs(nowSeconds - timestamp) > tolerance) {
    return { valid: false, reason: "timestamp_out_of_tolerance", timestamp };
  }

  const expected = await hmacSha256Hex(options.secret, `${timestamp}.${options.body}`);
  if (!constantTimeEqual(expected, signature)) {
    return { valid: false, reason: "signature_mismatch", timestamp };
  }
  return { valid: true, timestamp, signature };
}

export type Asset = "USDC";

export type MandateStatus =
  | "active"
  | "paused"
  | "pending_activation"
  | "revoked"
  | "expired"
  | "completed";

export type PaymentType =
  | "one-time"
  | "fixed"
  | "variable"
  | "agent"
  | "conditional";

export type ChargeStatus = "confirmed" | "declined" | "pending";

export interface Merchant {
  id: string;
  name: string;
  product: string;
  category: string;
  price: number;
  intervalLabel: string;
  intervalDays: number;
  payoutAddress: string;
  accent: string;
  description: string;
}

export interface Mandate {
  id: string;
  code: string;
  merchantId: string;
  category: string;
  type: PaymentType;
  maxAmount: number;
  exactAmount?: number;
  asset: Asset;
  intervalDays: number;
  intervalLabel: string;
  nextCharge: string;
  expiresAt: string;
  status: MandateStatus;
  autoRenew: boolean;
  requireRenewalApproval?: boolean;
  totalSpent: number;
  createdAt: string;
  billingDay?: number;
  agentId?: string;
  accountRef?: string;
  lastChargePeriod?: string;
  totalCap?: number;
  maxCharges?: number;
  allowPriceIncrease?: boolean;
  description?: string;
}

export interface Charge {
  id: string;
  mandateId: string;
  merchantId: string;
  customerId: string;
  amount: number;
  asset: Asset;
  status: ChargeStatus;
  invoiceId: string;
  billingPeriod: string;
  txHash: string;
  createdAt: string;
  settled: boolean;
  settlementBatch?: string;
  reason?: string;
  source: "checkout" | "renewal" | "agent" | "playground" | "seed";
  description?: string;
  fee?: number;
  netAmount?: number;
}

export interface SettlementPayout {
  merchantId: string;
  amount: number;
  status: "settled" | "pending" | "failed";
  txHash: string;
}

export interface Settlement {
  id: string;
  batchNo: string;
  kind: "batch" | "claim";
  status: "settled" | "pending" | "failed";
  chargeIds: string[];
  merchantIds: string[];
  gross: number;
  adjustments: number;
  paid: number;
  payouts: SettlementPayout[];
  txHash: string;
  createdAt: string;
}

export interface VaultTransaction {
  id: string;
  type: "deposit" | "withdrawal" | "charge" | "settlement";
  amount: number;
  asset: Asset;
  status: "confirmed" | "pending";
  counterparty: string;
  txHash: string;
  createdAt: string;
}

export interface VaultState {
  available: number;
  pending: number;
  lifetime: number;
  lowBalanceThreshold: number;
  transactions: VaultTransaction[];
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  description: string;
  publicKey: string;
  status: "active" | "revoked";
  monthlyBudget: number;
  perTransaction: number;
  approvalThreshold: number;
  spent: number;
  allowlist: string[];
  categories: string[];
  expiresAt: string;
  childMandateIds: string[];
  lastActive: string;
  avatarTone: string;
}

export interface AgentActivity {
  id: string;
  agentId: string;
  kind: "purchase" | "declined" | "approval" | "revoked" | "mandate";
  title: string;
  detail: string;
  amount?: number;
  merchantId?: string;
  status: "confirmed" | "declined" | "pending";
  createdAt: string;
  txHash?: string;
}

export interface Metrics {
  monthlyCommitments: number;
  paidThisMonth: number;
  monthlyBaseline: number;
  paidBaseline: number;
}

export interface LedgerState {
  version: number;
  merchants: Merchant[];
  mandates: Mandate[];
  charges: Charge[];
  settlements: Settlement[];
  vault: VaultState;
  agents: Agent[];
  agentActivity: AgentActivity[];
  metrics: Metrics;
  nextBatchNo: number;
}

export interface ChainInvariant {
  tokenBalance: number;
  liabilities: number;
  customerAvailable: number;
  merchantEntitlements: number;
  platformFees: number;
  reserved: number;
  balanced: boolean;
}

export interface ChainStatus {
  mode: "demo" | "live";
  configured: boolean;
  network: string;
  signingMode?: "local" | "remote";
  networkPassphrase?: string;
  rpcUrl?: string;
  contractId?: string;
  tokenId?: string;
  customerAddress?: string;
  feeBps?: number;
  platformFees?: number;
  invariant?: ChainInvariant;
  latestLedger?: number;
  indexedAt?: string;
  lastError?: string;
}

export interface ChainPresence {
  mode: "demo" | "live";
  configured: boolean;
  network: string;
  signingMode?: "local" | "remote";
  networkPassphrase?: string;
  rpcUrl?: string;
  contractId?: string;
  tokenId?: string;
  customerAddress?: string;
}

export interface ChargeInput {
  mandateId: string;
  merchantId: string;
  amount: number;
  invoiceId?: string;
  source?: Charge["source"];
  description?: string;
  customerApproved?: boolean;
}

export interface ChargeResult {
  ok: boolean;
  status: ChargeStatus;
  code:
    | "approved"
    | "over_limit"
    | "duplicate"
    | "unauthorized"
    | "revoked"
    | "paused"
    | "expired"
    | "not_activated"
    | "insufficient_funds"
    | "agent_budget"
    | "agent_allowlist"
    | "agent_limit"
    | "agent_approval"
    | "charge_limit"
    | "price_increase"
    | "exact_amount"
    | "renewal_approval"
    | "pending_confirmation"
    | "invalid";
  title: string;
  reason: string;
  charge?: Charge;
  balanceAfter: number;
  merchantBalanceAfter: number;
  budgetRemainingAfter?: number;
}

export interface CreateMandateInput {
  merchantId: string;
  type: PaymentType;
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

export type WebhookEventType =
  | "mandate.created"
  | "mandate.activation_requested"
  | "mandate.activated"
  | "mandate.updated"
  | "mandate.paused"
  | "mandate.resumed"
  | "mandate.revoked"
  | "charge.confirmed"
  | "charge.declined"
  | "settlement.completed"
  | "agent.budget_exceeded"
  | "webhook.test";

export interface WebhookEndpoint {
  id: string;
  merchantId: string;
  url: string;
  secret: string;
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
  payload: unknown;
  attemptLog?: WebhookAttempt[];
}

export interface WebhookAttempt {
  attempt: number;
  at: string;
  delivered: boolean;
  statusCode?: number;
  error?: string;
}

export interface StoredApiKeyRecord {
  id: string;
  merchantId: string;
  label: string;
  scopes: string[];
  secretHash: string;
  keyHint: string;
  active: boolean;
  createdAt: string;
  createdBy: string;
  revokedAt?: string;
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
  revokedAt?: string;
  source: "console" | "environment";
  revocable: boolean;
}

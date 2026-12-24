import { MERCHANTS } from "@/lib/data";
import type {
  Agent,
  AgentActivity,
  ChainInvariant,
  ChainStatus,
  Charge,
  LedgerState,
  Mandate,
  MandateStatus,
  Merchant,
  PaymentType,
  Settlement,
  VaultState,
  VaultTransaction,
} from "@/lib/types";
import { toAmount } from "./amounts";
import type { ChainConfig } from "./config";
import type { LiveJournal } from "./journal";

export interface RawMerchantRecord {
  id: string;
  caller: string;
  payout: string;
  name: string;
  category: string;
  active: boolean;
}

export interface RawVaultRecord {
  available: bigint;
  lifetime_deposited: bigint;
  lifetime_withdrawn: bigint;
}

export interface RawMandateRecord {
  id: string;
  code: string;
  customer: string;
  merchant_id: string;
  payment_type: number;
  max_amount: bigint;
  exact_amount: bigint | null;
  interval_days: number;
  next_charge_at: bigint;
  expires_at: bigint;
  status: number;
  auto_renew: boolean;
  require_renewal_approval: boolean;
  total_spent: bigint;
  total_cap: bigint | null;
  max_charges: number | null;
  charges_count: number;
  allow_price_increase: boolean;
  last_charge_amount: bigint;
  last_charge_at: bigint;
  last_charge_period: number;
  billing_day: number;
  agent_id: string | null;
  created_at: bigint;
  account_ref: string;
  description: string;
  renewal_approved: boolean;
  renewal_approved_amount: bigint;
}

export interface RawChargeRecord {
  id: string;
  mandate_id: string;
  merchant_id: string;
  customer: string;
  amount: bigint;
  fee: bigint;
  net_amount: bigint;
  invoice_id: string;
  billing_period: number;
  settled: boolean;
  settlement_batch: string;
  timestamp: bigint;
  source: number;
  description: string;
}

export interface RawAgentRecord {
  id: string;
  owner: string;
  name: string;
  role: string;
  description: string;
  public_key: string;
  status: number;
  monthly_budget: bigint;
  per_transaction: bigint;
  approval_threshold: bigint;
  spent: bigint;
  budget_period: number;
  allowlist: string[];
  categories: string[];
  expires_at: bigint;
  child_mandate_ids: string[];
  last_active: bigint;
  created_at: bigint;
}

export interface RawPayoutRecord {
  merchant_id: string;
  amount: bigint;
}

export interface RawSettlementRecord {
  id: string;
  batch_no: string;
  kind: number;
  status: number;
  charge_ids: string[];
  merchant_ids: string[];
  payouts: RawPayoutRecord[];
  gross: bigint;
  paid: bigint;
  timestamp: bigint;
}

export interface RawInvariantRecord {
  token_balance: bigint;
  liabilities: bigint;
  customer_available: bigint;
  merchant_entitlements: bigint;
  platform_fees: bigint;
  reserved: bigint;
  balanced: boolean;
}

export interface RawSnapshot {
  merchants: RawMerchantRecord[];
  mandates: RawMandateRecord[];
  charges: RawChargeRecord[];
  agents: RawAgentRecord[];
  settlements: RawSettlementRecord[];
  vault: RawVaultRecord;
  invariant: RawInvariantRecord;
  feeBps: number;
  platformFees: bigint;
  latestLedger?: number;
  latestCloseTime?: number;
}

function isoFromUnix(value: bigint | number): string {
  return new Date(Number(value) * 1000).toISOString();
}

function dateFromUnix(value: bigint | number): string {
  return isoFromUnix(value).slice(0, 10);
}

export function periodForTimestamp(timestamp: number, intervalDays: number): number {
  if (intervalDays === 0) return 0;
  const date = new Date(timestamp * 1000);
  if (intervalDays >= 180) return date.getUTCFullYear();
  return date.getUTCFullYear() * 100 + (date.getUTCMonth() + 1);
}

export function formatPeriod(period: number, intervalDays: number): string {
  if (!period) return "—";
  if (intervalDays >= 180 || period < 10_000) return String(period);
  const year = Math.floor(period / 100);
  const month = period % 100;
  return `${year}-${String(month).padStart(2, "0")}`;
}

function formatCode(code: string): string {
  const digits = code.replace(/\D/g, "");
  if (digits.length !== 16) return code;
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}

function shortAddress(address: string): string {
  if (address.length <= 10) return address;
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

function mapStatus(status: number, expiresAt: number, now: number): MandateStatus {
  if (status === 0) return expiresAt <= now ? "expired" : "pending_activation";
  if (status === 1) return expiresAt <= now ? "expired" : "active";
  if (status === 2) return "paused";
  if (status === 3) return "revoked";
  if (status === 4) return "completed";
  return "expired";
}

function mapPaymentType(type: number): PaymentType {
  if (type === 0) return "one-time";
  if (type === 1) return "fixed";
  if (type === 2) return "variable";
  if (type === 3) return "agent";
  return "conditional";
}

function intervalLabel(intervalDays: number, paymentType: PaymentType): string {
  if (paymentType === "one-time") return "One-time";
  if (paymentType === "agent") return "Per purchase";
  if (intervalDays === 30) return "Monthly";
  if (intervalDays === 365) return "Yearly";
  return intervalDays > 0 ? `Every ${intervalDays} days` : "Per charge";
}

function mapChargeSource(source: number): Charge["source"] {
  if (source === 1) return "renewal";
  if (source === 2) return "agent";
  if (source === 3) return "playground";
  return "checkout";
}

export function mapMerchants(records: RawMerchantRecord[]): Merchant[] {
  return records
    .filter((record) => record.id)
    .map((record) => {
      const seed = MERCHANTS.find((merchant) => merchant.id === record.id);
      return {
        id: record.id,
        name: seed?.name || record.name || record.id,
        product: seed?.product ?? `${record.category || "Registered"} merchant`,
        category: record.category || seed?.category || "General",
        price: seed?.price ?? 0,
        intervalLabel: seed?.intervalLabel ?? "Per charge",
        intervalDays: seed?.intervalDays ?? 0,
        payoutAddress: record.payout,
        accent: seed?.accent ?? "#A2CE73",
        description:
          seed?.description ??
          `${record.name || record.id} is registered in the MANDATE contract on Stellar testnet.`,
      } satisfies Merchant;
    });
}

export function mapMandate(
  record: RawMandateRecord,
  merchants: Merchant[],
  now: number,
): Mandate {
  const merchant = merchants.find((item) => item.id === record.merchant_id);
  const type = mapPaymentType(Number(record.payment_type));
  const intervalDays = Number(record.interval_days);
  return {
    id: record.id,
    code: formatCode(record.code),
    merchantId: record.merchant_id,
    category: merchant?.category ?? "General",
    type,
    maxAmount: toAmount(record.max_amount),
    exactAmount:
      record.exact_amount === null || record.exact_amount === undefined
        ? undefined
        : toAmount(record.exact_amount),
    asset: "USDC",
    intervalDays,
    intervalLabel: intervalLabel(intervalDays, type),
    nextCharge:
      record.next_charge_at > 0n
        ? dateFromUnix(record.next_charge_at)
        : dateFromUnix(record.expires_at),
    expiresAt: dateFromUnix(record.expires_at),
    status: mapStatus(Number(record.status), Number(record.expires_at), now),
    autoRenew: Boolean(record.auto_renew),
    requireRenewalApproval: Boolean(record.require_renewal_approval),
    totalSpent: toAmount(record.total_spent),
    createdAt: isoFromUnix(record.created_at),
    billingDay: Number(record.billing_day) > 0 ? Number(record.billing_day) : undefined,
    agentId: record.agent_id ?? undefined,
    accountRef: record.account_ref || undefined,
    lastChargePeriod:
      Number(record.last_charge_period) > 0
        ? formatPeriod(Number(record.last_charge_period), intervalDays)
        : undefined,
    totalCap:
      record.total_cap === null || record.total_cap === undefined
        ? undefined
        : toAmount(record.total_cap),
    maxCharges:
      record.max_charges === null || record.max_charges === undefined
        ? undefined
        : Number(record.max_charges),
    allowPriceIncrease: Boolean(record.allow_price_increase),
    description: record.description || undefined,
  };
}

export function mapChargeRecord(
  record: RawChargeRecord,
  config: ChainConfig,
  journal: LiveJournal,
): Charge {
  const txHash = journal.txHashes[`charge:${record.id}`] ?? "";
  return {
    id: record.id,
    mandateId: record.mandate_id,
    merchantId: record.merchant_id,
    customerId: record.customer === config.customer.publicKey() ? "me" : shortAddress(record.customer),
    amount: toAmount(record.amount),
    fee: toAmount(record.fee),
    netAmount: toAmount(record.net_amount),
    asset: "USDC",
    status: "confirmed",
    invoiceId: record.invoice_id,
    billingPeriod: formatPeriod(Number(record.billing_period), 30),
    txHash,
    createdAt: isoFromUnix(record.timestamp),
    settled: Boolean(record.settled),
    settlementBatch: record.settlement_batch || undefined,
    source: mapChargeSource(Number(record.source)),
    description: record.description || undefined,
  };
}

export function mapSettlementRecord(
  record: RawSettlementRecord,
  journal: LiveJournal,
): Settlement {
  const txHash = journal.txHashes[`settlement:${record.id}`] ?? "";
  return {
    id: record.id,
    batchNo: record.batch_no,
    kind: Number(record.kind) === 1 ? "claim" : "batch",
    status: Number(record.status) === 1 ? "settled" : "pending",
    chargeIds: record.charge_ids ?? [],
    merchantIds: record.merchant_ids ?? [],
    gross: toAmount(record.gross),
    adjustments: 0,
    paid: toAmount(record.paid),
    payouts: (record.payouts ?? []).map((payout) => ({
      merchantId: payout.merchant_id,
      amount: toAmount(payout.amount),
      status: "settled",
      txHash,
    })),
    txHash,
    createdAt: isoFromUnix(record.timestamp),
  };
}

export function mapAgentRecord(
  record: RawAgentRecord,
  now: number,
): Agent {
  const currentPeriod = periodForTimestamp(now, 30);
  const spent =
    Number(record.budget_period) === currentPeriod ? toAmount(record.spent) : 0;
  return {
    id: record.id,
    name: record.name,
    role: record.role,
    description: record.description,
    publicKey: record.public_key,
    status: Number(record.status) === 1 ? "active" : "revoked",
    monthlyBudget: toAmount(record.monthly_budget),
    perTransaction: toAmount(record.per_transaction),
    approvalThreshold: toAmount(record.approval_threshold),
    spent,
    allowlist: record.allowlist ?? [],
    categories: record.categories ?? [],
    expiresAt: dateFromUnix(record.expires_at),
    childMandateIds: record.child_mandate_ids ?? [],
    lastActive: isoFromUnix(record.last_active),
    avatarTone: "#A2CE73",
  };
}

export function mapInvariant(record: RawInvariantRecord): ChainInvariant {
  return {
    tokenBalance: toAmount(record.token_balance),
    liabilities: toAmount(record.liabilities),
    customerAvailable: toAmount(record.customer_available),
    merchantEntitlements: toAmount(record.merchant_entitlements),
    platformFees: toAmount(record.platform_fees),
    reserved: toAmount(record.reserved),
    balanced: Boolean(record.balanced),
  };
}

function nextBatchNo(settlements: Settlement[]): number {
  const highest = settlements.reduce((maximum, settlement) => {
    const match = settlement.batchNo.match(/\d+/);
    return Math.max(maximum, match ? Number(match[0]) : 0);
  }, 0);
  return highest + 1;
}

export interface MappedSnapshot {
  state: LedgerState;
  chain: ChainStatus;
}

export function mapSnapshot(
  raw: RawSnapshot,
  journal: LiveJournal,
  config: ChainConfig,
  now: number,
): MappedSnapshot {
  const merchants = mapMerchants(raw.merchants ?? []);
  const mandates = (raw.mandates ?? []).map((record) => mapMandate(record, merchants, now));
  const confirmedCharges = (raw.charges ?? []).map((record) =>
    mapChargeRecord(record, config, journal),
  );
  const declinedCharges = journal.declinedCharges.map((charge) => ({ ...charge }));
  const chargeIds = new Set(confirmedCharges.map((charge) => charge.id));
  const charges = [
    ...confirmedCharges,
    ...declinedCharges.filter((charge) => !chargeIds.has(charge.id)),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const settlements = (raw.settlements ?? []).map((record) =>
    mapSettlementRecord(record, journal),
  );
  const agents = (raw.agents ?? []).map((record) => mapAgentRecord(record, now));
  const mandateById = new Map(mandates.map((mandate) => [mandate.id, mandate]));
  const merchantById = new Map(merchants.map((merchant) => [merchant.id, merchant]));

  const chargeTransactions: VaultTransaction[] = confirmedCharges.map((charge) => ({
    id: `vtx_${charge.id}`,
    type: "charge",
    amount: charge.amount,
    asset: "USDC",
    status: "confirmed",
    counterparty: merchantById.get(charge.merchantId)?.name ?? charge.merchantId,
    txHash: charge.txHash,
    createdAt: charge.createdAt,
  }));
  const transactionIds = new Set(journal.vaultTransactions.map((item) => item.id));
  const vaultTransactions = [
    ...journal.vaultTransactions,
    ...chargeTransactions.filter((item) => !transactionIds.has(item.id)),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const vault: VaultState = {
    available: toAmount(raw.vault?.available ?? 0n),
    pending: 0,
    lifetime: toAmount(raw.vault?.lifetime_deposited ?? 0n),
    lowBalanceThreshold: 150,
    transactions: vaultTransactions,
  };

  const chainAgentActivities: AgentActivity[] = confirmedCharges.flatMap((charge) => {
    const mandate = mandateById.get(charge.mandateId);
    if (!mandate?.agentId) return [];
    return [
      {
        id: `aat_${charge.id}`,
        agentId: mandate.agentId,
        kind: "purchase",
        title: merchantById.get(charge.merchantId)?.name ?? charge.merchantId,
        detail: charge.description ?? `Agent authorized ${charge.amount.toFixed(2)} USDC.`,
        amount: charge.amount,
        merchantId: charge.merchantId,
        status: "confirmed",
        createdAt: charge.createdAt,
        txHash: charge.txHash,
      },
    ];
  });
  const pendingActivities: AgentActivity[] = journal.pendingApprovals.map((approval) => ({
    id: approval.id,
    agentId: approval.agentId,
    kind: "approval",
    title: merchantById.get(approval.merchantId)?.name ?? approval.merchantId,
    detail: approval.description,
    amount: approval.amount,
    merchantId: approval.merchantId,
    status: "pending",
    createdAt: approval.createdAt,
  }));
  const activityIds = new Set<string>();
  const agentActivity = [
    ...journal.agentActivity,
    ...pendingActivities,
    ...chainAgentActivities,
  ]
    .filter((activity) => {
      if (activityIds.has(activity.id)) return false;
      activityIds.add(activity.id);
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const currentMonth = new Date(now * 1000).toISOString().slice(0, 7);
  const paidThisMonth = confirmedCharges
    .filter((charge) => charge.createdAt.slice(0, 7) === currentMonth)
    .reduce((sum, charge) => sum + charge.amount, 0);
  const monthlyCommitments = mandates
    .filter((mandate) => mandate.status === "active" && mandate.intervalDays > 0)
    .reduce(
      (sum, mandate) =>
        sum + (mandate.intervalDays >= 180 ? mandate.maxAmount / 12 : mandate.maxAmount),
      0,
    );

  const state: LedgerState = {
    version: 1,
    merchants,
    mandates,
    charges,
    settlements,
    vault,
    agents,
    agentActivity,
    metrics: {
      monthlyCommitments,
      paidThisMonth,
      monthlyBaseline: monthlyCommitments,
      paidBaseline: paidThisMonth,
    },
    nextBatchNo: nextBatchNo(settlements),
  };

  const chain: ChainStatus = {
    mode: "live",
    configured: true,
    network: "testnet",
    networkPassphrase: config.networkPassphrase,
    rpcUrl: config.rpcUrl,
    contractId: config.contractId,
    tokenId: config.tokenId,
    customerAddress: config.customer.publicKey(),
    feeBps: Number(raw.feeBps ?? 0),
    platformFees: toAmount(raw.platformFees ?? 0n),
    invariant: mapInvariant(raw.invariant),
    latestLedger: raw.latestLedger,
    indexedAt: new Date(now * 1000).toISOString(),
  };

  return { state, chain };
}

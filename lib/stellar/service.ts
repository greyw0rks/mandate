import { validCadence } from "../cadence";
import { randomBytes, randomInt } from "node:crypto";
import { Keypair, scValToNative } from "@stellar/stellar-sdk";
import { MERCHANTS } from "@/lib/data";
import type {
  Agent,
  AgentActivity,
  Charge,
  ChargeInput,
  ChargeResult,
  CreateAgentInput,
  CreateMandateInput,
  Mandate,
  Settlement,
  VaultTransaction,
} from "@/lib/types";
import { ApiError } from "./api-error";
import { toAmount, toAtomic } from "./amounts";
import {
  ChainCallError,
  invokeContract,
  latestLedger,
  ledgerTimestamp,
  readBatch,
  readContract,
  rpcServer,
} from "./client";
import { getChainConfig, merchantSigner, type ChainConfig } from "./config";
import {
  contractErrorCode,
  decodeContractError,
  type DecodedContractError,
} from "./contract-errors";
import {
  findOperationById,
  findOperationByInvoice,
  findPendingApproval,
  readJournal,
  recordAgentActivity,
  recordDeclinedCharge,
  recordTxHash,
  recordVaultTransaction,
  removePendingApproval,
  updateOperation,
  upsertPendingApproval,
  upsertOperation,
  type LiveJournal,
  type OperationRecord,
} from "./journal";
import {
  formatPeriod,
  mapAgentRecord,
  mapChargeRecord,
  mapInvariant,
  mapMandate,
  mapMerchants,
  mapSettlementRecord,
  mapSnapshot,
  periodForTimestamp,
  type RawAgentRecord,
  type RawChargeRecord,
  type RawInvariantRecord,
  type RawMandateRecord,
  type RawMerchantRecord,
  type RawSettlementRecord,
  type RawSnapshot,
  type RawVaultRecord,
} from "./mapper";
import {
  addressVal,
  agentInputVal,
  boolVal,
  i128Val,
  mandateInputVal,
  optionalVal,
  paymentTypeCode,
  sourceCode,
  stringVal,
  u32Val,
  u64Val,
  type AgentChildScVal,
} from "./scval";

function requireConfig(): ChainConfig {
  const config = getChainConfig();
  if (!config) {
    throw new ApiError(
      503,
      "live_not_configured",
      "Live chain mode is not configured. Set MANDATE_CHAIN_MODE=live and the contract variables.",
    );
  }
  return config;
}

function randomDigits(length: number): string {
  let value = "";
  for (let index = 0; index < length; index += 1) {
    value += randomInt(0, 10).toString();
  }
  return value;
}

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(3).toString("hex")}`;
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 18) || "agent";
}

function endOfDateUnix(value: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) {
    throw new ApiError(400, "invalid_date", "Dates must use YYYY-MM-DD.");
  }
  const timestamp = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    23,
    59,
    59,
  );
  if (!Number.isFinite(timestamp)) {
    throw new ApiError(400, "invalid_date", "The supplied date is invalid.");
  }
  return Math.floor(timestamp / 1000);
}

function nextChargeUnix(billingDay: number | undefined, now: number): number {
  const current = new Date(now * 1000);
  const day = Math.min(28, Math.max(1, billingDay ?? current.getUTCDate()));
  let candidate = Date.UTC(
    current.getUTCFullYear(),
    current.getUTCMonth(),
    day,
    12,
    0,
    0,
  );
  if (candidate / 1000 <= now) {
    candidate = Date.UTC(
      current.getUTCFullYear(),
      current.getUTCMonth() + 1,
      day,
      12,
      0,
      0,
    );
  }
  return Math.floor(candidate / 1000);
}

function merchantName(merchantId: string): string {
  return MERCHANTS.find((merchant) => merchant.id === merchantId)?.name ?? merchantId;
}

function mapMandateSummary(record: RawMandateRecord, now: number): Mandate {
  return mapMandate(record, MERCHANTS, now);
}

function chainErrorCode(error: unknown): number | undefined {
  if (error instanceof ChainCallError && error.contractCode) return error.contractCode;
  return contractErrorCode(error);
}

function operationalError(error: unknown): never {
  const code = chainErrorCode(error);
  if (code) {
    const decoded = decodeContractError(code);
    throw new ApiError(422, decoded.code, decoded.reason);
  }
  throw error;
}

async function readRawSnapshot(config: ChainConfig): Promise<RawSnapshot> {
  const customerAddress = config.customer.publicKey();
  const [values, latest] = await Promise.all([
    readBatch<unknown>(config, [
      { method: "merchants" },
      { method: "mandates" },
      { method: "charges" },
      { method: "agents" },
      { method: "settlements" },
      { method: "vault", args: [addressVal(customerAddress)] },
      { method: "invariant" },
      { method: "fee_bps" },
      { method: "platform_fees" },
    ]),
    latestLedger(config),
  ]);
  return {
    merchants: values[0] as RawMerchantRecord[],
    mandates: values[1] as RawMandateRecord[],
    charges: values[2] as RawChargeRecord[],
    agents: values[3] as RawAgentRecord[],
    settlements: values[4] as RawSettlementRecord[],
    vault: values[5] as RawVaultRecord,
    invariant: values[6] as RawInvariantRecord,
    feeBps: Number(values[7] ?? 0),
    platformFees: values[8] as bigint,
    latestLedger: Number(latest.sequence ?? 0),
    latestCloseTime: Number(latest.closeTime ?? 0),
  };
}

async function readMandateRaw(
  config: ChainConfig,
  mandateId: string,
): Promise<RawMandateRecord | null> {
  return readContract<RawMandateRecord | null>(config, "get_mandate", [
    stringVal(mandateId),
  ]);
}

async function readAgentRaw(
  config: ChainConfig,
  agentId: string,
): Promise<RawAgentRecord | null> {
  return readContract<RawAgentRecord | null>(config, "get_agent", [stringVal(agentId)]);
}

async function readVault(config: ChainConfig): Promise<RawVaultRecord> {
  return readContract<RawVaultRecord>(config, "vault", [
    addressVal(config.customer.publicKey()),
  ]);
}

async function readMerchantBalance(config: ChainConfig, merchantId: string): Promise<bigint> {
  return readContract<bigint>(config, "get_merchant_balance", [stringVal(merchantId)]);
}

async function readBalances(config: ChainConfig, merchantId: string) {
  const [vault, merchantBalance] = await Promise.all([
    readVault(config),
    readMerchantBalance(config, merchantId),
  ]);
  return {
    balanceAfter: toAmount(vault.available),
    merchantBalanceAfter: toAmount(merchantBalance),
  };
}

async function currentAgentRemaining(
  config: ChainConfig,
  agentId: string,
  now: number,
): Promise<number | undefined> {
  const agent = await readAgentRaw(config, agentId);
  if (!agent) return undefined;
  const currentPeriod = periodForTimestamp(now, 30);
  const spent = Number(agent.budget_period) === currentPeriod ? toAmount(agent.spent) : 0;
  return Math.max(0, toAmount(agent.monthly_budget) - spent);
}

function chargePeriodLabel(record: RawMandateRecord | null, now: number): string {
  if (!record) return "—";
  return formatPeriod(
    periodForTimestamp(now, Number(record.interval_days)),
    Number(record.interval_days),
  );
}

async function declineCharge(
  config: ChainConfig,
  rawMandate: RawMandateRecord | null,
  input: ChargeInput,
  decoded: DecodedContractError,
  now: number,
): Promise<ChargeResult> {
  const merchantId = input.merchantId || rawMandate?.merchant_id || "unknown";
  const charge: Charge = {
    id: newId("chg_dec"),
    mandateId: input.mandateId,
    merchantId,
    customerId: "me",
    amount: Number.isFinite(input.amount) ? input.amount : 0,
    asset: "USDC",
    status: "declined",
    invoiceId: input.invoiceId?.trim() || newId("inv"),
    billingPeriod: chargePeriodLabel(rawMandate, now),
    txHash: "",
    createdAt: new Date(now * 1000).toISOString(),
    settled: true,
    reason: decoded.reason,
    source: input.source ?? "checkout",
    description: input.description,
    fee: 0,
    netAmount: 0,
  };
  await recordDeclinedCharge(charge);
  let balances = { balanceAfter: 0, merchantBalanceAfter: 0 };
  try {
    balances = await readBalances(config, merchantId);
  } catch {
    balances = { balanceAfter: 0, merchantBalanceAfter: 0 };
  }
  const budgetRemainingAfter = rawMandate?.agent_id
    ? await currentAgentRemaining(config, rawMandate.agent_id, now).catch(() => undefined)
    : undefined;
  return {
    ok: false,
    status: "declined",
    code: decoded.code,
    title: decoded.title,
    reason: decoded.reason,
    charge,
    balanceAfter: balances.balanceAfter,
    merchantBalanceAfter: balances.merchantBalanceAfter,
    budgetRemainingAfter,
  };
}

function invalidChargeResult(
  rawMandate: RawMandateRecord | null,
  input: ChargeInput,
  decoded: DecodedContractError,
  now: number,
): ChargeResult {
  return {
    ok: false,
    status: "declined",
    code: decoded.code,
    title: decoded.title,
    reason: decoded.reason,
    balanceAfter: 0,
    merchantBalanceAfter: 0,
  };
}

function pendingChargeResult(
  input: ChargeInput,
  merchantId: string,
  chargeId: string,
  invoiceId: string,
  txHash: string,
  rawMandate: RawMandateRecord | null,
  now: number,
): ChargeResult {
  return {
    ok: false,
    status: "pending",
    code: "pending_confirmation",
    title: "Confirmation pending",
    reason: txHash
      ? `Transaction ${txHash} was submitted to Stellar and is still confirming. Retry the same invoice later — it cannot be charged twice.`
      : "The charge was submitted to Stellar and is still confirming. Retry the same invoice later — it cannot be charged twice.",
    charge: {
      id: chargeId,
      mandateId: input.mandateId,
      merchantId,
      customerId: "me",
      amount: Number.isFinite(input.amount) ? input.amount : 0,
      asset: "USDC",
      status: "pending",
      invoiceId,
      billingPeriod: chargePeriodLabel(rawMandate, now),
      txHash,
      createdAt: new Date(now * 1000).toISOString(),
      settled: false,
      source: input.source ?? "checkout",
      description: input.description,
      fee: 0,
      netAmount: 0,
    },
    balanceAfter: 0,
    merchantBalanceAfter: 0,
  };
}

async function confirmedChargeResult(
  config: ChainConfig,
  rawCharge: RawChargeRecord,
  merchantId: string,
  rawMandate: RawMandateRecord | null,
  now: number,
): Promise<ChargeResult> {
  const [balances, budgetRemainingAfter] = await Promise.all([
    readBalances(config, merchantId),
    rawMandate?.agent_id
      ? currentAgentRemaining(config, rawMandate.agent_id, now).catch(() => undefined)
      : Promise.resolve(undefined),
  ]);
  const charge = mapChargeRecord(rawCharge, config, await readJournal());
  return {
    ok: true,
    status: "confirmed",
    code: "approved",
    title: "Payment approved",
    reason: `${charge.amount.toFixed(2)} USDC charged to ${merchantName(merchantId)}.`,
    charge,
    balanceAfter: balances.balanceAfter,
    merchantBalanceAfter: balances.merchantBalanceAfter,
    budgetRemainingAfter,
  };
}

async function findConfirmedInvoiceCharge(
  config: ChainConfig,
  merchantId: string,
  invoiceId: string,
): Promise<RawChargeRecord | null> {
  const charges = await readContract<RawChargeRecord[]>(config, "charges");
  return (
    charges.find(
      (charge) => charge.merchant_id === merchantId && charge.invoice_id === invoiceId,
    ) ?? null
  );
}

async function resolveSubmittedCharge(
  config: ChainConfig,
  operation: OperationRecord,
): Promise<
  | { state: "confirmed"; charge: RawChargeRecord }
  | { state: "failed" }
  | { state: "pending" }
> {
  if (!operation.txHash) return { state: "pending" };
  const server = rpcServer(config);
  let result;
  try {
    result = await server.getTransaction(operation.txHash);
  } catch {
    return { state: "pending" };
  }
  if (result.status === "SUCCESS") {
    const charge = result.returnValue
      ? (scValToNative(result.returnValue) as RawChargeRecord)
      : null;
    return charge ? { state: "confirmed", charge } : { state: "pending" };
  }
  if (result.status === "FAILED") return { state: "failed" };
  const ageMs = Date.now() - Date.parse(operation.updatedAt || operation.createdAt);
  if (Number.isFinite(ageMs) && ageMs > 210_000) {
    return { state: "failed" };
  }
  return { state: "pending" };
}

async function performCharge(
  config: ChainConfig,
  input: ChargeInput,
): Promise<ChargeResult> {
  const now = await ledgerTimestamp(config);
  let rawMandate: RawMandateRecord | null = null;
  try {
    rawMandate = await readMandateRaw(config, input.mandateId);
  } catch (error) {
    const code = chainErrorCode(error);
    if (code) {
      return declineCharge(config, null, input, decodeContractError(code), now);
    }
    throw error;
  }
  if (!rawMandate) {
    const decoded = decodeContractError(4);
    return declineCharge(config, null, input, decoded, now);
  }

  let amountAtomic: bigint;
  try {
    amountAtomic = toAtomic(input.amount);
  } catch {
    return invalidChargeResult(
      rawMandate,
      input,
      {
        contractCode: 10,
        code: "invalid",
        title: "Invalid amount",
        reason: "The charge amount must be a positive USDC amount with at most seven decimal places.",
      },
      now,
    );
  }
  if (amountAtomic <= 0n) {
    return declineCharge(config, rawMandate, input, decodeContractError(10), now);
  }

  const merchantId = input.merchantId || rawMandate.merchant_id;
  const requestedInvoice = input.invoiceId?.trim();
  const invoiceId = requestedInvoice || newId("inv");

  if (requestedInvoice) {
    const existing = await findConfirmedInvoiceCharge(config, merchantId, requestedInvoice).catch(
      () => null,
    );
    if (existing) {
      if (
        existing.mandate_id === rawMandate.id &&
        BigInt(existing.amount) === amountAtomic
      ) {
        const txHash = (await readJournal()).txHashes[`charge:${existing.id}`];
        if (txHash) await recordTxHash(`invoice:${merchantId}:${invoiceId}`, txHash);
        return confirmedChargeResult(config, existing, merchantId, rawMandate, now);
      }
      throw new ApiError(
        409,
        "invoice_conflict",
        `Invoice ${invoiceId} was already confirmed for ${merchantName(merchantId)} with different terms.`,
      );
    }

    const prior = await findOperationByInvoice(merchantId, requestedInvoice);
    if (prior && (prior.status === "submitted" || prior.status === "unknown")) {
      const resolved = await resolveSubmittedCharge(config, prior);
      if (resolved.state === "confirmed") {
        await updateOperation(prior.id, { status: "confirmed", txHash: prior.txHash });
        if (prior.txHash) {
          await recordTxHash(`charge:${prior.id}`, prior.txHash);
          await recordTxHash(`invoice:${merchantId}:${invoiceId}`, prior.txHash);
        }
        return confirmedChargeResult(config, resolved.charge, merchantId, rawMandate, now);
      }
      if (resolved.state === "pending") {
        return pendingChargeResult(
          input,
          merchantId,
          prior.id,
          invoiceId,
          prior.txHash ?? "",
          rawMandate,
          now,
        );
      }
      await updateOperation(prior.id, {
        status: "rejected",
        errorCode: "transaction_failed",
        error: "The original Stellar transaction failed.",
      });
      return declineCharge(config, rawMandate, input, {
        contractCode: 0,
        code: "invalid",
        title: "Original transaction failed",
        reason:
          "The original Stellar transaction failed and no funds moved. Submit the charge again to create a new transaction.",
      }, now);
    }
  }

  const signer = merchantSigner(config, merchantId);
  if (!signer) {
    const decoded: DecodedContractError = {
      contractCode: 1,
      code: "unauthorized",
      title: "Merchant signer unavailable",
      reason: `No testnet merchant signer is configured for ${merchantId}.`,
    };
    return declineCharge(config, rawMandate, input, decoded, now);
  }

  const chargeId = newId("chg");
  const description =
    input.description?.trim() ||
    `${merchantName(rawMandate.merchant_id)} authorized charge of ${input.amount.toFixed(2)} USDC`;

  await upsertOperation({
    id: chargeId,
    kind: "charge",
    status: "requested",
    invoiceId,
    merchantId,
    mandateId: rawMandate.id,
    amount: input.amount,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  try {
    const invoked = await invokeContract<RawChargeRecord>(
      config,
      signer,
      "charge",
      [
        addressVal(signer.publicKey()),
        stringVal(chargeId),
        stringVal(rawMandate.id),
        i128Val(amountAtomic),
        stringVal(invoiceId),
        u32Val(sourceCode(input.source)),
        stringVal(description),
      ],
      async (hash) => {
        await updateOperation(chargeId, { status: "submitted", txHash: hash });
      },
    );
    await recordTxHash(`charge:${chargeId}`, invoked.hash);
    await recordTxHash(`invoice:${merchantId}:${invoiceId}`, invoked.hash);
    await updateOperation(chargeId, { status: "confirmed", txHash: invoked.hash });
    return confirmedChargeResult(config, invoked.value, merchantId, rawMandate, now);
  } catch (error) {
    if (error instanceof ChainCallError && error.txHash && error.phase === "unknown") {
      await updateOperation(chargeId, {
        status: "unknown",
        txHash: error.txHash,
        error: "Confirmation timed out; outcome pending.",
      });
      return pendingChargeResult(
        input,
        merchantId,
        chargeId,
        invoiceId,
        error.txHash,
        rawMandate,
        now,
      );
    }
    if (error instanceof ChainCallError && error.txHash && error.phase === "failed") {
      await updateOperation(chargeId, {
        status: "rejected",
        txHash: error.txHash,
        errorCode: "transaction_failed",
        error: "Transaction failed on Stellar.",
      });
      return declineCharge(config, rawMandate, input, {
        contractCode: 0,
        code: "invalid",
        title: "Transaction failed",
        reason:
          "The Stellar transaction failed and no funds moved. Submit the charge again to retry.",
      }, now);
    }
    const code = chainErrorCode(error);
    if (code) {
      const decoded = decodeContractError(code);
      await updateOperation(chargeId, {
        status: "rejected",
        errorCode: decoded.code,
        error: decoded.reason,
      });
      return declineCharge(config, rawMandate, input, decoded, now);
    }
    await updateOperation(chargeId, {
      status: "rejected",
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

async function chargeDecisionFromError(
  config: ChainConfig,
  rawMandate: RawMandateRecord | null,
  input: ChargeInput,
  error: unknown,
): Promise<ChargeResult> {
  const code = chainErrorCode(error);
  if (!code) throw error;
  const now = await ledgerTimestamp(config);
  return declineCharge(config, rawMandate, input, decodeContractError(code), now);
}

let liveSnapshotInFlight: ReturnType<typeof readLiveSnapshot> | null = null;

async function readLiveSnapshot() {
  const config = requireConfig();
  const raw = await readRawSnapshot(config);
  const now = Math.max(Math.floor(Date.now() / 1000), raw.latestCloseTime ?? 0);
  const mapped = mapSnapshot(raw, await readJournal(), config, now);
  return { ok: true as const, mode: "live" as const, ...mapped };
}

export function getLiveSnapshot() {
  if (!liveSnapshotInFlight) {
    liveSnapshotInFlight = readLiveSnapshot().finally(() => {
      liveSnapshotInFlight = null;
    });
  }
  return liveSnapshotInFlight;
}

export async function getChainStatus() {
  const config = getChainConfig();
  if (!config) {
    return {
      mode: "demo" as const,
      configured: false,
      network: "none",
      feeBps: 0,
      platformFees: 0,
      latestLedger: 0,
      indexedAt: new Date().toISOString(),
    };
  }
  const [values, latest] = await Promise.all([
    readBatch<unknown>(config, [
      { method: "invariant" },
      { method: "fee_bps" },
      { method: "platform_fees" },
    ]),
    latestLedger(config),
  ]);
  return {
    mode: "live" as const,
    configured: true,
    network: config.network,
    signingMode: config.signing,
    networkPassphrase: config.networkPassphrase,
    rpcUrl: config.rpcUrl,
    contractId: config.contractId,
    tokenId: config.tokenId,
    customerAddress: config.customer.publicKey(),
    feeBps: Number(values[1] ?? 0),
    platformFees: toAmount(values[2] as bigint),
    invariant: mapInvariant(values[0] as RawInvariantRecord),
    latestLedger: Number(latest.sequence ?? 0),
    indexedAt: new Date().toISOString(),
  };
}

export async function createMandate(input: CreateMandateInput) {
  if (!validCadence(input.type, input.intervalDays)) {
    throw new ApiError(400, "invalid_interval", "Use 30 for UTC calendar months, 365 for UTC calendar years or 0 for nonrecurring payments.");
  }
  const config = requireConfig();
  const now = await ledgerTimestamp(config);
  const expiresAt = endOfDateUnix(input.expiresAt);
  if (expiresAt <= now) {
    throw new ApiError(400, "invalid_date", "The mandate expiry must be in the future.");
  }
  if (!input.merchantId || !input.intervalLabel) {
    throw new ApiError(400, "invalid_input", "merchantId and intervalLabel are required.");
  }
  let maxAmount: bigint;
  let exactAmount: bigint | null = null;
  let totalCap: bigint | null = null;
  try {
    maxAmount = toAtomic(input.maxAmount);
    exactAmount =
      input.exactAmount === undefined ? null : toAtomic(input.exactAmount);
    totalCap = input.totalCap === undefined ? null : toAtomic(input.totalCap);
  } catch (error) {
    throw new ApiError(
      400,
      "invalid_amount",
      error instanceof Error ? error.message : "Invalid amount.",
    );
  }
  if (maxAmount <= 0n) {
    throw new ApiError(400, "invalid_amount", "Maximum charge must be greater than zero.");
  }

  const id = newId("mdt");
  const code = randomDigits(16);
  const billingDay =
    input.intervalDays > 0
      ? input.billingDay ?? new Date(now * 1000).getUTCDate()
      : 0;
  const nextChargeAt =
    input.intervalDays > 0 ? nextChargeUnix(billingDay, now) : now;
  const mandateInput = mandateInputVal({
    id,
    code,
    merchantId: input.merchantId,
    paymentType: paymentTypeCode(input.type),
    maxAmount,
    exactAmount,
    intervalDays: input.intervalDays,
    nextChargeAt,
    expiresAt,
    autoRenew: input.autoRenew,
    requireRenewalApproval: Boolean(input.requireRenewalApproval),
    billingDay,
    totalCap,
    maxCharges: input.maxCharges ?? null,
    allowPriceIncrease: Boolean(input.allowPriceIncrease),
    agentId: input.agentId ?? null,
    description: input.description?.trim() ?? "",
  });

  try {
    const invoked = await invokeContract<RawMandateRecord>(
      config,
      config.customer,
      "create_mandate",
      [addressVal(config.customer.publicKey()), mandateInput],
    );
    await recordTxHash(`mandate:${id}`, invoked.hash);
    return {
      ok: true as const,
      mandate: mapMandateSummary(invoked.value, now),
      txHash: invoked.hash,
    };
  } catch (error) {
    operationalError(error);
  }
}

export async function getMandateById(mandateId: string) {
  const config = requireConfig();
  const raw = await readMandateRaw(config, mandateId);
  if (!raw) throw new ApiError(404, "not_found", "No mandate matches this identifier.");
  const now = await ledgerTimestamp(config);
  return { ok: true as const, mandate: mapMandateSummary(raw, now) };
}

export async function updateMandate(
  mandateId: string,
  patch: {
    maxAmount?: number;
    exactAmount?: number | null;
    expiresAt?: string;
    autoRenew?: boolean;
  },
) {
  const config = requireConfig();
  const raw = await readMandateRaw(config, mandateId);
  if (!raw) throw new ApiError(404, "not_found", "No mandate matches this identifier.");
  const now = await ledgerTimestamp(config);
  let maxAmount: bigint;
  let exactAmount: bigint | null;
  try {
    maxAmount =
      patch.maxAmount === undefined ? raw.max_amount : toAtomic(patch.maxAmount);
    exactAmount =
      patch.exactAmount === undefined
        ? raw.exact_amount
        : patch.exactAmount === null
          ? null
          : toAtomic(patch.exactAmount);
  } catch (error) {
    throw new ApiError(
      400,
      "invalid_amount",
      error instanceof Error ? error.message : "Invalid amount.",
    );
  }
  const expiresAt =
    patch.expiresAt === undefined ? Number(raw.expires_at) : endOfDateUnix(patch.expiresAt);
  const autoRenew = patch.autoRenew ?? Boolean(raw.auto_renew);

  try {
    const invoked = await invokeContract<RawMandateRecord>(
      config,
      config.customer,
      "update_mandate",
      [
        addressVal(config.customer.publicKey()),
        stringVal(mandateId),
        i128Val(maxAmount),
        optionalVal(exactAmount, i128Val),
        u64Val(expiresAt),
        boolVal(autoRenew),
      ],
    );
    await recordTxHash(`mandate:${mandateId}`, invoked.hash);
    return {
      ok: true as const,
      mandate: mapMandateSummary(invoked.value, now),
      txHash: invoked.hash,
    };
  } catch (error) {
    operationalError(error);
  }
}

export async function approveRenewal(mandateId: string): Promise<ChargeResult> {
  const config = requireConfig();
  const now = await ledgerTimestamp(config);
  const raw = await readMandateRaw(config, mandateId);
  if (!raw) throw new ApiError(404, "not_found", "No mandate matches this identifier.");
  const amount = raw.exact_amount ?? raw.max_amount;
  const chargeInput: ChargeInput = {
    mandateId,
    merchantId: raw.merchant_id,
    amount: toAmount(amount),
    invoiceId: newId("renewal"),
    source: "renewal",
    description: `${merchantName(raw.merchant_id)} renewal · ${raw.interval_days} days`,
  };
  try {
    const approved = await invokeContract(config, config.customer, "approve_renewal", [
      addressVal(config.customer.publicKey()),
      stringVal(mandateId),
      i128Val(amount),
    ]);
    await recordTxHash(`renewal:${mandateId}`, approved.hash);
  } catch (error) {
    return chargeDecisionFromError(config, raw, chargeInput, error);
  }
  return performCharge(config, chargeInput);
}

async function setMandateState(mandateId: string, method: string) {
  const config = requireConfig();
  const now = await ledgerTimestamp(config);
  try {
    const invoked = await invokeContract<RawMandateRecord>(
      config,
      config.customer,
      method,
      [addressVal(config.customer.publicKey()), stringVal(mandateId)],
    );
    await recordTxHash(`mandate:${mandateId}`, invoked.hash);
    return {
      ok: true as const,
      mandate: mapMandateSummary(invoked.value, now),
      txHash: invoked.hash,
    };
  } catch (error) {
    operationalError(error);
  }
}

export function pauseMandate(mandateId: string) {
  return setMandateState(mandateId, "pause_mandate");
}

export function resumeMandate(mandateId: string) {
  return setMandateState(mandateId, "resume_mandate");
}

export function revokeMandate(mandateId: string) {
  return setMandateState(mandateId, "revoke_mandate");
}

export async function requestActivation(input: { code?: string; merchantId?: string }) {
  const config = requireConfig();
  const digits = (input.code ?? "").replace(/\D/g, "");
  if (digits.length !== 16) {
    throw new ApiError(400, "invalid_code", "Enter the full 16-digit payment code.");
  }
  const raw = await readContract<RawMandateRecord | null>(config, "get_mandate_by_code", [
    stringVal(digits),
  ]);
  if (!raw) throw new ApiError(404, "not_found", "No payment authorization matches that code.");
  if (input.merchantId && raw.merchant_id !== input.merchantId) {
    throw new ApiError(
      409,
      "merchant_mismatch",
      `This code is bound to ${raw.merchant_id}, not ${input.merchantId}.`,
    );
  }
  const now = await ledgerTimestamp(config);
  if (Number(raw.expires_at) <= now) {
    throw new ApiError(410, "code_expired", "This payment code has expired.");
  }
  return {
    ok: true as const,
    activation: {
      id: raw.id,
      code: mapMandateSummary(raw, now).code,
      merchantId: raw.merchant_id,
      status: Number(raw.status),
    },
    mandate: mapMandateSummary(raw, now),
  };
}

export async function approveActivation(
  mandateId: string,
  input: { merchantId?: string; accountRef?: string },
) {
  const config = requireConfig();
  const raw = await readMandateRaw(config, mandateId);
  if (!raw) throw new ApiError(404, "not_found", "No mandate matches this identifier.");
  if (input.merchantId && raw.merchant_id !== input.merchantId) {
    throw new ApiError(
      409,
      "merchant_mismatch",
      `This code is bound to ${raw.merchant_id}, not ${input.merchantId}.`,
    );
  }
  const now = await ledgerTimestamp(config);
  if (Number(raw.expires_at) <= now) {
    throw new ApiError(410, "code_expired", "This payment code has expired.");
  }
  const nextChargeAt =
    Number(raw.interval_days) === 0
      ? now
      : nextChargeUnix(Number(raw.billing_day) || undefined, now);
  try {
    const invoked = await invokeContract<RawMandateRecord>(
      config,
      config.customer,
      "activate_mandate",
      [
        addressVal(config.customer.publicKey()),
        stringVal(mandateId),
        stringVal(input.accountRef?.trim() || `acct_${raw.merchant_id}_0417`),
        u64Val(nextChargeAt),
      ],
    );
    await recordTxHash(`mandate:${mandateId}`, invoked.hash);
    return {
      ok: true as const,
      mandate: mapMandateSummary(invoked.value, now),
      txHash: invoked.hash,
    };
  } catch (error) {
    operationalError(error);
  }
}

export async function submitCharge(input: ChargeInput) {
  const config = requireConfig();
  return performCharge(config, input);
}

export async function getChargeById(chargeId: string) {
  const config = requireConfig();
  const raw = await readContract<RawChargeRecord | null>(config, "get_charge", [
    stringVal(chargeId),
  ]);
  if (raw) {
    return { ok: true as const, charge: mapChargeRecord(raw, config, await readJournal()) };
  }
  const declined = (await readJournal()).declinedCharges.find((charge) => charge.id === chargeId);
  if (declined) return { ok: true as const, charge: declined };
  const operation = await findOperationById(chargeId);
  if (operation?.kind === "charge") {
    if (
      operation.txHash &&
      (operation.status === "submitted" || operation.status === "unknown")
    ) {
      const resolved = await resolveSubmittedCharge(config, operation);
      if (resolved.state === "confirmed") {
        await updateOperation(chargeId, { status: "confirmed", txHash: operation.txHash });
        return {
          ok: true as const,
          charge: mapChargeRecord(resolved.charge, config, await readJournal()),
        };
      }
    }
    if (operation.status !== "rejected") {
      return {
        ok: true as const,
        charge: {
          id: operation.id,
          mandateId: operation.mandateId ?? "",
          merchantId: operation.merchantId ?? "",
          customerId: "me",
          amount: operation.amount ?? 0,
          asset: "USDC",
          status: operation.status === "confirmed" ? "confirmed" : "pending",
          invoiceId: operation.invoiceId ?? "",
          billingPeriod: "—",
          txHash: operation.txHash ?? "",
          createdAt: operation.createdAt,
          settled: operation.status === "confirmed",
          reason: operation.error,
          source: "checkout",
        },
      };
    }
  }
  throw new ApiError(404, "not_found", "No charge matches this identifier.");
}

function highestBatchNo(settlements: RawSettlementRecord[]): number {
  return settlements.reduce((maximum, settlement) => {
    const match = settlement.batch_no.match(/\d+/);
    return Math.max(maximum, match ? Number(match[0]) : 0);
  }, 0);
}

export async function listSettlements() {
  const config = requireConfig();
  const settlements = await readContract<RawSettlementRecord[]>(config, "settlements");
  const journal = await readJournal();
  return {
    ok: true as const,
    settlements: settlements.map((record) => mapSettlementRecord(record, journal)),
  };
}

export async function settleBatch() {
  const config = requireConfig();
  const settlements = await readContract<RawSettlementRecord[]>(config, "settlements");
  const batchNo = String(highestBatchNo(settlements) + 1).padStart(4, "0");
  const settlementId = `stl_${batchNo}`;
  try {
    const invoked = await invokeContract<RawSettlementRecord>(
      config,
      config.admin,
      "settle_batch",
      [addressVal(config.admin.publicKey()), stringVal(settlementId), stringVal(batchNo)],
    );
    await recordTxHash(`settlement:${settlementId}`, invoked.hash);
    return {
      ok: true as const,
      settlement: mapSettlementRecord(invoked.value, await readJournal()),
      txHash: invoked.hash,
    };
  } catch (error) {
    const code = chainErrorCode(error);
    if (code === 30) {
      throw new ApiError(409, "nothing_due", "There are no unsettled merchant entitlements.");
    }
    operationalError(error);
  }
}

export async function claimMerchant(merchantId: string) {
  const config = requireConfig();
  const signer = merchantSigner(config, merchantId);
  if (!signer) {
    throw new ApiError(403, "unauthorized", `No signer is configured for ${merchantId}.`);
  }
  const settlements = await readContract<RawSettlementRecord[]>(config, "settlements");
  const number = highestBatchNo(settlements) + 1;
  const batchNo = `C-${String(number).padStart(4, "0")}`;
  const settlementId = `stl_claim_${String(number).padStart(4, "0")}_${merchantId}`;
  try {
    const invoked = await invokeContract<RawSettlementRecord>(
      config,
      signer,
      "claim",
      [
        addressVal(signer.publicKey()),
        stringVal(merchantId),
        stringVal(settlementId),
        stringVal(batchNo),
      ],
    );
    await recordTxHash(`settlement:${settlementId}`, invoked.hash);
    return {
      ok: true as const,
      settlement: mapSettlementRecord(invoked.value, await readJournal()),
      txHash: invoked.hash,
    };
  } catch (error) {
    const code = chainErrorCode(error);
    if (code === 30) {
      throw new ApiError(409, "nothing_due", `No settlement is due to ${merchantName(merchantId)}.`);
    }
    operationalError(error);
  }
}

export async function listAgents() {
  const config = requireConfig();
  const [agents, now] = await Promise.all([
    readContract<RawAgentRecord[]>(config, "agents"),
    ledgerTimestamp(config),
  ]);
  return { ok: true as const, agents: agents.map((agent) => mapAgentRecord(agent, now)) };
}

export async function getAgentBudget(agentId: string) {
  const config = requireConfig();
  const [raw, now] = await Promise.all([
    readAgentRaw(config, agentId),
    ledgerTimestamp(config),
  ]);
  if (!raw) throw new ApiError(404, "not_found", "No agent matches this identifier.");
  const agent = mapAgentRecord(raw, now);
  return {
    ok: true as const,
    agentId,
    budget: agent.monthlyBudget,
    spent: agent.spent,
    remaining: Math.max(0, agent.monthlyBudget - agent.spent),
    agent,
  };
}

export async function createAgent(input: CreateAgentInput) {
  const config = requireConfig();
  const now = await ledgerTimestamp(config);
  if (!input.name.trim()) throw new ApiError(400, "invalid_input", "Agent name is required.");
  let monthlyBudget: bigint;
  let perTransaction: bigint;
  let approvalThreshold: bigint;
  try {
    monthlyBudget = toAtomic(input.monthlyBudget);
    perTransaction = toAtomic(input.perTransaction);
    approvalThreshold = toAtomic(input.approvalThreshold);
  } catch (error) {
    throw new ApiError(
      400,
      "invalid_amount",
      error instanceof Error ? error.message : "Invalid agent budget.",
    );
  }
  if (
    monthlyBudget <= 0n ||
    perTransaction <= 0n ||
    perTransaction > monthlyBudget ||
    approvalThreshold > perTransaction
  ) {
    throw new ApiError(400, "invalid_budget", "Agent budget limits are inconsistent.");
  }
  const expiresAt = endOfDateUnix(input.expiresAt);
  if (expiresAt <= now) {
    throw new ApiError(400, "invalid_date", "Agent expiry must be in the future.");
  }
  const suffix = randomBytes(3).toString("hex");
  const id = `agt_${slug(input.name)}_${suffix.slice(0, 4)}`;
  const children: AgentChildScVal[] = input.allowlist.map((merchantId, index) => ({
    id: `mdt_${suffix}_${index}_${merchantId}`,
    code: randomDigits(16),
    merchantId,
    maxAmount: perTransaction < monthlyBudget ? perTransaction : monthlyBudget,
    description: `${input.name.trim()} agent — ${merchantName(merchantId)} delegation`,
  }));
  const agentInput = agentInputVal({
    id,
    name: input.name.trim(),
    role: input.role.trim(),
    description: input.description.trim(),
    publicKey: Keypair.random().publicKey(),
    monthlyBudget,
    perTransaction,
    approvalThreshold,
    allowlist: input.allowlist,
    categories: input.categories,
    expiresAt,
    children,
  });
  try {
    const invoked = await invokeContract<RawAgentRecord>(
      config,
      config.customer,
      "create_agent_budget",
      [addressVal(config.customer.publicKey()), agentInput],
    );
    await recordTxHash(`agent:${id}`, invoked.hash);
    await recordAgentActivity({
      id: newId("aat"),
      agentId: id,
      kind: "mandate",
      title: "Agent registered",
      detail: `${input.name.trim()} received a ${input.monthlyBudget.toFixed(2)} USDC monthly budget with ${children.length} child mandates.`,
      status: "confirmed",
      createdAt: new Date(now * 1000).toISOString(),
      txHash: invoked.hash,
    });
    return {
      ok: true as const,
      agent: mapAgentRecord(invoked.value, now),
      txHash: invoked.hash,
    };
  } catch (error) {
    operationalError(error);
  }
}

async function recordAgentDecline(
  agentId: string,
  merchantId: string,
  amount: number,
  description: string,
  reason: string,
  now: number,
) {
  await recordAgentActivity({
    id: newId("aat"),
    agentId,
    kind: "declined",
    title: merchantName(merchantId),
    detail: reason,
    amount,
    merchantId,
    status: "declined",
    createdAt: new Date(now * 1000).toISOString(),
  });
}

export async function agentPurchase(
  agentId: string,
  input: { merchantId: string; amount: number; description?: string },
): Promise<ChargeResult> {
  const config = requireConfig();
  const now = await ledgerTimestamp(config);
  const agent = await readAgentRaw(config, agentId);
  const description = input.description?.trim() || "Agent purchase request";
  const decline = async (
    contractCode: number,
    overrideReason?: string,
    overrideCode?: ChargeResult["code"],
  ): Promise<ChargeResult> => {
    const decoded = decodeContractError(contractCode);
    const reason = overrideReason ?? decoded.reason;
    await recordAgentDecline(
      agentId,
      input.merchantId,
      input.amount,
      description,
      reason,
      now,
    );
    const [balances, budgetRemainingAfter] = await Promise.all([
      readBalances(config, input.merchantId).catch(() => ({
        balanceAfter: 0,
        merchantBalanceAfter: 0,
      })),
      currentAgentRemaining(config, agentId, now).catch(() => undefined),
    ]);
    return {
      ok: false,
      status: "declined",
      code: overrideCode ?? decoded.code,
      title: decoded.title,
      reason,
      balanceAfter: balances.balanceAfter,
      merchantBalanceAfter: balances.merchantBalanceAfter,
      budgetRemainingAfter,
    };
  };

  if (!agent) {
    await recordAgentDecline(
      agentId,
      input.merchantId,
      input.amount,
      description,
      "No registered agent matches this request.",
      now,
    );
    return {
      ok: false,
      status: "declined",
      code: "invalid",
      title: "Agent not found",
      reason: "No registered agent matches this request.",
      balanceAfter: 0,
      merchantBalanceAfter: 0,
    };
  }
  let amountAtomic: bigint;
  try {
    amountAtomic = toAtomic(input.amount);
  } catch {
    return decline(10, "Enter a valid positive USDC amount with at most seven decimals.");
  }
  if (amountAtomic <= 0n) {
    return decline(10);
  }
  if (Number(agent.status) !== 1) {
    return decline(21);
  }
  if (Number(agent.expires_at) <= now) {
    return decline(22);
  }
  if (!(agent.allowlist ?? []).includes(input.merchantId)) {
    return decline(23);
  }
  const merchant = MERCHANTS.find((item) => item.id === input.merchantId);
  if (!merchant || !(agent.categories ?? []).includes(merchant.category)) {
    return decline(24);
  }
  const currentPeriod = periodForTimestamp(now, 30);
  const periodSpent =
    Number(agent.budget_period) === currentPeriod ? agent.spent : 0n;
  if (periodSpent + amountAtomic > agent.monthly_budget) {
    return decline(25);
  }
  if (amountAtomic > agent.per_transaction) {
    return decline(26);
  }
  const mandates = await readContract<RawMandateRecord[]>(config, "mandates");
  const child = mandates.find(
    (mandate) =>
      mandate.agent_id === agentId &&
      mandate.merchant_id === input.merchantId &&
      Number(mandate.status) === 1,
  );
  if (!child) {
    return decline(
      23,
      `No active child mandate exists for ${merchantName(input.merchantId)}.`,
      "agent_allowlist",
    );
  }

  if (amountAtomic > agent.approval_threshold) {
    const approvalId = newId("apv");
    const invoiceId = newId("inv_agent");
    const createdAt = new Date(now * 1000).toISOString();
    await upsertPendingApproval({
      id: approvalId,
      agentId,
      merchantId: input.merchantId,
      mandateId: child.id,
      amount: input.amount,
      invoiceId,
      description,
      createdAt,
    });
    return {
      ok: false,
      status: "declined",
      code: "agent_approval",
      title: "Owner approval required",
      reason: `${input.amount.toFixed(2)} USDC is above this agent's ${toAmount(agent.approval_threshold).toFixed(2)} USDC approval threshold. The request was queued for owner review; no funds moved.`,
      balanceAfter: toAmount((await readVault(config)).available),
      merchantBalanceAfter: toAmount(await readMerchantBalance(config, input.merchantId)),
      budgetRemainingAfter: await currentAgentRemaining(config, agentId, now),
    };
  }

  const invoiceId = newId("inv_agent");
  const result = await performCharge(config, {
    mandateId: child.id,
    merchantId: input.merchantId,
    amount: input.amount,
    invoiceId,
    source: "agent",
    description,
  });
  if (!result.ok) {
    await recordAgentDecline(
      agentId,
      input.merchantId,
      input.amount,
      description,
      result.reason,
      now,
    );
  }
  return result;
}

export async function approveAgentActivity(agentId: string, activityId: string): Promise<ChargeResult> {
  const config = requireConfig();
  const now = await ledgerTimestamp(config);
  const approval = await findPendingApproval(activityId, agentId);
  if (!approval) {
    throw new ApiError(404, "not_found", "This approval request is no longer pending.");
  }
  const amountAtomic = toAtomic(approval.amount);
  try {
    await invokeContract(config, config.customer, "approve_agent_purchase", [
      addressVal(config.customer.publicKey()),
      stringVal(agentId),
      stringVal(approval.invoiceId),
      i128Val(amountAtomic),
    ]);
  } catch (error) {
    const code = chainErrorCode(error);
    if (!code) throw error;
    const decoded = decodeContractError(code);
    await removePendingApproval(activityId);
    await recordAgentDecline(
      agentId,
      approval.merchantId,
      approval.amount,
      approval.description,
      decoded.reason,
      now,
    );
    return {
      ok: false,
      status: "declined",
      code: decoded.code,
      title: decoded.title,
      reason: decoded.reason,
      balanceAfter: toAmount((await readVault(config)).available),
      merchantBalanceAfter: toAmount(await readMerchantBalance(config, approval.merchantId)),
      budgetRemainingAfter: await currentAgentRemaining(config, agentId, now),
    };
  }
  const result = await performCharge(config, {
    mandateId: approval.mandateId,
    merchantId: approval.merchantId,
    amount: approval.amount,
    invoiceId: approval.invoiceId,
    source: "agent",
    description: approval.description,
  });
  await removePendingApproval(activityId);
  if (!result.ok) {
    await recordAgentDecline(
      agentId,
      approval.merchantId,
      approval.amount,
      approval.description,
      result.reason,
      now,
    );
  }
  return result;
}

export async function declineAgentActivity(agentId: string, activityId: string) {
  const approval = await findPendingApproval(activityId, agentId);
  if (!approval) {
    throw new ApiError(404, "not_found", "This approval request is no longer pending.");
  }
  await removePendingApproval(activityId);
  await recordAgentActivity({
    id: activityId,
    agentId,
    kind: "declined",
    title: merchantName(approval.merchantId),
    detail: `Declined by owner · ${approval.description}`,
    amount: approval.amount,
    merchantId: approval.merchantId,
    status: "declined",
    createdAt: approval.createdAt,
  });
  return { ok: true as const };
}

export async function revokeAgent(agentId: string) {
  const config = requireConfig();
  const now = await ledgerTimestamp(config);
  try {
    const invoked = await invokeContract(config, config.customer, "revoke_agent", [
      addressVal(config.customer.publicKey()),
      stringVal(agentId),
    ]);
    await recordTxHash(`agent:${agentId}`, invoked.hash);
    await recordAgentActivity({
      id: newId("aat"),
      agentId,
      kind: "revoked",
      title: "Delegated authority revoked",
      detail: "The owner disabled this agent and all of its child mandates on Stellar testnet.",
      status: "confirmed",
      createdAt: new Date(now * 1000).toISOString(),
      txHash: invoked.hash,
    });
    return { ok: true as const, txHash: invoked.hash };
  } catch (error) {
    operationalError(error);
  }
}

export async function vaultAction(action: "deposit" | "withdraw", amount: number) {
  const config = requireConfig();
  let atomic: bigint;
  try {
    atomic = toAtomic(amount);
  } catch (error) {
    throw new ApiError(
      400,
      "invalid_amount",
      error instanceof Error ? error.message : "Invalid amount.",
    );
  }
  if (atomic <= 0n) {
    throw new ApiError(400, "invalid_amount", "Enter an amount greater than zero.");
  }
  const now = await ledgerTimestamp(config);
  try {
    const invoked = await invokeContract(
      config,
      config.customer,
      action === "deposit" ? "deposit" : "withdraw",
      [addressVal(config.customer.publicKey()), i128Val(atomic)],
    );
    const txHash = invoked.hash;
    const transaction: VaultTransaction = {
      id: `vtx_${txHash.slice(0, 12)}`,
      type: action === "deposit" ? "deposit" : "withdrawal",
      amount,
      asset: "USDC",
      status: "confirmed",
      counterparty:
        action === "deposit" ? "Stellar testnet vault" : "External Stellar wallet",
      txHash,
      createdAt: new Date(now * 1000).toISOString(),
    };
    await recordTxHash(`vault:${txHash}`, txHash);
    await recordVaultTransaction(transaction);
    const vault = await readVault(config);
    return {
      ok: true as const,
      txHash,
      balance: toAmount(vault.available),
    };
  } catch (error) {
    operationalError(error);
  }
}

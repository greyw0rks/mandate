"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { validCadence, cadenceLabel } from "./cadence";
import { advanceNextCharge, billingPeriod, randomCode, randomHex } from "./format";
import { createSeedState, demoHash, isSeedableState, merchantById } from "./data";
import {
  readAccountChoice,
  writeAccountChoice,
  type AccountChoice,
} from "./onboarding";
import { LiveSyncOverlay } from "@/components/LiveSyncOverlay";
import type {
  Agent,
  AgentActivity,
  Charge,
  ChargeInput,
  ChargeResult,
  ChainPresence,
  ChainStatus,
  CreateAgentInput,
  CreateMandateInput,
  LedgerState,
  Mandate,
  Settlement,
  VaultTransaction,
} from "./types";

const STORAGE_KEY = "mandate-ledger-v1";

interface MandateContextValue {
  state: LedgerState;
  hydrated: boolean;
  mode: "demo" | "live";
  accountChoice: AccountChoice | null;
  liveConfigured: boolean;
  chain: ChainStatus | null;
  chainReady: boolean;
  refreshLive: () => Promise<{ ok: boolean; error?: string }>;
  enterDemoAccount: () => void;
  useLiveAccount: () => Promise<{ ok: boolean; error?: string }>;
  findMandateByCode: (code: string) => Mandate | undefined;
  getMerchantBalance: (merchantId: string) => number;
  getOutstandingCharges: (merchantId?: string) => Charge[];
  submitCharge: (input: ChargeInput) => Promise<ChargeResult>;
  createMandate: (input: CreateMandateInput) => Promise<Mandate>;
  activateMandate: (
    mandateId: string,
    merchantId: string,
    accountRef: string,
  ) => Promise<{ ok: boolean; error?: string; mandate?: Mandate }>;
  updateMandate: (mandateId: string, patch: Partial<Mandate>) => Promise<void>;
  approveRenewal: (mandateId: string) => Promise<ChargeResult>;
  pauseMandate: (mandateId: string) => Promise<void>;
  resumeMandate: (mandateId: string) => Promise<void>;
  revokeMandate: (mandateId: string) => Promise<void>;
  settleBatch: () => Promise<Settlement | null>;
  claimMerchant: (merchantId: string) => Promise<Settlement | null>;
  deposit: (amount: number) => Promise<{ ok: boolean; error?: string }>;
  withdraw: (amount: number) => Promise<{ ok: boolean; error?: string }>;
  agentPurchase: (
    agentId: string,
    merchantId: string,
    amount: number,
    description: string,
  ) => Promise<ChargeResult>;
  approveAgentActivity: (activityId: string) => Promise<ChargeResult>;
  declineAgentActivity: (
    activityId: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  createAgent: (input: CreateAgentInput) => Promise<Agent>;
  revokeAgent: (agentId: string) => Promise<void>;
  resetDemo: () => Promise<void>;
}

const MandateContext = createContext<MandateContextValue | null>(null);

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function normalizeCode(code: string) {
  return code.replace(/\D/g, "");
}

function merchantBalance(state: LedgerState, merchantId: string) {
  return state.charges
    .filter(
      (charge) =>
        charge.merchantId === merchantId &&
        charge.status === "confirmed" &&
        !charge.settled,
    )
    .reduce((sum, charge) => sum + charge.amount, 0);
}

function outstandingCharges(state: LedgerState, merchantId?: string) {
  return state.charges.filter(
    (charge) =>
      charge.status === "confirmed" &&
      !charge.settled &&
      (!merchantId || charge.merchantId === merchantId),
  );
}

function normalizeDemoPeriods(state: LedgerState) {
  return {
    ...state,
    merchants: state.merchants.map(m => m.intervalDays === 30 ? { ...m, intervalLabel: "per UTC calendar month" } : m),
    mandates: state.mandates.map(m => ({ ...m, intervalLabel: cadenceLabel(m.intervalDays, m.type) })),
  };
}

class ApiRequestError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  const failure = payload as
    | { error?: { code?: string; message?: string } }
    | null;
  if (failure?.error) {
    throw new ApiRequestError(
      failure.error.message ?? `Request failed (${response.status}).`,
      response.status,
      failure.error.code,
    );
  }
  if (!response.ok) {
    throw new ApiRequestError(`Request failed (${response.status}).`, response.status);
  }
  return payload as T;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The request could not be completed.";
}

function makeDeclined(
  state: LedgerState,
  mandate: Mandate | undefined,
  input: ChargeInput,
  code: ChargeResult["code"],
  title: string,
  reason: string,
): { next: LedgerState; result: ChargeResult } {
  const now = new Date().toISOString();
  const merchantId = input.merchantId || mandate?.merchantId || "unknown";
  const charge: Charge = {
    id: `chg_dec_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
    mandateId: input.mandateId,
    merchantId,
    customerId: "me",
    amount: input.amount,
    asset: "USDC",
    status: "declined",
    invoiceId: input.invoiceId || `inv_${Date.now()}`,
    billingPeriod: mandate ? billingPeriod(mandate.intervalDays) : "—",
    txHash: demoHash(`declined:${mandate?.id ?? "none"}:${Date.now()}`),
    createdAt: now,
    settled: true,
    reason,
    source: input.source ?? "checkout",
    description: input.description,
  };
  const next: LedgerState = {
    ...state,
    charges: [charge, ...state.charges],
  };
  return {
    next,
    result: {
      ok: false,
      status: "declined",
      code,
      title,
      reason,
      charge,
      balanceAfter: next.vault.available,
      merchantBalanceAfter: merchantBalance(next, merchantId),
    },
  };
}

function nextChargeForDay(billingDay?: number) {
  const now = new Date();
  const day = Math.min(28, Math.max(1, billingDay ?? now.getDate()));
  const candidate = new Date(now.getFullYear(), now.getMonth(), day, 12, 0, 0);
  if (candidate.getTime() <= now.getTime()) candidate.setMonth(candidate.getMonth() + 1);
  const month = String(candidate.getMonth() + 1).padStart(2, "0");
  const date = String(candidate.getDate()).padStart(2, "0");
  return `${candidate.getFullYear()}-${month}-${date}`;
}

function chargeFromState(
  state: LedgerState,
  mandate: Mandate,
  input: ChargeInput,
): { next: LedgerState; result: ChargeResult } {
  const merchant = merchantById(state.merchants, mandate.merchantId);
  const merchantName = merchant?.name ?? mandate.merchantId;
  const now = new Date();
  const nowIso = now.toISOString();
  const invoiceId = input.invoiceId?.trim() || `inv_${Date.now().toString(36)}`;
  const period = billingPeriod(mandate.intervalDays, now);
  const txHash = randomHex(64);
  const chargeId = `chg_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;
  const charge: Charge = {
    id: chargeId,
    mandateId: mandate.id,
    merchantId: mandate.merchantId,
    customerId: "me",
    amount: input.amount,
    asset: "USDC",
    status: "confirmed",
    invoiceId,
    billingPeriod: period,
    txHash,
    createdAt: nowIso,
    settled: false,
    source: input.source ?? "checkout",
    description:
      input.description ??
      `${merchantName} authorized charge of ${input.amount.toFixed(2)} USDC`,
  };
  const vaultTransaction: VaultTransaction = {
    id: `vtx_${Date.now().toString(36)}`,
    type: "charge",
    amount: input.amount,
    asset: "USDC",
    status: "confirmed",
    counterparty: merchantName,
    txHash,
    createdAt: nowIso,
  };
  let activity: AgentActivity | null = null;
  const next: LedgerState = {
    ...state,
    charges: [charge, ...state.charges],
    vault: {
      ...state.vault,
      available: round2(state.vault.available - input.amount),
      transactions: [vaultTransaction, ...state.vault.transactions],
    },
    metrics: {
      ...state.metrics,
      paidThisMonth: round2(state.metrics.paidThisMonth + input.amount),
    },
    mandates: state.mandates.map((item) => {
      if (item.id !== mandate.id) return item;
      const nextStatus =
        item.type === "one-time" ? "completed" : item.status;
      return {
        ...item,
        status: nextStatus,
        totalSpent: round2(item.totalSpent + input.amount),
        lastChargePeriod: period,
        nextCharge:
          item.intervalDays > 0 && item.type !== "one-time"
            ? advanceNextCharge(item.nextCharge, item.intervalDays)
            : item.nextCharge,
      };
    }),
    agents: state.agents.map((agent) => {
      if (!mandate.agentId || agent.id !== mandate.agentId) return agent;
      activity = {
        id: `aat_${Date.now().toString(36)}`,
        agentId: agent.id,
        kind: "purchase",
        title: merchantName,
        detail: input.description ?? `Agent authorized ${input.amount.toFixed(2)} USDC at ${merchantName}.`,
        amount: input.amount,
        merchantId: mandate.merchantId,
        status: "confirmed",
        createdAt: nowIso,
        txHash,
      };
      return {
        ...agent,
        spent: round2(agent.spent + input.amount),
        lastActive: nowIso,
      };
    }),
  };
  if (activity) {
    next.agentActivity = [activity, ...next.agentActivity];
  }
  return {
    next,
    result: {
      ok: true,
      status: "confirmed",
      code: "approved",
      title: "Payment approved",
      reason: `${input.amount.toFixed(2)} USDC charged to ${merchantName}.`,
      charge,
      balanceAfter: next.vault.available,
      merchantBalanceAfter: merchantBalance(next, mandate.merchantId),
    },
  };
}

function evaluateCharge(
  current: LedgerState,
  input: ChargeInput,
): { next: LedgerState; result: ChargeResult } {
  const merchant = merchantById(current.merchants, input.merchantId);
  const mandate = current.mandates.find((item) => item.id === input.mandateId);

  if (!merchant) {
    return makeDeclined(
      current,
      mandate,
      input,
      "unauthorized",
      "Merchant not authorized",
      "This merchant identity is not registered in the MANDATE network.",
    );
  }
  if (!mandate || mandate.merchantId !== input.merchantId) {
    return makeDeclined(
      current,
      mandate,
      input,
      "unauthorized",
      "Merchant not authorized",
      `${merchant.name} is not the merchant bound to this payment code.`,
    );
  }
  if (mandate.status === "pending_activation") {
    return makeDeclined(
      current,
      mandate,
      input,
      "not_activated",
      "Activation required",
      "The customer must approve this billing relationship before any charge can run.",
    );
  }
  if (mandate.status === "paused") {
    return makeDeclined(
      current,
      mandate,
      input,
      "paused",
      "Mandate is paused",
      "The customer paused future collections. Resume the mandate to allow charges.",
    );
  }
  if (mandate.status === "revoked") {
    return makeDeclined(
      current,
      mandate,
      input,
      "revoked",
      "Mandate revoked",
      "This authorization was permanently revoked. Future charges are blocked.",
    );
  }
  if (mandate.status === "expired" || new Date(`${mandate.expiresAt}T23:59:59`) < new Date()) {
    return makeDeclined(
      current,
      mandate,
      input,
      "expired",
      "Mandate expired",
      `This authorization ended on ${mandate.expiresAt}.`,
    );
  }
  if (mandate.status === "completed") {
    return makeDeclined(
      current,
      mandate,
      input,
      "duplicate",
      "Mandate completed",
      "A one-time authorization cannot be charged again.",
    );
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return makeDeclined(
      current,
      mandate,
      input,
      "invalid",
      "Invalid amount",
      "The charge amount must be greater than zero.",
    );
  }
  if (input.amount > mandate.maxAmount + 0.0001) {
    return makeDeclined(
      current,
      mandate,
      input,
      "over_limit",
      "Payment limit exceeded",
      `Requested ${input.amount.toFixed(2)} USDC. This mandate allows at most ${mandate.maxAmount.toFixed(2)} USDC per charge.`,
    );
  }
  if (
    mandate.exactAmount !== undefined &&
    Math.abs(input.amount - mandate.exactAmount) > 0.0001
  ) {
    return makeDeclined(
      current,
      mandate,
      input,
      "exact_amount",
      "Exact amount required",
      `This mandate authorizes exactly ${mandate.exactAmount.toFixed(2)} USDC per charge. Requested ${input.amount.toFixed(2)} USDC.`,
    );
  }
  if (input.source === "renewal" && !input.customerApproved && mandate.intervalDays > 0) {
    if (mandate.requireRenewalApproval) {
      return makeDeclined(
        current,
        mandate,
        input,
        "renewal_approval",
        "Renewal approval required",
        "This mandate asks the customer to approve every renewal before it can run. Approve it from the mandate details.",
      );
    }
    if (!mandate.autoRenew) {
      return makeDeclined(
        current,
        mandate,
        input,
        "renewal_approval",
        "Manual renewal required",
        "Automatic renewal is off for this mandate. The customer must approve this renewal manually.",
      );
    }
  }
  if (mandate.totalCap !== undefined && mandate.totalSpent + input.amount > mandate.totalCap + 0.0001) {
    return makeDeclined(
      current,
      mandate,
      input,
      "over_limit",
      "Total cap exceeded",
      `This mandate has a ${mandate.totalCap.toFixed(2)} USDC lifetime cap.`,
    );
  }
  if (mandate.maxCharges !== undefined) {
    const collected = current.charges.filter(
      (charge) => charge.mandateId === mandate.id && charge.status === "confirmed",
    ).length;
    if (collected >= mandate.maxCharges) {
      return makeDeclined(
        current,
        mandate,
        input,
        "charge_limit",
        "Charge limit reached",
        `This mandate allows at most ${mandate.maxCharges} ${mandate.maxCharges === 1 ? "charge" : "charges"} and ${collected} have already been collected.`,
      );
    }
  }

  const invoiceId = input.invoiceId?.trim();
  if (invoiceId) {
    const duplicateInvoice = current.charges.some(
      (charge) =>
        charge.status === "confirmed" &&
        charge.merchantId === mandate.merchantId &&
        charge.invoiceId === invoiceId,
    );
    if (duplicateInvoice) {
      return makeDeclined(
        current,
        mandate,
        { ...input, invoiceId },
        "duplicate",
        "Already processed",
        `Invoice ${invoiceId} has already been paid to ${merchant.name}. No funds moved.`,
      );
    }
  }

  if (mandate.allowPriceIncrease === false) {
    const previousCharge = current.charges
      .filter((charge) => charge.mandateId === mandate.id && charge.status === "confirmed")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (previousCharge && input.amount > previousCharge.amount + 0.0001) {
      return makeDeclined(
        current,
        mandate,
        input,
        "price_increase",
        "Price increase requires approval",
        `The last approved charge was ${previousCharge.amount.toFixed(2)} USDC. Increasing to ${input.amount.toFixed(2)} USDC requires fresh customer approval.`,
      );
    }
  }

  if (mandate.type !== "agent" && mandate.intervalDays > 0) {
    const period = billingPeriod(mandate.intervalDays);
    const duplicatePeriod = current.charges.some(
      (charge) =>
        charge.status === "confirmed" &&
        charge.mandateId === mandate.id &&
        charge.billingPeriod === period,
    );
    if (duplicatePeriod) {
      return makeDeclined(
        current,
        mandate,
        input,
        "duplicate",
        "Billing period already paid",
        "This billing period has already been collected under the mandate.",
      );
    }
  }

  if (current.vault.available + 0.0001 < input.amount) {
    return makeDeclined(
      current,
      mandate,
      input,
      "insufficient_funds",
      "Insufficient vault balance",
      `Available balance is ${current.vault.available.toFixed(2)} USDC. Top up the vault to continue.`,
    );
  }

  if (mandate.agentId) {
    const agent = current.agents.find((item) => item.id === mandate.agentId);
    if (!agent || agent.status !== "active") {
      return makeDeclined(
        current,
        mandate,
        input,
        "agent_allowlist",
        "Agent is revoked",
        "The owner revoked this agent's delegated authority.",
      );
    }
    if (new Date(`${agent.expiresAt}T23:59:59`) < new Date()) {
      return makeDeclined(
        current,
        mandate,
        input,
        "expired",
        "Agent authority expired",
        `This agent's delegated authority ended on ${agent.expiresAt}.`,
      );
    }
    if (!agent.allowlist.includes(mandate.merchantId)) {
      return makeDeclined(
        current,
        mandate,
        input,
        "agent_allowlist",
        "Merchant outside agent allowlist",
        `${merchant.name} is not on this agent's approved merchant list.`,
      );
    }
    if (!agent.categories.includes(merchant.category)) {
      return makeDeclined(
        current,
        mandate,
        input,
        "agent_allowlist",
        "Category not permitted",
        `${merchant.category} is outside this agent's permitted categories.`,
      );
    }
    const remaining = agent.monthlyBudget - agent.spent;
    if (input.amount > remaining + 0.0001) {
      return makeDeclined(
        current,
        mandate,
        input,
        "agent_budget",
        "Agent budget exceeded",
        `The agent has ${remaining.toFixed(2)} USDC left this month and requested ${input.amount.toFixed(2)} USDC.`,
      );
    }
    if (input.amount > agent.perTransaction + 0.0001) {
      return makeDeclined(
        current,
        mandate,
        input,
        "agent_limit",
        "Per-transaction limit exceeded",
        `${input.amount.toFixed(2)} USDC exceeds this agent's ${agent.perTransaction.toFixed(2)} USDC per-purchase limit.`,
      );
    }
    if (input.amount > agent.approvalThreshold + 0.0001) {
      return makeDeclined(
        current,
        mandate,
        input,
        "agent_approval",
        "Owner approval required",
        `Purchases above ${agent.approvalThreshold.toFixed(2)} USDC need the owner's approval. Request this purchase from the Agents console instead.`,
      );
    }
  }

  return chargeFromState(current, mandate, input);
}

export function MandateProvider({
  children,
  initialPresence,
}: {
  children: ReactNode;
  initialPresence?: ChainPresence;
}) {
  const startsLive =
    initialPresence?.mode === "live" && initialPresence.configured === true;
  const [state, setState] = useState<LedgerState>(() => createSeedState());
  const [hydrated, setHydrated] = useState(false);
  const [mode, setMode] = useState<"demo" | "live">(startsLive ? "live" : "demo");
  const [accountChoice, setAccountChoice] = useState<AccountChoice | null>(null);
  const [chain, setChain] = useState<ChainStatus | null>(() =>
    startsLive && initialPresence ? { ...initialPresence } : null,
  );
  const [chainReady, setChainReady] = useState(!startsLive);
  const [syncError, setSyncError] = useState<string | null>(null);
  const stateRef = useRef(state);
  const modeRef = useRef<"demo" | "live">(startsLive ? "live" : "demo");
  const accountChoiceRef = useRef<AccountChoice | null>(null);

  const refreshLive = useCallback(async (options?: { force?: boolean }): Promise<{ ok: boolean; error?: string }> => {
    if (!options?.force && accountChoiceRef.current === "demo") {
      return { ok: false, error: "Demo account is active." };
    }
    try {
      if (initialPresence?.mode !== "live") {
        const statusResponse = await fetch("/api/v1/chain/status", { cache: "no-store" });
        const status = (await statusResponse.json().catch(() => null)) as ChainStatus | null;
        if (!statusResponse.ok || !status || status.mode !== "live") {
          modeRef.current = "demo";
          setMode("demo");
          setSyncError(null);
          setChain(
            status ?? {
              mode: "demo",
              configured: false,
              network: "demo",
              indexedAt: new Date().toISOString(),
            },
          );
          setChainReady(true);
          return {
            ok: false,
            error:
              status?.lastError ??
              "Live Stellar testnet is not configured on this deployment, so the demo account is active.",
          };
        }
      }
      const response = await fetch("/api/v1/chain/snapshot", { cache: "no-store" });
      const payload = (await response.json().catch(() => null)) as
        | { ok: true; mode: "live"; state: LedgerState; chain: ChainStatus }
        | { ok: false; error?: { code?: string; message?: string } }
        | null;
      if (
        !response.ok ||
        !payload ||
        !("ok" in payload) ||
        !payload.ok ||
        payload.mode !== "live"
      ) {
        const message =
          payload && "error" in payload ? payload.error?.message : undefined;
        const code = payload && "error" in payload ? payload.error?.code : undefined;
        if (
          (response.status === 503 && code === "live_not_configured") ||
          (response.ok && payload && "ok" in payload && payload.ok && payload.mode !== "live")
        ) {
          modeRef.current = "demo";
          setMode("demo");
          setSyncError(null);
          setChain({
            mode: "demo",
            configured: false,
            network: "demo",
            lastError: message,
            indexedAt: new Date().toISOString(),
          });
          setChainReady(true);
          return {
            ok: false,
            error:
              message ??
              "Live Stellar testnet is not configured on this deployment, so the demo account is active.",
          };
        }
        if (modeRef.current === "live") {
          setChain((current) =>
            current
              ? { ...current, lastError: message ?? "Live refresh failed." }
              : current,
          );
          setSyncError(message ?? "Live refresh failed.");
        } else {
          setChain({
            mode: "demo",
            configured: false,
            network: "demo",
            lastError: message,
            indexedAt: new Date().toISOString(),
          });
          setChainReady(true);
        }
        return { ok: false, error: message ?? "Live refresh failed." };
      }
      modeRef.current = "live";
      setMode("live");
      stateRef.current = payload.state;
      setState(payload.state);
      setChain(payload.chain);
      setSyncError(null);
      setChainReady(true);
      return { ok: true };
    } catch (error) {
      if (modeRef.current === "live") {
        setChain((current) =>
          current ? { ...current, lastError: errorMessage(error) } : current,
        );
        setSyncError(errorMessage(error));
      } else {
        setChain({
          mode: "demo",
          configured: false,
          network: "demo",
          lastError: errorMessage(error),
          indexedAt: new Date().toISOString(),
        });
        setChainReady(true);
      }
      return { ok: false, error: errorMessage(error) };
    }
  }, [initialPresence]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isSeedableState(parsed)) {
          stateRef.current = normalizeDemoPeriods(parsed);
          setState(stateRef.current);
        }
      }
    } catch {
      // Local persistence is best-effort; the seeded ledger remains usable.
    }
    const preference = readAccountChoice();
    if (preference) {
      accountChoiceRef.current = preference;
      setAccountChoice(preference);
      if (preference === "demo") {
        modeRef.current = "demo";
        setMode("demo");
        setChain({
          mode: "demo",
          configured: false,
          network: "demo",
          indexedAt: new Date().toISOString(),
        });
        setChainReady(true);
        setSyncError(null);
      }
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void refreshLive();
  }, [hydrated, refreshLive]);

  useEffect(() => {
    if (!hydrated) return;
    if (modeRef.current === "live") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota/privacy failures.
    }
  }, [state, hydrated, mode]);

  const commit = useCallback((next: LedgerState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const findMandateByCode = useCallback((code: string) => {
    const digits = normalizeCode(code);
    if (digits.length < 12) return undefined;
    return stateRef.current.mandates.find(
      (mandate) => normalizeCode(mandate.code) === digits,
    );
  }, []);

  const getMerchantBalance = useCallback(
    (merchantId: string) => merchantBalance(stateRef.current, merchantId),
    [],
  );

  const getOutstandingCharges = useCallback((merchantId?: string) => {
    return outstandingCharges(stateRef.current, merchantId);
  }, []);

  const submitCharge = useCallback(
    async (input: ChargeInput): Promise<ChargeResult> => {
      if (modeRef.current === "live") {
        try {
          const result = await apiRequest<ChargeResult>("/api/v1/charges", {
            method: "POST",
            body: JSON.stringify(input),
          });
          if (!result || !["confirmed", "declined", "pending"].includes(result.status)) {
            throw new Error("Missing payment confirmation");
          }
          await refreshLive();
          return result;
        } catch (error) {
          const current = stateRef.current;
          const rejected = error instanceof ApiRequestError && error.status >= 400 &&
            error.status < 500 && error.status !== 408;
          return {
            ok: false,
            status: rejected ? "declined" : "pending",
            code: rejected ? "invalid" : "pending_confirmation",
            title: rejected ? "Charge request failed" : "Payment status unknown",
            reason: rejected ? errorMessage(error) :
              "Confirmation was interrupted. Check the original invoice before retrying.",
            balanceAfter: current.vault.available,
            merchantBalanceAfter: merchantBalance(current, input.merchantId),
          };
        }
      }
      const outcome = evaluateCharge(stateRef.current, input);
      commit(outcome.next);
      return outcome.result;
    },
    [commit, refreshLive],
  );

  const createMandate = useCallback(
    async (input: CreateMandateInput): Promise<Mandate> => {
      if (!validCadence(input.type, input.intervalDays)) throw new Error("Choose a supported UTC calendar period.");
      if (modeRef.current === "live") {
        const response = await apiRequest<{ ok: true; mandate: Mandate }>(
          "/api/v1/mandates",
          { method: "POST", body: JSON.stringify(input) },
        );
        await refreshLive();
        return response.mandate;
      }
      const current = stateRef.current;
      const merchant = merchantById(current.merchants, input.merchantId) ?? current.merchants[0];
      const code = randomCode();
      const id = `mdt_${Date.now().toString(36)}_${Math.floor(Math.random() * 900 + 100)}`;
      const mandate: Mandate = {
        id,
        code,
        merchantId: merchant.id,
        category: merchant.category,
        type: input.type,
        maxAmount: input.maxAmount,
        exactAmount: input.exactAmount,
        asset: "USDC",
        intervalDays: input.intervalDays,
        intervalLabel: cadenceLabel(input.intervalDays, input.type),
        nextCharge:
          input.intervalDays === 0
            ? new Date().toISOString().slice(0, 10)
            : nextChargeForDay(input.billingDay),
        expiresAt: input.expiresAt,
        status: "pending_activation",
        autoRenew: input.autoRenew,
        requireRenewalApproval: input.requireRenewalApproval,
        totalSpent: 0,
        createdAt: new Date().toISOString(),
        billingDay: input.billingDay,
        agentId: input.agentId,
        totalCap: input.totalCap,
        maxCharges: input.maxCharges,
        allowPriceIncrease: input.allowPriceIncrease,
        description: input.description,
      };
      commit({
        ...current,
        mandates: [mandate, ...current.mandates],
      });
      return mandate;
    },
    [commit, refreshLive],
  );

  const activateMandate = useCallback(
    async (
      mandateId: string,
      merchantId: string,
      accountRef: string,
    ): Promise<{ ok: boolean; error?: string; mandate?: Mandate }> => {
      if (modeRef.current === "live") {
        try {
          const response = await apiRequest<{ ok: true; mandate: Mandate }>(
            `/api/v1/activations/${encodeURIComponent(mandateId)}/approve`,
            {
              method: "POST",
              body: JSON.stringify({ merchantId, accountRef }),
            },
          );
          await refreshLive();
          return { ok: true, mandate: response.mandate };
        } catch (error) {
          return { ok: false, error: errorMessage(error) };
        }
      }
      const current = stateRef.current;
      const mandate = current.mandates.find((item) => item.id === mandateId);
      if (!mandate) return { ok: false, error: "Payment code not found." };
      if (mandate.merchantId !== merchantId) {
        return {
          ok: false,
          error: `This code is bound to ${mandate.merchantId}, not ${merchantId}.`,
        };
      }
      if (mandate.status === "active") return { ok: true, mandate };
      if (mandate.status !== "pending_activation") {
        return {
          ok: false,
          error:
            mandate.status === "revoked"
              ? "This payment code has been revoked."
              : "This payment code can no longer be activated.",
        };
      }
      const activated: Mandate = {
        ...mandate,
        status: "active",
        accountRef,
        nextCharge: nextChargeForDay(mandate.billingDay),
      };
      const monthlyCommitment =
        mandate.intervalDays >= 180
          ? mandate.maxAmount / 12
          : mandate.intervalDays > 0
            ? mandate.maxAmount
            : 0;
      commit({
        ...current,
        mandates: current.mandates.map((item) =>
          item.id === mandate.id ? activated : item,
        ),
        metrics: {
          ...current.metrics,
          monthlyCommitments: round2(
            current.metrics.monthlyCommitments + monthlyCommitment,
          ),
        },
      });
      return { ok: true, mandate: activated };
    },
    [commit, refreshLive],
  );

  const updateMandate = useCallback(
    async (mandateId: string, patch: Partial<Mandate>): Promise<void> => {
      if (modeRef.current === "live") {
        await apiRequest<{ ok: true; mandate: Mandate }>(
          `/api/v1/mandates/${encodeURIComponent(mandateId)}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              maxAmount: patch.maxAmount,
              exactAmount:
                patch.exactAmount === undefined ? undefined : patch.exactAmount ?? null,
              expiresAt: patch.expiresAt,
              autoRenew: patch.autoRenew,
            }),
          },
        );
        await refreshLive();
        return;
      }
      const current = stateRef.current;
      commit({
        ...current,
        mandates: current.mandates.map((mandate) =>
          mandate.id === mandateId ? { ...mandate, ...patch } : mandate,
        ),
      });
    },
    [commit, refreshLive],
  );

  const setMandateStatus = useCallback(
    async (mandateId: string, status: Mandate["status"]): Promise<void> => {
      if (modeRef.current === "live") {
        const action =
          status === "paused" ? "pause" : status === "active" ? "resume" : "revoke";
        await apiRequest<{ ok: true }>(
          `/api/v1/mandates/${encodeURIComponent(mandateId)}/${action}`,
          { method: "POST" },
        );
        await refreshLive();
        return;
      }
      const current = stateRef.current;
      commit({
        ...current,
        mandates: current.mandates.map((mandate) =>
          mandate.id === mandateId ? { ...mandate, status } : mandate,
        ),
      });
    },
    [commit, refreshLive],
  );

  const approveRenewal = useCallback(
    async (mandateId: string): Promise<ChargeResult> => {
      if (modeRef.current === "live") {
        try {
          const result = await apiRequest<ChargeResult>(
            `/api/v1/mandates/${encodeURIComponent(mandateId)}/renewal`,
            { method: "POST" },
          );
          await refreshLive();
          return result;
        } catch (error) {
          const current = stateRef.current;
          const mandate = current.mandates.find((item) => item.id === mandateId);
          return {
            ok: false,
            status: "declined",
            code: "invalid",
            title: "Renewal request failed",
            reason: errorMessage(error),
            balanceAfter: current.vault.available,
            merchantBalanceAfter: merchantBalance(
              current,
              mandate?.merchantId ?? "unknown",
            ),
          };
        }
      }
      const current = stateRef.current;
      const mandate = current.mandates.find((item) => item.id === mandateId);
      if (!mandate) {
        return {
          ok: false,
          status: "declined",
          code: "invalid",
          title: "Mandate not found",
          reason: "This authorization no longer exists.",
          balanceAfter: current.vault.available,
          merchantBalanceAfter: 0,
        };
      }
      const merchant = merchantById(current.merchants, mandate.merchantId);
      const outcome = evaluateCharge(current, {
        mandateId,
        merchantId: mandate.merchantId,
        amount: mandate.exactAmount ?? mandate.maxAmount,
        invoiceId: `renewal_${mandate.id}_${Date.now()}`,
        source: "renewal",
        customerApproved: true,
        description: `${merchant?.name ?? "Merchant"} renewal · ${mandate.intervalLabel}`,
      });
      commit(outcome.next);
      return outcome.result;
    },
    [commit, refreshLive],
  );

  const pauseMandate = useCallback(
    (mandateId: string) => setMandateStatus(mandateId, "paused"),
    [setMandateStatus],
  );
  const resumeMandate = useCallback(
    (mandateId: string) => setMandateStatus(mandateId, "active"),
    [setMandateStatus],
  );
  const revokeMandate = useCallback(
    (mandateId: string) => setMandateStatus(mandateId, "revoked"),
    [setMandateStatus],
  );

  const settleBatch = useCallback(async (): Promise<Settlement | null> => {
    if (modeRef.current === "live") {
      try {
        const response = await apiRequest<{ ok: true; settlement: Settlement }>(
          "/api/v1/settlements/batch",
          { method: "POST" },
        );
        await refreshLive();
        return response.settlement;
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 409) return null;
        throw error;
      }
    }
    const current = stateRef.current;
    const pending = outstandingCharges(current);
    if (pending.length === 0) return null;
    const batchNo = String(current.nextBatchNo).padStart(4, "0");
    const byMerchant = new Map<string, Charge[]>();
    pending.forEach((charge) => {
      const list = byMerchant.get(charge.merchantId) ?? [];
      list.push(charge);
      byMerchant.set(charge.merchantId, list);
    });
    const payouts = Array.from(byMerchant.entries()).map(([merchantId, charges]) => ({
      merchantId,
      amount: round2(charges.reduce((sum, charge) => sum + charge.amount, 0)),
      status: "settled" as const,
      txHash: randomHex(64),
    }));
    const gross = round2(payouts.reduce((sum, payout) => sum + payout.amount, 0));
    const settlement: Settlement = {
      id: `stl_${batchNo}`,
      batchNo,
      kind: "batch",
      status: "settled",
      chargeIds: pending.map((charge) => charge.id),
      merchantIds: payouts.map((payout) => payout.merchantId),
      gross,
      adjustments: 0,
      paid: gross,
      payouts,
      txHash: randomHex(64),
      createdAt: new Date().toISOString(),
    };
    const settledIds = new Set(pending.map((charge) => charge.id));
    commit({
      ...current,
      charges: current.charges.map((charge) =>
        settledIds.has(charge.id)
          ? { ...charge, settled: true, settlementBatch: batchNo }
          : charge,
      ),
      settlements: [settlement, ...current.settlements],
      nextBatchNo: current.nextBatchNo + 1,
    });
    return settlement;
  }, [commit, refreshLive]);

  const claimMerchant = useCallback(
    async (merchantId: string): Promise<Settlement | null> => {
      if (modeRef.current === "live") {
        try {
          const response = await apiRequest<{ ok: true; settlement: Settlement }>(
            "/api/v1/settlements/claim",
            { method: "POST", body: JSON.stringify({ merchantId }) },
          );
          await refreshLive();
          return response.settlement;
        } catch (error) {
          if (error instanceof ApiRequestError && error.status === 409) return null;
          throw error;
        }
      }
      const current = stateRef.current;
      const pending = outstandingCharges(current, merchantId);
      if (pending.length === 0) return null;
      const rawNo = String(current.nextBatchNo).padStart(4, "0");
      const batchNo = `C-${rawNo}`;
      const amount = round2(pending.reduce((sum, charge) => sum + charge.amount, 0));
      const settlement: Settlement = {
        id: `stl_claim_${rawNo}_${merchantId}`,
        batchNo,
        kind: "claim",
        status: "settled",
        chargeIds: pending.map((charge) => charge.id),
        merchantIds: [merchantId],
        gross: amount,
        adjustments: 0,
        paid: amount,
        payouts: [
          {
            merchantId,
            amount,
            status: "settled",
            txHash: randomHex(64),
          },
        ],
        txHash: randomHex(64),
        createdAt: new Date().toISOString(),
      };
      const settledIds = new Set(pending.map((charge) => charge.id));
      commit({
        ...current,
        charges: current.charges.map((charge) =>
          settledIds.has(charge.id)
            ? { ...charge, settled: true, settlementBatch: batchNo }
            : charge,
        ),
        settlements: [settlement, ...current.settlements],
        nextBatchNo: current.nextBatchNo + 1,
      });
      return settlement;
    },
    [commit, refreshLive],
  );

  const deposit = useCallback(
    async (amount: number): Promise<{ ok: boolean; error?: string }> => {
      if (modeRef.current === "live") {
        try {
          await apiRequest<{ ok: true; txHash: string; balance: number }>(
            "/api/v1/vault",
            { method: "POST", body: JSON.stringify({ action: "deposit", amount }) },
          );
          await refreshLive();
          return { ok: true };
        } catch (error) {
          return { ok: false, error: errorMessage(error) };
        }
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        return { ok: false, error: "Enter an amount greater than zero." };
      }
      const current = stateRef.current;
      const now = new Date().toISOString();
      const txHash = randomHex(64);
      commit({
        ...current,
        vault: {
          ...current.vault,
          available: round2(current.vault.available + amount),
          transactions: [
            {
              id: `vtx_${Date.now().toString(36)}`,
              type: "deposit",
              amount,
              asset: "USDC",
              status: "confirmed",
              counterparty: "Stellar testnet vault",
              txHash,
              createdAt: now,
            },
            ...current.vault.transactions,
          ],
        },
      });
      return { ok: true };
    },
    [commit, refreshLive],
  );

  const withdraw = useCallback(
    async (amount: number): Promise<{ ok: boolean; error?: string }> => {
      if (modeRef.current === "live") {
        try {
          await apiRequest<{ ok: true; txHash: string; balance: number }>(
            "/api/v1/vault",
            { method: "POST", body: JSON.stringify({ action: "withdraw", amount }) },
          );
          await refreshLive();
          return { ok: true };
        } catch (error) {
          return { ok: false, error: errorMessage(error) };
        }
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        return { ok: false, error: "Enter an amount greater than zero." };
      }
      const current = stateRef.current;
      if (amount > current.vault.available + 0.0001) {
        return {
          ok: false,
          error: `Only ${current.vault.available.toFixed(2)} USDC is available to withdraw. Upcoming commitments are not reserved.`,
        };
      }
      const now = new Date().toISOString();
      const txHash = randomHex(64);
      commit({
        ...current,
        vault: {
          ...current.vault,
          available: round2(current.vault.available - amount),
          transactions: [
            {
              id: `vtx_${Date.now().toString(36)}`,
              type: "withdrawal",
              amount,
              asset: "USDC",
              status: "confirmed",
              counterparty: "External Stellar wallet",
              txHash,
              createdAt: now,
            },
            ...current.vault.transactions,
          ],
        },
      });
      return { ok: true };
    },
    [commit, refreshLive],
  );

  const agentPurchase = useCallback(
    async (
      agentId: string,
      merchantId: string,
      amount: number,
      description: string,
    ): Promise<ChargeResult> => {
      if (modeRef.current === "live") {
        try {
          const result = await apiRequest<ChargeResult>(
            `/api/v1/agents/${encodeURIComponent(agentId)}/purchase`,
            {
              method: "POST",
              body: JSON.stringify({ merchantId, amount, description }),
            },
          );
          await refreshLive();
          return result;
        } catch (error) {
          const current = stateRef.current;
          return {
            ok: false,
            status: "declined",
            code: "invalid",
            title: "Agent purchase failed",
            reason: errorMessage(error),
            balanceAfter: current.vault.available,
            merchantBalanceAfter: merchantBalance(current, merchantId),
          };
        }
      }
      const current = stateRef.current;
      const agent = current.agents.find((item) => item.id === agentId);
      const merchant = merchantById(current.merchants, merchantId);
      const recordDecline = (
        code: ChargeResult["code"],
        title: string,
        reason: string,
      ): ChargeResult => {
        const { next: declinedNext, result: base } = makeDeclined(
          current,
          current.mandates.find(
            (mandate) => mandate.agentId === agentId && mandate.merchantId === merchantId,
          ),
          {
            mandateId: `agent_${agentId}`,
            merchantId,
            amount,
            source: "playground",
            description,
          },
          code,
          title,
          reason,
        );
        const activity: AgentActivity = {
          id: `aat_${Date.now().toString(36)}`,
          agentId,
          kind: "declined",
          title: merchant?.name ?? "Unknown merchant",
          detail: reason,
          amount,
          merchantId,
          status: "declined",
          createdAt: new Date().toISOString(),
        };
        const next: LedgerState = {
          ...declinedNext,
          agentActivity: [activity, ...current.agentActivity],
        };
        commit(next);
        return {
          ...base,
          merchantBalanceAfter: merchant ? merchantBalance(next, merchantId) : 0,
        };
      };

      if (!agent) {
        return {
          ok: false,
          status: "declined",
          code: "invalid",
          title: "Agent not found",
          reason: "No registered agent matches this request.",
          balanceAfter: current.vault.available,
          merchantBalanceAfter: 0,
        };
      }
      if (agent.status !== "active") {
        return recordDecline(
          "agent_allowlist",
          "Agent is revoked",
          "This agent's delegated authority has been revoked.",
        );
      }
      if (new Date(`${agent.expiresAt}T23:59:59`) < new Date()) {
        return recordDecline(
          "expired",
          "Agent authority expired",
          `This agent's delegated authority ended on ${agent.expiresAt}.`,
        );
      }
      if (!merchant) {
        return recordDecline(
          "unauthorized",
          "Merchant not found",
          "The requested merchant is not registered in the MANDATE network.",
        );
      }
      if (!agent.allowlist.includes(merchantId)) {
        return recordDecline(
          "agent_allowlist",
          "Merchant outside agent allowlist",
          `${merchant.name} is not on this agent's approved merchant list.`,
        );
      }
      if (!agent.categories.includes(merchant.category)) {
        return recordDecline(
          "agent_allowlist",
          "Category not permitted",
          `${merchant.category} is outside this agent's permitted categories.`,
        );
      }
      const remaining = round2(agent.monthlyBudget - agent.spent);
      if (amount > remaining + 0.0001) {
        return recordDecline(
          "agent_budget",
          "Monthly agent budget exceeded",
          `The agent has ${remaining.toFixed(2)} USDC remaining this month and requested ${amount.toFixed(2)} USDC.`,
        );
      }
      if (amount > agent.perTransaction + 0.0001) {
        return recordDecline(
          "agent_limit",
          "Per-transaction limit exceeded",
          `${amount.toFixed(2)} USDC exceeds this agent's ${agent.perTransaction.toFixed(2)} USDC per-purchase limit.`,
        );
      }
      const child = current.mandates.find(
        (mandate) =>
          mandate.agentId === agentId &&
          mandate.merchantId === merchantId &&
          mandate.status === "active",
      );
      if (!child) {
        return recordDecline(
          "agent_allowlist",
          "No active child mandate",
          `The agent has no active delegated mandate for ${merchant.name}.`,
        );
      }
      if (amount > child.maxAmount + 0.0001) {
        return recordDecline(
          "agent_limit",
          "Child mandate cap exceeded",
          `The ${merchant.name} child mandate allows at most ${child.maxAmount.toFixed(2)} USDC.`,
        );
      }
      if (amount > agent.approvalThreshold + 0.0001) {
        const now = new Date().toISOString();
        const request: AgentActivity = {
          id: `aat_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
          agentId,
          kind: "approval",
          title: merchant.name,
          detail: description,
          amount,
          merchantId,
          status: "pending",
          createdAt: now,
        };
        commit({
          ...current,
          agentActivity: [request, ...current.agentActivity],
        });
        return {
          ok: false,
          status: "declined",
          code: "agent_approval",
          title: "Owner approval required",
          reason: `${amount.toFixed(2)} USDC is above this agent's ${agent.approvalThreshold.toFixed(2)} USDC approval threshold. The request was queued for owner review; no funds moved.`,
          balanceAfter: current.vault.available,
          merchantBalanceAfter: merchantBalance(current, merchantId),
          budgetRemainingAfter: remaining,
        };
      }
      const { next, result } = chargeFromState(current, child, {
        mandateId: child.id,
        merchantId,
        amount,
        source: "agent",
        description,
      });
      commit(next);
      return {
        ...result,
        budgetRemainingAfter: round2(agent.monthlyBudget - (agent.spent + amount)),
      };
    },
    [commit, refreshLive],
  );

  const approveAgentActivity = useCallback(
    async (activityId: string): Promise<ChargeResult> => {
      if (modeRef.current === "live") {
        const current = stateRef.current;
        const activity = current.agentActivity.find((item) => item.id === activityId);
        if (!activity) {
          return {
            ok: false,
            status: "declined",
            code: "invalid",
            title: "Approval no longer pending",
            reason: "This request was already resolved or could not be found.",
            balanceAfter: current.vault.available,
            merchantBalanceAfter: 0,
          };
        }
        try {
          const result = await apiRequest<ChargeResult>(
            `/api/v1/agents/${encodeURIComponent(activity.agentId)}/approve`,
            { method: "POST", body: JSON.stringify({ activityId }) },
          );
          await refreshLive();
          return result;
        } catch (error) {
          return {
            ok: false,
            status: "declined",
            code: "invalid",
            title: "Approval failed",
            reason: errorMessage(error),
            balanceAfter: current.vault.available,
            merchantBalanceAfter: merchantBalance(
              current,
              activity.merchantId ?? "unknown",
            ),
          };
        }
      }
      const current = stateRef.current;
      const activity = current.agentActivity.find((item) => item.id === activityId);
      if (
        !activity ||
        activity.status !== "pending" ||
        !activity.merchantId ||
        activity.amount === undefined
      ) {
        return {
          ok: false,
          status: "declined",
          code: "invalid",
          title: "Approval no longer pending",
          reason: "This request was already resolved or could not be found.",
          balanceAfter: current.vault.available,
          merchantBalanceAfter: 0,
        };
      }
      const agentId = activity.agentId;
      const merchantId = activity.merchantId;
      const amount = activity.amount;
      const agent = current.agents.find((item) => item.id === agentId);
      const merchant = merchantById(current.merchants, merchantId);
      const recordFailure = (
        code: ChargeResult["code"],
        title: string,
        reason: string,
      ): ChargeResult => {
        const next: LedgerState = {
          ...current,
          agentActivity: current.agentActivity.map((item) =>
            item.id === activityId
              ? {
                  ...item,
                  kind: "declined" as const,
                  status: "declined" as const,
                  detail: `Could not approve: ${reason}`,
                }
              : item,
          ),
        };
        commit(next);
        return {
          ok: false,
          status: "declined",
          code,
          title,
          reason,
          balanceAfter: next.vault.available,
          merchantBalanceAfter: merchantBalance(next, merchantId),
        };
      };
      if (!agent) {
        return recordFailure(
          "invalid",
          "Agent not found",
          "The agent for this request no longer exists.",
        );
      }
      if (!merchant) {
        return recordFailure(
          "unauthorized",
          "Merchant not found",
          "The requested merchant is not registered in the MANDATE network.",
        );
      }
      if (agent.status !== "active") {
        return recordFailure(
          "agent_allowlist",
          "Agent is revoked",
          "This agent's delegated authority has been revoked.",
        );
      }
      if (new Date(`${agent.expiresAt}T23:59:59`) < new Date()) {
        return recordFailure(
          "expired",
          "Agent authority expired",
          `This agent's delegated authority ended on ${agent.expiresAt}.`,
        );
      }
      if (!agent.allowlist.includes(merchantId)) {
        return recordFailure(
          "agent_allowlist",
          "Merchant outside agent allowlist",
          `${merchant.name} is not on this agent's approved merchant list.`,
        );
      }
      if (!agent.categories.includes(merchant.category)) {
        return recordFailure(
          "agent_allowlist",
          "Category not permitted",
          `${merchant.category} is outside this agent's permitted categories.`,
        );
      }
      const remaining = round2(agent.monthlyBudget - agent.spent);
      if (amount > remaining + 0.0001) {
        return recordFailure(
          "agent_budget",
          "Monthly agent budget exceeded",
          `The agent has ${remaining.toFixed(2)} USDC remaining this month and requested ${amount.toFixed(2)} USDC.`,
        );
      }
      if (amount > agent.perTransaction + 0.0001) {
        return recordFailure(
          "agent_limit",
          "Per-transaction limit exceeded",
          `${amount.toFixed(2)} USDC exceeds this agent's ${agent.perTransaction.toFixed(2)} USDC per-purchase limit.`,
        );
      }
      const child = current.mandates.find(
        (mandate) =>
          mandate.agentId === agentId &&
          mandate.merchantId === merchantId &&
          mandate.status === "active",
      );
      if (!child) {
        return recordFailure(
          "agent_allowlist",
          "No active child mandate",
          `The agent has no active delegated mandate for ${merchant.name}.`,
        );
      }
      if (amount > child.maxAmount + 0.0001) {
        return recordFailure(
          "agent_limit",
          "Child mandate cap exceeded",
          `The ${merchant.name} child mandate allows at most ${child.maxAmount.toFixed(2)} USDC.`,
        );
      }
      const { next, result } = chargeFromState(current, child, {
        mandateId: child.id,
        merchantId,
        amount,
        source: "agent",
        description: activity.detail,
      });
      commit({
        ...next,
        agentActivity: next.agentActivity.filter((item) => item.id !== activityId),
      });
      return {
        ...result,
        budgetRemainingAfter: round2(agent.monthlyBudget - (agent.spent + amount)),
      };
    },
    [commit, refreshLive],
  );

  const declineAgentActivity = useCallback(
    async (activityId: string): Promise<{ ok: boolean; error?: string }> => {
      if (modeRef.current === "live") {
        const activity = stateRef.current.agentActivity.find(
          (item) => item.id === activityId,
        );
        if (!activity) {
          return { ok: false, error: "This request was already resolved." };
        }
        try {
          await apiRequest(
            `/api/v1/agents/${encodeURIComponent(activity.agentId)}/decline`,
            { method: "POST", body: JSON.stringify({ activityId }) },
          );
          await refreshLive();
          return { ok: true };
        } catch (error) {
          return { ok: false, error: errorMessage(error) };
        }
      }
      const current = stateRef.current;
      const activity = current.agentActivity.find((item) => item.id === activityId);
      if (!activity || activity.status !== "pending") return { ok: true };
      commit({
        ...current,
        agentActivity: current.agentActivity.map((item) =>
          item.id === activityId
            ? {
                ...item,
                kind: "declined" as const,
                status: "declined" as const,
                detail: `Declined by owner · ${item.detail}`,
              }
            : item,
        ),
      });
      return { ok: true };
    },
    [commit, refreshLive],
  );

  const revokeAgent = useCallback(
    async (agentId: string): Promise<void> => {
      if (modeRef.current === "live") {
        await apiRequest<{ ok: true; txHash: string }>(
          `/api/v1/agents/${encodeURIComponent(agentId)}/revoke`,
          { method: "POST" },
        );
        await refreshLive();
        return;
      }
      const current = stateRef.current;
      const agent = current.agents.find((item) => item.id === agentId);
      if (!agent || agent.status === "revoked") return;
      const now = new Date().toISOString();
      const childIds = new Set(agent.childMandateIds);
      commit({
        ...current,
        agents: current.agents.map((item) =>
          item.id === agentId ? { ...item, status: "revoked", lastActive: now } : item,
        ),
        mandates: current.mandates.map((mandate) =>
          childIds.has(mandate.id) ? { ...mandate, status: "revoked" } : mandate,
        ),
        agentActivity: [
          {
            id: `aat_${Date.now().toString(36)}`,
            agentId,
            kind: "revoked",
            title: "Delegated authority revoked",
            detail: "The owner disabled this agent and all of its child mandates.",
            status: "confirmed",
            createdAt: now,
          },
          ...current.agentActivity.map((activity) =>
            activity.agentId === agentId && activity.status === "pending"
              ? {
                  ...activity,
                  kind: "declined" as const,
                  status: "declined" as const,
                  detail: `Revoked before owner approval · ${activity.detail}`,
                }
              : activity,
          ),
        ],
      });
    },
    [commit, refreshLive],
  );

  const createAgent = useCallback(
    async (input: CreateAgentInput): Promise<Agent> => {
      if (modeRef.current === "live") {
        const response = await apiRequest<{ ok: true; agent: Agent }>(
          "/api/v1/agents",
          { method: "POST", body: JSON.stringify(input) },
        );
        await refreshLive();
        return response.agent;
      }
      const current = stateRef.current;
      const suffix = randomHex(6);
      const id = `agt_${input.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 16)}_${suffix.slice(0, 4)}`;
      const now = new Date().toISOString();
      const allowed = current.merchants.filter((merchant) =>
        input.allowlist.includes(merchant.id),
      );
      const childMandateIds = allowed.map((merchant) => `mdt_${id}_${merchant.id}`);
      const agent: Agent = {
        id,
        name: input.name.trim(),
        role: input.role.trim(),
        description: input.description.trim(),
        publicKey: `GA${suffix.toUpperCase()}…${randomHex(3).toUpperCase()}`,
        status: "active",
        monthlyBudget: round2(input.monthlyBudget),
        perTransaction: round2(input.perTransaction),
        approvalThreshold: round2(input.approvalThreshold),
        spent: 0,
        allowlist: input.allowlist,
        categories: input.categories,
        expiresAt: input.expiresAt,
        childMandateIds,
        lastActive: now,
        avatarTone: "#A2CE73",
      };
      const children: Mandate[] = allowed.map((merchant) => ({
        id: `mdt_${id}_${merchant.id}`,
        code: randomCode(),
        merchantId: merchant.id,
        category: merchant.category,
        type: "agent",
        maxAmount: round2(Math.min(input.perTransaction, input.monthlyBudget)),
        asset: "USDC",
        intervalDays: 0,
        intervalLabel: "Per purchase",
        nextCharge: input.expiresAt,
        expiresAt: input.expiresAt,
        status: "active",
        autoRenew: false,
        totalSpent: 0,
        createdAt: now,
        agentId: id,
        description: `${agent.name} agent — ${merchant.name} delegation`,
      }));
      commit({
        ...current,
        agents: [agent, ...current.agents],
        mandates: [...children, ...current.mandates],
        agentActivity: [
          {
            id: `aat_${Date.now().toString(36)}`,
            agentId: id,
            kind: "mandate",
            title: "Agent registered",
            detail: `${agent.name} received a ${agent.monthlyBudget.toFixed(2)} USDC monthly budget with ${children.length} child mandates.`,
            status: "confirmed",
            createdAt: now,
          },
          ...current.agentActivity,
        ],
      });
      return agent;
    },
    [commit, refreshLive],
  );

  const resetDemo = useCallback(async () => {
    if (modeRef.current === "live") {
      await refreshLive();
      return;
    }
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage failures.
    }
    const fresh = createSeedState();
    commit(fresh);
  }, [commit, refreshLive]);

  const loadDemoState = useCallback(() => {
    let nextState: LedgerState | null = null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isSeedableState(parsed)) nextState = normalizeDemoPeriods(parsed);
      }
    } catch {
      nextState = null;
    }
    commit(nextState ?? createSeedState());
    modeRef.current = "demo";
    setMode("demo");
    setChain({
      mode: "demo",
      configured: false,
      network: "demo",
      indexedAt: new Date().toISOString(),
    });
    setChainReady(true);
    setSyncError(null);
  }, [commit]);

  const enterDemoAccount = useCallback(() => {
    accountChoiceRef.current = "demo";
    setAccountChoice("demo");
    writeAccountChoice("demo");
    loadDemoState();
  }, [loadDemoState]);

  const useLiveAccount = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    accountChoiceRef.current = "wallet";
    setAccountChoice("wallet");
    writeAccountChoice("wallet");
    if (startsLive) {
      modeRef.current = "live";
      setMode("live");
      setChainReady(false);
      setSyncError(null);
    }
    const result = await refreshLive({ force: true });
    if (!result.ok && !startsLive) {
      loadDemoState();
    }
    return result;
  }, [loadDemoState, refreshLive, startsLive]);

  const value = useMemo<MandateContextValue>(
    () => ({
      state,
      hydrated,
      mode,
      accountChoice,
      liveConfigured: startsLive,
      chain,
      chainReady,
      refreshLive,
      enterDemoAccount,
      useLiveAccount,
      findMandateByCode,
      getMerchantBalance,
      getOutstandingCharges,
      submitCharge,
      createMandate,
      activateMandate,
      updateMandate,
      approveRenewal,
      pauseMandate,
      resumeMandate,
      revokeMandate,
      settleBatch,
      claimMerchant,
      deposit,
      withdraw,
      agentPurchase,
      approveAgentActivity,
      declineAgentActivity,
      createAgent,
      revokeAgent,
      resetDemo,
    }),
    [
      state,
      hydrated,
      mode,
      accountChoice,
      startsLive,
      chain,
      chainReady,
      refreshLive,
      enterDemoAccount,
      useLiveAccount,
      findMandateByCode,
      getMerchantBalance,
      getOutstandingCharges,
      submitCharge,
      createMandate,
      activateMandate,
      updateMandate,
      approveRenewal,
      pauseMandate,
      resumeMandate,
      revokeMandate,
      settleBatch,
      claimMerchant,
      deposit,
      withdraw,
      agentPurchase,
      approveAgentActivity,
      declineAgentActivity,
      createAgent,
      revokeAgent,
      resetDemo,
    ],
  );

  return (
    <MandateContext.Provider value={value}>
      {children}
      {mode === "live" && !chainReady ? (
        <LiveSyncOverlay
          error={syncError}
          contractId={chain?.contractId}
          onRetry={() => void refreshLive({ force: true })}
          onUseDemo={enterDemoAccount}
        />
      ) : null}
    </MandateContext.Provider>
  );
}

export function useMandate() {
  const context = useContext(MandateContext);
  if (!context) {
    throw new Error("useMandate must be used inside MandateProvider");
  }
  return context;
}

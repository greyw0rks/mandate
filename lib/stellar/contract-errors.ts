import type { ChargeResult } from "@/lib/types";

export const CONTRACT_ERROR_NAMES: Record<number, string> = {
  1: "Unauthorized",
  2: "MerchantNotFound",
  3: "MerchantInactive",
  4: "MandateNotFound",
  5: "MandateNotActivated",
  6: "MandatePaused",
  7: "MandateRevoked",
  8: "MandateExpired",
  9: "MandateCompleted",
  10: "InvalidAmount",
  11: "OverPerChargeLimit",
  12: "ExactAmountMismatch",
  13: "RenewalApprovalRequired",
  14: "TotalCapExceeded",
  15: "MaxChargesReached",
  16: "DuplicateInvoice",
  17: "PriceIncreaseRequiresApproval",
  18: "BillingPeriodCharged",
  19: "InsufficientFunds",
  20: "AgentNotFound",
  21: "AgentRevoked",
  22: "AgentExpired",
  23: "AgentMerchantNotAllowed",
  24: "AgentCategoryNotAllowed",
  25: "AgentBudgetExceeded",
  26: "AgentPerTransactionLimit",
  27: "AgentApprovalRequired",
  28: "AlreadyExists",
  29: "InvalidState",
  30: "SettlementNothingDue",
  31: "InvalidConfig",
  32: "FeeTooHigh",
};

export interface DecodedContractError {
  contractCode: number;
  code: ChargeResult["code"];
  title: string;
  reason: string;
}

export function contractErrorCode(error: unknown): number | undefined {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const match = raw.match(/Error\(Contract,\s*#(\d+)\)/i) || raw.match(/Contract,\s*#(\d+)/i);
  return match ? Number(match[1]) : undefined;
}

export function decodeContractError(code: number): DecodedContractError {
  const decoded: Record<number, [ChargeResult["code"], string, string]> = {
    1: [
      "unauthorized",
      "Merchant not authorized",
      "The signing merchant does not match the merchant bound to this mandate.",
    ],
    2: [
      "unauthorized",
      "Merchant not authorized",
      "This merchant identity is not registered in the MANDATE contract.",
    ],
    3: [
      "unauthorized",
      "Merchant inactive",
      "This merchant has been disabled in the contract registry.",
    ],
    4: [
      "invalid",
      "Mandate not found",
      "No contract mandate matches this payment code or authorization.",
    ],
    5: [
      "not_activated",
      "Activation required",
      "The customer must approve this billing relationship before any charge can run.",
    ],
    6: [
      "paused",
      "Mandate is paused",
      "The customer paused future collections. Resume the mandate to allow charges.",
    ],
    7: [
      "revoked",
      "Mandate revoked",
      "This authorization was permanently revoked. Future charges are blocked.",
    ],
    8: [
      "expired",
      "Mandate expired",
      "This authorization has passed its on-chain expiry timestamp.",
    ],
    9: [
      "duplicate",
      "Mandate completed",
      "A completed one-time authorization cannot be charged again.",
    ],
    10: [
      "invalid",
      "Invalid amount",
      "The charge amount must be greater than zero.",
    ],
    11: [
      "over_limit",
      "Payment limit exceeded",
      "The requested amount exceeds this mandate's per-charge limit.",
    ],
    12: [
      "exact_amount",
      "Exact amount required",
      "This mandate authorizes only its configured exact amount.",
    ],
    13: [
      "renewal_approval",
      "Renewal approval required",
      "The customer must approve this renewal before it can be collected.",
    ],
    14: [
      "over_limit",
      "Total cap exceeded",
      "This charge would exceed the mandate's lifetime spending cap.",
    ],
    15: [
      "charge_limit",
      "Charge count reached",
      "This mandate has reached its maximum number of charges.",
    ],
    16: [
      "duplicate",
      "Duplicate invoice",
      "This invoice ID has already been processed by the contract.",
    ],
    17: [
      "price_increase",
      "Price approval required",
      "A price increase requires fresh customer approval.",
    ],
    18: [
      "duplicate",
      "Billing period already paid",
      "This billing period has already been collected under the mandate.",
    ],
    19: [
      "insufficient_funds",
      "Insufficient vault balance",
      "The customer vault does not hold enough USDC for this charge.",
    ],
    20: [
      "invalid",
      "Agent not found",
      "No contract agent matches this delegated authority.",
    ],
    21: [
      "agent_allowlist",
      "Agent is revoked",
      "The owner revoked this agent's delegated authority.",
    ],
    22: [
      "expired",
      "Agent authority expired",
      "This agent's delegated authority has expired on-chain.",
    ],
    23: [
      "agent_allowlist",
      "Merchant outside agent allowlist",
      "This merchant is not on the agent's approved merchant list.",
    ],
    24: [
      "agent_allowlist",
      "Category not permitted",
      "This merchant category is outside the agent's permitted categories.",
    ],
    25: [
      "agent_budget",
      "Agent budget exceeded",
      "This purchase would exceed the agent's shared monthly budget.",
    ],
    26: [
      "agent_limit",
      "Per-transaction limit exceeded",
      "This purchase exceeds the agent's per-transaction limit.",
    ],
    27: [
      "agent_approval",
      "Owner approval required",
      "Purchases above the approval threshold need the owner's approval.",
    ],
    28: [
      "invalid",
      "Record already exists",
      "An on-chain record already uses this identifier.",
    ],
    29: [
      "invalid",
      "Invalid mandate state",
      "The mandate is not in a state that allows this action.",
    ],
    30: [
      "invalid",
      "Nothing to settle",
      "There are no unsettled merchant entitlements to pay.",
    ],
    31: [
      "invalid",
      "Invalid configuration",
      "The contract rejected one or more configuration values.",
    ],
    32: [
      "invalid",
      "Fee too high",
      "The contract fee cannot exceed the configured maximum.",
    ],
  };
  const entry = decoded[code] ?? decoded[31];
  return {
    contractCode: code,
    code: entry[0],
    title: entry[1],
    reason: entry[2],
  };
}

import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import type { CreateAgentInput, CreateMandateInput } from "@/lib/types";
import { toAtomic } from "./amounts";

export type ScVal = xdr.ScVal;

export function addressVal(value: string): ScVal {
  return new Address(value).toScVal();
}

export function stringVal(value: string): ScVal {
  return nativeToScVal(value);
}

export function u32Val(value: number): ScVal {
  return nativeToScVal(value, { type: "u32" });
}

export function u64Val(value: number | bigint): ScVal {
  return nativeToScVal(BigInt(value), { type: "u64" });
}

export function i128Val(value: number | bigint): ScVal {
  return nativeToScVal(BigInt(value), { type: "i128" });
}

export function boolVal(value: boolean): ScVal {
  return nativeToScVal(value);
}

export function stringVecVal(values: string[]): ScVal {
  return xdr.ScVal.scvVec(values.map((value) => stringVal(value)));
}

export function optionalVal<T>(
  value: T | null | undefined,
  convert: (input: T) => ScVal,
): ScVal {
  return value === null || value === undefined ? xdr.ScVal.scvVoid() : convert(value);
}

export function structVal(fields: Record<string, ScVal>): ScVal {
  const entries = Object.keys(fields)
    .sort()
    .map(
      (key) =>
        new xdr.ScMapEntry({
          key: xdr.ScVal.scvSymbol(key),
          val: fields[key],
        }),
    );
  return xdr.ScVal.scvMap(entries);
}

export function paymentTypeCode(type: CreateMandateInput["type"]): number {
  switch (type) {
    case "one-time":
      return 0;
    case "fixed":
      return 1;
    case "variable":
      return 2;
    case "agent":
      return 3;
    case "conditional":
      return 4;
  }
}

export function sourceCode(source: string | undefined): number {
  switch (source) {
    case "renewal":
      return 1;
    case "agent":
      return 2;
    case "playground":
      return 3;
    default:
      return 0;
  }
}

export interface MandateInputScVal {
  id: string;
  code: string;
  merchantId: string;
  paymentType: number;
  maxAmount: bigint;
  exactAmount: bigint | null;
  intervalDays: number;
  nextChargeAt: number;
  expiresAt: number;
  autoRenew: boolean;
  requireRenewalApproval: boolean;
  billingDay: number;
  totalCap: bigint | null;
  maxCharges: number | null;
  allowPriceIncrease: boolean;
  agentId: string | null;
  description: string;
}

export function mandateInputVal(input: MandateInputScVal): ScVal {
  return structVal({
    id: stringVal(input.id),
    code: stringVal(input.code),
    merchant_id: stringVal(input.merchantId),
    payment_type: u32Val(input.paymentType),
    max_amount: i128Val(input.maxAmount),
    exact_amount: optionalVal(input.exactAmount, i128Val),
    interval_days: u32Val(input.intervalDays),
    next_charge_at: u64Val(input.nextChargeAt),
    expires_at: u64Val(input.expiresAt),
    auto_renew: boolVal(input.autoRenew),
    require_renewal_approval: boolVal(input.requireRenewalApproval),
    billing_day: u32Val(input.billingDay),
    total_cap: optionalVal(input.totalCap, i128Val),
    max_charges: optionalVal(input.maxCharges, u32Val),
    allow_price_increase: boolVal(input.allowPriceIncrease),
    agent_id: optionalVal(input.agentId, stringVal),
    description: stringVal(input.description),
  });
}

export interface AgentChildScVal {
  id: string;
  code: string;
  merchantId: string;
  maxAmount: bigint;
  description: string;
}

export interface AgentInputScVal {
  id: string;
  name: string;
  role: string;
  description: string;
  publicKey: string;
  monthlyBudget: bigint;
  perTransaction: bigint;
  approvalThreshold: bigint;
  allowlist: string[];
  categories: string[];
  expiresAt: number;
  children: AgentChildScVal[];
}

export function agentInputVal(input: AgentInputScVal): ScVal {
  return structVal({
    id: stringVal(input.id),
    name: stringVal(input.name),
    role: stringVal(input.role),
    description: stringVal(input.description),
    public_key: stringVal(input.publicKey),
    monthly_budget: i128Val(input.monthlyBudget),
    per_transaction: i128Val(input.perTransaction),
    approval_threshold: i128Val(input.approvalThreshold),
    allowlist: stringVecVal(input.allowlist),
    categories: stringVecVal(input.categories),
    expires_at: u64Val(input.expiresAt),
    children: xdr.ScVal.scvVec(
      input.children.map((child) =>
        structVal({
          id: stringVal(child.id),
          code: stringVal(child.code),
          merchant_id: stringVal(child.merchantId),
          max_amount: i128Val(child.maxAmount),
          description: stringVal(child.description),
        }),
      ),
    ),
  });
}

export function childMandateInputs(input: CreateAgentInput): AgentChildScVal[] {
  const cap = Math.min(input.perTransaction, input.monthlyBudget);
  return input.allowlist.map((merchantId, index) => ({
    id: `mdt_${input.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 16)}_${index}`,
    code: randomCode(),
    merchantId,
    maxAmount: toAtomic(cap),
    description: `${input.name.trim()} agent — ${merchantId} delegation`,
  }));
}

function randomCode() {
  let code = "";
  for (let index = 0; index < 16; index += 1) {
    code += Math.floor(Math.random() * 10).toString();
  }
  return code;
}

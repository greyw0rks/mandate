import type {
  AgentActivity,
  Charge,
  LedgerState,
  Mandate,
  Merchant,
  Settlement,
  VaultTransaction,
} from "./types";
import { rollForwardNextCharge } from "./format";

export const MERCHANTS: Merchant[] = [
  {
    id: "reel",
    name: "ReelRank",
    product: "Movie ratings & personalized picks",
    category: "Entertainment",
    price: 15,
    intervalLabel: "per UTC calendar month",
    intervalDays: 30,
    payoutAddress: "GA4R…REEL9F2K",
    accent: "#D46A50",
    description:
      "Personalized picks, watchlists and ratings for movie night. One plan, one clear monthly price.",
  },
  {
    id: "quill",
    name: "Quill",
    product: "AI writing software",
    category: "Software",
    price: 10,
    intervalLabel: "per UTC calendar month",
    intervalDays: 30,
    payoutAddress: "GB7Q…QUILL3M8P",
    accent: "#E7C779",
    description:
      "A quiet, fast writing studio for drafts, notes and long-form work.",
  },
  {
    id: "stack",
    name: "Stack",
    product: "Developer hosting",
    category: "Infrastructure",
    price: 5,
    intervalLabel: "per UTC calendar month",
    intervalDays: 30,
    payoutAddress: "GC2S…STACK7Q1D",
    accent: "#7BB661",
    description:
      "Edge-ready hosting for small products, previews and background workers.",
  },
];

const HEX = "0123456789abcdef";

export function demoHash(seed: string, length = 64) {
  let out = "";
  let value = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    value ^= seed.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  for (let i = 0; i < length; i += 1) {
    value = Math.imul(value ^ (value >>> 15), 2246822519);
    value ^= value >>> 13;
    out += HEX[(value >>> 0) & 15];
  }
  return out;
}

export function shortHash(hash: string, head = 8, tail = 6) {
  if (hash.length <= head + tail + 1) return hash;
  return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}

function seedSettlementCharges(): Charge[] {
  const groups = [
    { merchantId: "reel", count: 25, amount: 15 },
    { merchantId: "quill", count: 15, amount: 15 },
    { merchantId: "stack", count: 10, amount: 15 },
  ];
  const charges: Charge[] = [];
  let index = 0;
  groups.forEach((group) => {
    for (let i = 0; i < group.count; i += 1) {
      const id = `chg_batch_${String(index).padStart(3, "0")}`;
      const hoursAgo = index * 3 + 2;
      const date = new Date(Date.UTC(2026, 11, 22, 12, 0, 0) - hoursAgo * 3600 * 1000);
      const customerNo = 100 + ((index * 7) % 180);
      charges.push({
        id,
        mandateId: `mdt_batch_${group.merchantId}_${String(i + 1).padStart(2, "0")}`,
        merchantId: group.merchantId,
        customerId: `cust_${customerNo}`,
        amount: group.amount,
        asset: "USDC",
        status: "confirmed",
        invoiceId: `inv_0042_${group.merchantId}_${String(i + 1).padStart(2, "0")}`,
        billingPeriod: "2026-12",
        txHash: demoHash(`${id}:${group.merchantId}`),
        createdAt: date.toISOString(),
        settled: false,
        settlementBatch: "0042",
        source: "seed",
        description: `${MERCHANTS.find((merchant) => merchant.id === group.merchantId)?.name ?? "Merchant"} subscription renewal`,
      });
      index += 1;
    }
  });
  return charges;
}

function seedPersonalCharges(): Charge[] {
  return [
    {
      id: "chg_me_001",
      mandateId: "mdt_reel_01",
      merchantId: "reel",
      customerId: "me",
      amount: 15,
      asset: "USDC",
      status: "confirmed",
      invoiceId: "inv_reel_2026_11",
      billingPeriod: "2026-11",
      txHash: demoHash("me:reel:2026-11"),
      createdAt: "2026-11-18T09:12:00.000Z",
      settled: true,
      settlementBatch: "0041",
      source: "renewal",
      description: "ReelRank monthly renewal",
    },
    {
      id: "chg_me_002",
      mandateId: "mdt_quill_01",
      merchantId: "quill",
      customerId: "me",
      amount: 10,
      asset: "USDC",
      status: "confirmed",
      invoiceId: "inv_quill_2026_11",
      billingPeriod: "2026-11",
      txHash: demoHash("me:quill:2026-11"),
      createdAt: "2026-11-17T14:35:00.000Z",
      settled: true,
      settlementBatch: "0041",
      source: "renewal",
      description: "Quill monthly renewal",
    },
    {
      id: "chg_me_003",
      mandateId: "mdt_stack_01",
      merchantId: "stack",
      customerId: "me",
      amount: 5,
      asset: "USDC",
      status: "confirmed",
      invoiceId: "inv_stack_2026_11",
      billingPeriod: "2026-11",
      txHash: demoHash("me:stack:2026-11"),
      createdAt: "2026-11-12T11:04:00.000Z",
      settled: true,
      settlementBatch: "0041",
      source: "renewal",
      description: "Stack monthly renewal",
    },
    {
      id: "chg_me_004",
      mandateId: "mdt_reel_01",
      merchantId: "reel",
      customerId: "me",
      amount: 40,
      asset: "USDC",
      status: "declined",
      invoiceId: "inv_reel_2026_12_overage",
      billingPeriod: "2026-12",
      txHash: demoHash("declined:reel:overage"),
      createdAt: "2026-12-22T10:18:00.000Z",
      settled: true,
      source: "checkout",
      reason: "Amount exceeds the 15.00 USDC mandate limit",
      description: "ReelRank attempted a 40.00 USDC charge",
    },
    {
      id: "chg_me_005",
      mandateId: "mdt_reel_01",
      merchantId: "reel",
      customerId: "me",
      amount: 20,
      asset: "USDC",
      status: "declined",
      invoiceId: "inv_reel_2026_11",
      billingPeriod: "2026-11",
      txHash: demoHash("declined:reel:duplicate"),
      createdAt: "2026-12-22T10:21:00.000Z",
      settled: true,
      source: "checkout",
      reason: "Duplicate invoice inv_reel_2026_11 was already processed",
      description: "Duplicate invoice attempt",
    },
  ];
}

const seedMandates: Mandate[] = [
  {
    id: "mdt_reel_01",
    code: "8392 7192 4821 9302",
    merchantId: "reel",
    category: "Entertainment",
    type: "fixed",
    maxAmount: 15,
    exactAmount: 15,
    asset: "USDC",
    intervalDays: 30,
    intervalLabel: "Monthly",
    nextCharge: "2026-12-18",
    expiresAt: "2036-12-31",
    status: "active",
    autoRenew: true,
    totalSpent: 320,
    totalCap: 500,
    createdAt: "2025-12-18T09:00:00.000Z",
    billingDay: 18,
    lastChargePeriod: "2026-11",
    description: "ReelRank Plus — fixed recurring plan",
  },
  {
    id: "mdt_quill_01",
    code: "4451 8930 2274 1098",
    merchantId: "quill",
    category: "Software",
    type: "fixed",
    maxAmount: 10,
    exactAmount: 10,
    asset: "USDC",
    intervalDays: 30,
    intervalLabel: "Monthly",
    nextCharge: "2026-12-17",
    expiresAt: "2027-12-17",
    status: "active",
    autoRenew: true,
    totalSpent: 140,
    totalCap: 240,
    createdAt: "2026-01-17T12:00:00.000Z",
    billingDay: 17,
    lastChargePeriod: "2026-11",
    description: "Quill AI writing — monthly plan",
  },
  {
    id: "mdt_stack_01",
    code: "7024 1193 6650 3381",
    merchantId: "stack",
    category: "Infrastructure",
    type: "fixed",
    maxAmount: 5,
    exactAmount: 5,
    asset: "USDC",
    intervalDays: 30,
    intervalLabel: "Monthly",
    nextCharge: "2026-12-27",
    expiresAt: "2027-06-27",
    status: "active",
    autoRenew: true,
    totalSpent: 55,
    totalCap: 120,
    createdAt: "2026-05-27T08:30:00.000Z",
    billingDay: 27,
    lastChargePeriod: "2026-11",
    description: "Stack developer hosting — starter plan",
  },
  {
    id: "mdt_quill_annual",
    code: "9130 5548 2071 6630",
    merchantId: "quill",
    category: "Software",
    type: "fixed",
    maxAmount: 120,
    exactAmount: 120,
    asset: "USDC",
    intervalDays: 365,
    intervalLabel: "Yearly",
    nextCharge: "2027-01-09",
    expiresAt: "2028-01-09",
    status: "paused",
    autoRenew: false,
    totalSpent: 120,
    totalCap: 360,
    createdAt: "2026-01-09T10:00:00.000Z",
    billingDay: 9,
    lastChargePeriod: "2026-01",
    description: "Quill team archive — paused for review",
  },
  {
    id: "mdt_agent_stack",
    code: "1190 4472 8831 7201",
    merchantId: "stack",
    category: "Infrastructure",
    type: "agent",
    maxAmount: 5,
    asset: "USDC",
    intervalDays: 0,
    intervalLabel: "Per purchase",
    nextCharge: "2027-03-22",
    expiresAt: "2027-03-22",
    status: "active",
    autoRenew: false,
    totalSpent: 15,
    createdAt: "2026-12-01T09:00:00.000Z",
    agentId: "agt_kite_01",
    description: "Kite agent — Stack hosting delegation",
  },
  {
    id: "mdt_agent_quill",
    code: "6628 3051 9440 2197",
    merchantId: "quill",
    category: "Software",
    type: "agent",
    maxAmount: 10,
    asset: "USDC",
    intervalDays: 0,
    intervalLabel: "Per purchase",
    nextCharge: "2027-03-22",
    expiresAt: "2027-03-22",
    status: "active",
    autoRenew: false,
    totalSpent: 0,
    createdAt: "2026-12-01T09:00:00.000Z",
    agentId: "agt_kite_01",
    description: "Kite agent — Quill writing delegation",
  },
];

const seedVaultTransactions: VaultTransaction[] = [
  {
    id: "vtx_001",
    type: "deposit",
    amount: 1500,
    asset: "USDC",
    status: "confirmed",
    counterparty: "Stellar testnet vault",
    txHash: demoHash("vault:deposit:1500"),
    createdAt: "2026-12-02T08:16:00.000Z",
  },
  {
    id: "vtx_002",
    type: "charge",
    amount: 20,
    asset: "USDC",
    status: "confirmed",
    counterparty: "ReelRank",
    txHash: demoHash("vault:charge:reel:20"),
    createdAt: "2026-11-18T09:12:00.000Z",
  },
  {
    id: "vtx_003",
    type: "charge",
    amount: 10,
    asset: "USDC",
    status: "confirmed",
    counterparty: "Quill",
    txHash: demoHash("vault:charge:quill:10"),
    createdAt: "2026-11-17T14:35:00.000Z",
  },
  {
    id: "vtx_004",
    type: "charge",
    amount: 5,
    asset: "USDC",
    status: "confirmed",
    counterparty: "Stack",
    txHash: demoHash("vault:charge:stack:5"),
    createdAt: "2026-11-12T11:04:00.000Z",
  },
  {
    id: "vtx_005",
    type: "deposit",
    amount: 300,
    asset: "USDC",
    status: "confirmed",
    counterparty: "Stellar testnet vault",
    txHash: demoHash("vault:deposit:300"),
    createdAt: "2026-11-03T12:02:00.000Z",
  },
];

const seedAgentActivity: AgentActivity[] = [
  {
    id: "aat_001",
    agentId: "agt_kite_01",
    kind: "purchase",
    title: "Stack hosting",
    detail: "Agent bought a developer hosting plan.",
    amount: 5,
    merchantId: "stack",
    status: "confirmed",
    createdAt: "2026-12-18T16:40:00.000Z",
    txHash: demoHash("agent:stack:5"),
  },
  {
    id: "aat_002",
    agentId: "agt_kite_01",
    kind: "purchase",
    title: "Quill AI writing",
    detail: "Agent renewed the writing workspace.",
    amount: 10,
    merchantId: "quill",
    status: "confirmed",
    createdAt: "2026-12-17T13:12:00.000Z",
    txHash: demoHash("agent:quill:10"),
  },
  {
    id: "aat_003",
    agentId: "agt_kite_01",
    kind: "declined",
    title: "ReelRank Plus",
    detail: "Merchant is outside this agent's allowlist.",
    amount: 15,
    merchantId: "reel",
    status: "declined",
    createdAt: "2026-12-16T10:05:00.000Z",
  },
  {
    id: "aat_004",
    agentId: "agt_kite_01",
    kind: "declined",
    title: "Stack annual plan",
    detail: "20.00 USDC exceeds the 15.00 USDC per-transaction limit.",
    amount: 20,
    merchantId: "stack",
    status: "declined",
    createdAt: "2026-12-15T18:21:00.000Z",
  },
];

const seedSettlements: Settlement[] = [
  {
    id: "stl_0041",
    batchNo: "0041",
    kind: "batch",
    status: "settled",
    chargeIds: Array.from(
      { length: 18 },
      (_, index) => `chg_history_${String(index).padStart(2, "0")}`,
    ),
    merchantIds: ["reel", "quill", "stack"],
    gross: 270,
    adjustments: 0,
    paid: 270,
    payouts: [
      { merchantId: "reel", amount: 135, status: "settled", txHash: demoHash("payout:0041:reel") },
      { merchantId: "quill", amount: 90, status: "settled", txHash: demoHash("payout:0041:quill") },
      { merchantId: "stack", amount: 45, status: "settled", txHash: demoHash("payout:0041:stack") },
    ],
    txHash: demoHash("settlement:0041"),
    createdAt: "2026-12-15T18:00:00.000Z",
  },
];

export const DEMO_STARTING_BALANCE = 1250;

export function createSeedState(): LedgerState {
  return {
    version: 1,
    merchants: MERCHANTS,
    mandates: seedMandates.map((mandate) => ({
      ...mandate,
      nextCharge:
        mandate.intervalDays > 0
          ? rollForwardNextCharge(mandate.nextCharge, mandate.intervalDays)
          : mandate.nextCharge,
    })),
    charges: [...seedSettlementCharges(), ...seedPersonalCharges()],
    settlements: seedSettlements.map((settlement) => ({
      ...settlement,
      payouts: settlement.payouts.map((payout) => ({ ...payout })),
    })),
    vault: {
      available: DEMO_STARTING_BALANCE,
      pending: 10,
      lifetime: 2450,
      lowBalanceThreshold: 150,
      transactions: seedVaultTransactions.map((transaction) => ({ ...transaction })),
    },
    agents: [
      {
        id: "agt_kite_01",
        name: "Kite",
        role: "Coding agent",
        description:
          "Buys hosting, storage and writing tools for the studio. Never withdraws funds.",
        publicKey: "GA7K…Q2LM",
        status: "active",
        monthlyBudget: 50,
        perTransaction: 15,
        approvalThreshold: 15,
        spent: 15,
        allowlist: ["stack", "quill"],
        categories: ["Infrastructure", "Software"],
        expiresAt: "2027-03-22",
        childMandateIds: ["mdt_agent_stack", "mdt_agent_quill"],
        lastActive: "2026-12-18T16:40:00.000Z",
        avatarTone: "#A2CE73",
      },
    ],
    agentActivity: seedAgentActivity.map((activity) => ({ ...activity })),
    metrics: {
      monthlyCommitments: 285,
      paidThisMonth: 164,
      monthlyBaseline: 285,
      paidBaseline: 164,
    },
    nextBatchNo: 42,
  };
}

export function merchantById(merchants: Merchant[], id: string) {
  return merchants.find((merchant) => merchant.id === id);
}

export function formatCodeInput(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

export function isSeedableState(value: unknown): value is LedgerState {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<LedgerState>;
  return (
    candidate.version === 1 &&
    Array.isArray(candidate.merchants) &&
    Array.isArray(candidate.mandates) &&
    Array.isArray(candidate.charges) &&
    Boolean(candidate.vault)
  );
}

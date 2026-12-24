import fs from "node:fs";
import path from "node:path";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../../convex/_generated/api";
import type {
  AgentActivity,
  Charge,
  VaultTransaction,
  WebhookDelivery,
  WebhookEndpoint,
} from "@/lib/types";

export interface PendingAgentApproval {
  id: string;
  agentId: string;
  merchantId: string;
  mandateId: string;
  amount: number;
  invoiceId: string;
  description: string;
  createdAt: string;
}

export type OperationStatus =
  | "requested"
  | "submitted"
  | "confirmed"
  | "rejected"
  | "unknown";

export interface OperationRecord {
  id: string;
  kind: "charge" | "activation" | "mandate" | "settlement" | "claim" | "agent" | "vault";
  status: OperationStatus;
  txHash?: string;
  invoiceId?: string;
  merchantId?: string;
  mandateId?: string;
  amount?: number;
  createdAt: string;
  updatedAt: string;
  errorCode?: string;
  error?: string;
}

export interface LiveJournal {
  version: 1;
  txHashes: Record<string, string>;
  vaultTransactions: VaultTransaction[];
  agentActivity: AgentActivity[];
  pendingApprovals: PendingAgentApproval[];
  declinedCharges: Charge[];
  operations: OperationRecord[];
  webhooks: WebhookEndpoint[];
  webhookDeliveries: WebhookDelivery[];
}

const JOURNAL_FILE =
  process.env.MANDATE_JOURNAL_FILE?.trim() ||
  path.join(process.cwd(), ".mandate-live-state.json");
const ACTIVITY_LIMIT = 250;
const WEBHOOK_LIMIT = 50;
const DELIVERY_LIMIT = 200;

function emptyJournal(): LiveJournal {
  return {
    version: 1,
    txHashes: {},
    vaultTransactions: [],
    agentActivity: [],
    pendingApprovals: [],
    declinedCharges: [],
    operations: [],
    webhooks: [],
    webhookDeliveries: [],
  };
}

function normaliseJournal(
  parsed: Partial<LiveJournal> | null | undefined,
): LiveJournal {
  const source = parsed ?? {};
  return {
    version: 1,
    txHashes: source.txHashes ?? {},
    vaultTransactions: Array.isArray(source.vaultTransactions)
      ? source.vaultTransactions
      : [],
    agentActivity: Array.isArray(source.agentActivity) ? source.agentActivity : [],
    pendingApprovals: Array.isArray(source.pendingApprovals)
      ? source.pendingApprovals
      : [],
    declinedCharges: Array.isArray(source.declinedCharges)
      ? source.declinedCharges
      : [],
    operations: Array.isArray(source.operations) ? source.operations : [],
    webhooks: Array.isArray(source.webhooks) ? source.webhooks : [],
    webhookDeliveries: Array.isArray(source.webhookDeliveries)
      ? source.webhookDeliveries
      : [],
  };
}

let convexClient: ConvexHttpClient | null = null;

function getConvexClient(): ConvexHttpClient | null {
  const url = (
    process.env.CONVEX_URL ??
    process.env.NEXT_PUBLIC_CONVEX_URL ??
    ""
  ).trim();
  if (!url) return null;
  if (!convexClient) convexClient = new ConvexHttpClient(url);
  return convexClient;
}

function clean<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function readJournalFile(): LiveJournal {
  try {
    const parsed = JSON.parse(
      fs.readFileSync(JOURNAL_FILE, "utf8"),
    ) as Partial<LiveJournal>;
    return normaliseJournal(parsed);
  } catch {
    return emptyJournal();
  }
}

function writeJournalFile(journal: LiveJournal) {
  fs.mkdirSync(path.dirname(JOURNAL_FILE), { recursive: true });
  const temporary = `${JOURNAL_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(journal, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temporary, JOURNAL_FILE);
}

function updateJournalFile<T>(mutate: (journal: LiveJournal) => T): T {
  const journal = readJournalFile();
  const result = mutate(journal);
  writeJournalFile(journal);
  return result;
}

function upsertFront<T extends { id: string }>(
  items: T[],
  item: T,
  limit: number,
): T[] {
  return [item, ...items.filter((existing) => existing.id !== item.id)].slice(0, limit);
}

export async function readJournal(): Promise<LiveJournal> {
  const convex = getConvexClient();
  if (!convex) return readJournalFile();
  const remote = await convex.query(api.journal.get, {});
  return normaliseJournal(remote as Partial<LiveJournal> | null);
}

export async function recordTxHash(key: string, hash: string): Promise<void> {
  const convex = getConvexClient();
  if (convex) {
    await convex.mutation(api.journal.recordTxHash, { key, hash });
    return;
  }
  updateJournalFile((journal) => {
    journal.txHashes[key] = hash;
  });
}

export async function recordVaultTransaction(
  transaction: VaultTransaction,
): Promise<void> {
  const convex = getConvexClient();
  if (convex) {
    await convex.mutation(api.journal.upsertVaultTransaction, {
      transaction: clean(transaction),
    });
    return;
  }
  updateJournalFile((journal) => {
    journal.vaultTransactions = upsertFront(
      journal.vaultTransactions,
      transaction,
      ACTIVITY_LIMIT,
    );
  });
}

export async function recordAgentActivity(activity: AgentActivity): Promise<void> {
  const convex = getConvexClient();
  if (convex) {
    await convex.mutation(api.journal.upsertAgentActivity, {
      activity: clean(activity),
    });
    return;
  }
  updateJournalFile((journal) => {
    journal.agentActivity = upsertFront(
      journal.agentActivity,
      activity,
      ACTIVITY_LIMIT,
    );
  });
}

export async function recordDeclinedCharge(charge: Charge): Promise<void> {
  const convex = getConvexClient();
  if (convex) {
    await convex.mutation(api.journal.upsertDeclinedCharge, {
      charge: clean(charge),
    });
    return;
  }
  updateJournalFile((journal) => {
    journal.declinedCharges = upsertFront(
      journal.declinedCharges,
      charge,
      ACTIVITY_LIMIT,
    );
  });
}

export async function upsertPendingApproval(
  approval: PendingAgentApproval,
): Promise<void> {
  const convex = getConvexClient();
  if (convex) {
    await convex.mutation(api.journal.upsertPendingApproval, {
      approval: clean(approval),
    });
    return;
  }
  updateJournalFile((journal) => {
    journal.pendingApprovals = upsertFront(
      journal.pendingApprovals,
      approval,
      ACTIVITY_LIMIT,
    );
  });
}

export async function findPendingApproval(
  activityId: string,
  agentId: string,
): Promise<PendingAgentApproval | undefined> {
  const journal = await readJournal();
  return journal.pendingApprovals.find(
    (approval) => approval.id === activityId && approval.agentId === agentId,
  );
}

export async function removePendingApproval(activityId: string): Promise<void> {
  const convex = getConvexClient();
  if (convex) {
    await convex.mutation(api.journal.removePendingApproval, { id: activityId });
    return;
  }
  updateJournalFile((journal) => {
    journal.pendingApprovals = journal.pendingApprovals.filter(
      (item) => item.id !== activityId,
    );
  });
}

export async function upsertOperation(operation: OperationRecord): Promise<void> {
  const convex = getConvexClient();
  if (convex) {
    await convex.mutation(api.journal.upsertOperation, {
      operation: clean(operation),
    });
    return;
  }
  updateJournalFile((journal) => {
    journal.operations = upsertFront(
      journal.operations,
      operation,
      ACTIVITY_LIMIT,
    );
  });
}

export async function updateOperation(
  id: string,
  patch: Partial<OperationRecord>,
): Promise<OperationRecord | null> {
  const convex = getConvexClient();
  if (convex) {
    const next = await convex.mutation(api.journal.updateOperation, {
      id,
      patch: clean(patch),
    });
    return (next as OperationRecord | null) ?? null;
  }
  return updateJournalFile((journal) => {
    const existing = journal.operations.find((item) => item.id === id);
    if (!existing) return null;
    const next: OperationRecord = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };
    journal.operations = upsertFront(journal.operations, next, ACTIVITY_LIMIT);
    return next;
  });
}

export async function findOperationByInvoice(
  merchantId: string,
  invoiceId: string,
): Promise<OperationRecord | undefined> {
  const journal = await readJournal();
  return journal.operations.find(
    (operation) =>
      operation.kind === "charge" &&
      operation.merchantId === merchantId &&
      operation.invoiceId === invoiceId,
  );
}

export async function findOperationById(
  id: string,
): Promise<OperationRecord | undefined> {
  const journal = await readJournal();
  return journal.operations.find((operation) => operation.id === id);
}

export async function recordWebhookEndpoint(
  endpoint: WebhookEndpoint,
): Promise<void> {
  const convex = getConvexClient();
  if (convex) {
    await convex.mutation(api.journal.upsertWebhook, {
      endpoint: clean(endpoint),
    });
    return;
  }
  updateJournalFile((journal) => {
    journal.webhooks = upsertFront(journal.webhooks, endpoint, WEBHOOK_LIMIT);
  });
}

export async function removeWebhookEndpoint(id: string): Promise<void> {
  const convex = getConvexClient();
  if (convex) {
    await convex.mutation(api.journal.removeWebhook, { id });
    return;
  }
  updateJournalFile((journal) => {
    journal.webhooks = journal.webhooks.filter((endpoint) => endpoint.id !== id);
  });
}

export async function recordWebhookDelivery(
  delivery: WebhookDelivery,
): Promise<void> {
  const convex = getConvexClient();
  if (convex) {
    await convex.mutation(api.journal.upsertWebhookDelivery, {
      delivery: clean(delivery),
    });
    return;
  }
  updateJournalFile((journal) => {
    journal.webhookDeliveries = upsertFront(
      journal.webhookDeliveries,
      delivery,
      DELIVERY_LIMIT,
    );
  });
}

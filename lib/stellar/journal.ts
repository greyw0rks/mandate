import fs from "node:fs";
import path from "node:path";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../../convex/_generated/api";
import type {
  AgentActivity,
  Charge,
  StoredApiKeyRecord,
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
  apiKeys: StoredApiKeyRecord[];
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

export type StoredApiKeyMetadata = Omit<StoredApiKeyRecord, "secretHash">;

const ACTIVITY_LIMIT = 250;
const WEBHOOK_LIMIT = 50;
const DELIVERY_LIMIT = 200;

function journalFile() {
  return (
    process.env.MANDATE_JOURNAL_FILE?.trim() ||
    path.join(process.cwd(), ".mandate-live-state.json")
  );
}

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
    apiKeys: [],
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
    apiKeys: Array.isArray(source.apiKeys) ? source.apiKeys : [],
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

function convexSecret(): string | undefined {
  return process.env.MANDATE_CONVEX_SECRET?.trim() || undefined;
}

export function isConvexJournalEnabled(): boolean {
  return getConvexClient() !== null;
}

function clean<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function readJournalFile(): LiveJournal {
  try {
    const parsed = JSON.parse(
      fs.readFileSync(journalFile(), "utf8"),
    ) as Partial<LiveJournal>;
    return normaliseJournal(parsed);
  } catch {
    return emptyJournal();
  }
}

function writeJournalFile(journal: LiveJournal) {
  const file = journalFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(journal, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temporary, file);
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
  const remote = await convex.query(api.journal.snapshot, {
    serverSecret: convexSecret(),
  });
  return normaliseJournal(remote as Partial<LiveJournal> | null);
}

export async function recordTxHash(key: string, hash: string): Promise<void> {
  const convex = getConvexClient();
  if (convex) {
    await convex.mutation(api.journal.recordTxHash, {
      key,
      hash,
      serverSecret: convexSecret(),
    });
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
    await convex.mutation(api.journal.upsertRecord, {
      collection: "vaultTransactions",
      record: clean(transaction),
      serverSecret: convexSecret(),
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
    await convex.mutation(api.journal.upsertRecord, {
      collection: "agentActivity",
      record: clean(activity),
      serverSecret: convexSecret(),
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
    await convex.mutation(api.journal.upsertRecord, {
      collection: "declinedCharges",
      record: clean(charge),
      serverSecret: convexSecret(),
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
    await convex.mutation(api.journal.upsertRecord, {
      collection: "pendingApprovals",
      record: clean(approval),
      serverSecret: convexSecret(),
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
    await convex.mutation(api.journal.deleteRecord, {
      collection: "pendingApprovals",
      id: activityId,
      serverSecret: convexSecret(),
    });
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
    await convex.mutation(api.journal.upsertRecord, {
      collection: "operations",
      record: clean(operation),
      serverSecret: convexSecret(),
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
      serverSecret: convexSecret(),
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
    await convex.mutation(api.journal.upsertRecord, {
      collection: "webhooks",
      record: clean(endpoint),
      serverSecret: convexSecret(),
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
    await convex.mutation(api.journal.deleteRecord, {
      collection: "webhooks",
      id,
      serverSecret: convexSecret(),
    });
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
      serverSecret: convexSecret(),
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

export async function enqueueConvexWebhookDeliveries(input: {
  event: string;
  eventId: string;
  payload: unknown;
  dedupeKey?: string;
  deliveries: Array<{ deliveryId: string; endpointId: string }>;
}): Promise<WebhookDelivery[]> {
  const convex = getConvexClient();
  if (!convex) {
    throw new Error("Convex is not configured for durable webhook delivery.");
  }
  const created = await convex.mutation(api.webhooks.enqueue, {
    event: input.event,
    eventId: input.eventId,
    payload: clean(input.payload),
    ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
    deliveries: input.deliveries,
    serverSecret: convexSecret(),
  });
  return created as WebhookDelivery[];
}

export async function retryQueuedWebhookDelivery(
  deliveryId: string,
): Promise<WebhookDelivery | null> {
  const convex = getConvexClient();
  if (!convex) return null;
  const updated = await convex.mutation(api.webhooks.retry, {
    deliveryId,
    serverSecret: convexSecret(),
  });
  return (updated as WebhookDelivery | null) ?? null;
}

export async function listStoredApiKeyMetadata(): Promise<StoredApiKeyMetadata[]> {
  const convex = getConvexClient();
  if (convex) {
    const rows = await convex.query(api.apiKeys.list, {
      serverSecret: convexSecret(),
    });
    return rows as StoredApiKeyMetadata[];
  }
  return readJournalFile().apiKeys.map(({ secretHash: _secretHash, ...key }) => key);
}

export async function findStoredApiKeyByHash(
  secretHash: string,
): Promise<StoredApiKeyMetadata | null> {
  const convex = getConvexClient();
  if (convex) {
    const row = await convex.query(api.apiKeys.findByHash, {
      secretHash,
      serverSecret: convexSecret(),
    });
    return (row as StoredApiKeyMetadata | null) ?? null;
  }
  const row = readJournalFile().apiKeys.find((key) => key.secretHash === secretHash);
  if (!row) return null;
  const { secretHash: _secretHash, ...metadata } = row;
  return metadata;
}

export async function insertStoredApiKey(record: StoredApiKeyRecord): Promise<StoredApiKeyRecord> {
  const convex = getConvexClient();
  if (convex) {
    const created = await convex.mutation(api.apiKeys.create, {
      keyId: record.id,
      merchantId: record.merchantId,
      label: record.label,
      scopes: record.scopes,
      secretHash: record.secretHash,
      keyHint: record.keyHint,
      createdBy: record.createdBy,
      createdAt: record.createdAt,
      serverSecret: convexSecret(),
    });
    return created as StoredApiKeyRecord;
  }
  updateJournalFile((journal) => {
    journal.apiKeys = upsertFront(journal.apiKeys, record, WEBHOOK_LIMIT);
  });
  return record;
}

export async function revokeStoredApiKey(
  keyId: string,
): Promise<StoredApiKeyMetadata | null> {
  const convex = getConvexClient();
  if (convex) {
    const row = await convex.mutation(api.apiKeys.revoke, {
      keyId,
      serverSecret: convexSecret(),
    });
    return (row as StoredApiKeyMetadata | null) ?? null;
  }
  return updateJournalFile((journal) => {
    const existing = journal.apiKeys.find((key) => key.id === keyId);
    if (!existing) return null;
    existing.active = false;
    existing.revokedAt = new Date().toISOString();
    const { secretHash: _secretHash, ...metadata } = existing;
    return metadata;
  });
}

export async function readLatestAutomationRun(
  kind = "settlement",
): Promise<AutomationRun | null> {
  const convex = getConvexClient();
  if (!convex) return null;
  const row = await convex.query(api.automation.latest, {
    kind,
    serverSecret: convexSecret(),
  });
  return (row as AutomationRun | null) ?? null;
}

export async function resetJournal(
  options: { includeApiKeys?: boolean } = {},
): Promise<{ storage: "convex" | "file"; apiKeysDeleted: number }> {
  const convex = getConvexClient();
  if (convex) {
    const result = (await convex.mutation(api.journal.resetDemo, {
      serverSecret: convexSecret(),
      includeApiKeys: options.includeApiKeys === true,
    })) as { apiKeysDeleted?: number };
    return { storage: "convex", apiKeysDeleted: result.apiKeysDeleted ?? 0 };
  }
  const file = journalFile();
  if (!fs.existsSync(file)) {
    return { storage: "file", apiKeysDeleted: 0 };
  }
  if (options.includeApiKeys) {
    const count = readJournalFile().apiKeys.length;
    fs.rmSync(file, { force: true });
    return { storage: "file", apiKeysDeleted: count };
  }
  const preserved = readJournalFile().apiKeys;
  writeJournalFile({ ...emptyJournal(), apiKeys: preserved });
  return { storage: "file", apiKeysDeleted: 0 };
}

import fs from "node:fs";
import path from "node:path";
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

export function readJournal(): LiveJournal {
  try {
    const parsed = JSON.parse(fs.readFileSync(JOURNAL_FILE, "utf8")) as Partial<LiveJournal>;
    return {
      version: 1,
      txHashes: parsed.txHashes ?? {},
      vaultTransactions: Array.isArray(parsed.vaultTransactions)
        ? parsed.vaultTransactions
        : [],
      agentActivity: Array.isArray(parsed.agentActivity) ? parsed.agentActivity : [],
      pendingApprovals: Array.isArray(parsed.pendingApprovals)
        ? parsed.pendingApprovals
        : [],
      declinedCharges: Array.isArray(parsed.declinedCharges)
        ? parsed.declinedCharges
        : [],
      operations: Array.isArray(parsed.operations) ? parsed.operations : [],
      webhooks: Array.isArray(parsed.webhooks) ? parsed.webhooks : [],
      webhookDeliveries: Array.isArray(parsed.webhookDeliveries)
        ? parsed.webhookDeliveries
        : [],
    };
  } catch {
    return emptyJournal();
  }
}

function writeJournal(journal: LiveJournal) {
  fs.mkdirSync(path.dirname(JOURNAL_FILE), { recursive: true });
  const temporary = `${JOURNAL_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(journal, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temporary, JOURNAL_FILE);
}

export function updateJournal<T>(mutate: (journal: LiveJournal) => T): T {
  const journal = readJournal();
  const result = mutate(journal);
  writeJournal(journal);
  return result;
}

export function recordTxHash(key: string, hash: string) {
  updateJournal((journal) => {
    journal.txHashes[key] = hash;
  });
}

export function recordVaultTransaction(transaction: VaultTransaction) {
  updateJournal((journal) => {
    journal.vaultTransactions = [
      transaction,
      ...journal.vaultTransactions.filter((item) => item.id !== transaction.id),
    ].slice(0, 250);
  });
}

export function recordAgentActivity(activity: AgentActivity) {
  updateJournal((journal) => {
    journal.agentActivity = [
      activity,
      ...journal.agentActivity.filter((item) => item.id !== activity.id),
    ].slice(0, 250);
  });
}

export function recordDeclinedCharge(charge: Charge) {
  updateJournal((journal) => {
    journal.declinedCharges = [
      charge,
      ...journal.declinedCharges.filter((item) => item.id !== charge.id),
    ].slice(0, 250);
  });
}

export function upsertPendingApproval(approval: PendingAgentApproval) {
  updateJournal((journal) => {
    journal.pendingApprovals = [
      approval,
      ...journal.pendingApprovals.filter((item) => item.id !== approval.id),
    ];
  });
}

export function findPendingApproval(activityId: string, agentId: string) {
  return readJournal().pendingApprovals.find(
    (approval) => approval.id === activityId && approval.agentId === agentId,
  );
}

export function removePendingApproval(activityId: string) {
  updateJournal((journal) => {
    journal.pendingApprovals = journal.pendingApprovals.filter(
      (item) => item.id !== activityId,
    );
  });
}

export function upsertOperation(operation: OperationRecord) {
  updateJournal((journal) => {
    journal.operations = [
      operation,
      ...journal.operations.filter((item) => item.id !== operation.id),
    ].slice(0, 250);
  });
}

export function updateOperation(
  id: string,
  patch: Partial<OperationRecord>,
) {
  return updateJournal((journal) => {
    const existing = journal.operations.find((item) => item.id === id);
    if (!existing) return null;
    const next: OperationRecord = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };
    journal.operations = [
      next,
      ...journal.operations.filter((item) => item.id !== id),
    ].slice(0, 250);
    return next;
  });
}

export function findOperationByInvoice(merchantId: string, invoiceId: string) {
  return readJournal().operations.find(
    (operation) =>
      operation.kind === "charge" &&
      operation.merchantId === merchantId &&
      operation.invoiceId === invoiceId,
  );
}

export function findOperationById(id: string) {
  return readJournal().operations.find((operation) => operation.id === id);
}

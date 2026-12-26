import { v } from "convex/values";
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { assertServerSecret } from "./guard";

const SINGLETON = "live";

export const RECORD_COLLECTIONS = [
  "vaultTransactions",
  "agentActivity",
  "pendingApprovals",
  "declinedCharges",
  "operations",
  "webhooks",
] as const;

type RecordCollection = (typeof RECORD_COLLECTIONS)[number];

const RECORD_LIMITS: Record<RecordCollection, number> = {
  vaultTransactions: 250,
  agentActivity: 250,
  pendingApprovals: 250,
  declinedCharges: 250,
  operations: 250,
  webhooks: 50,
};

const WEBHOOK_DELIVERY_LIMIT = 200;

type Entry = Record<string, unknown> & { id: string };

function emptyJournal() {
  return {
    singleton: SINGLETON,
    version: 1,
    txHashes: {} as Record<string, string>,
    vaultTransactions: [] as Entry[],
    agentActivity: [] as Entry[],
    pendingApprovals: [] as Entry[],
    declinedCharges: [] as Entry[],
    operations: [] as Entry[],
    webhooks: [] as Entry[],
    webhookDeliveries: [] as Entry[],
  };
}

function legacyShape(doc: Record<string, unknown>) {
  const { _id, _creationTime, ...journal } = doc;
  void _id;
  void _creationTime;
  return journal;
}

function redactLegacyJournal(journal: Record<string, unknown>) {
  if (!Array.isArray(journal.webhooks)) return journal;
  return {
    ...journal,
    webhooks: journal.webhooks.map((endpoint) => {
      if (!endpoint || typeof endpoint !== "object") return endpoint;
      const { secret: _secret, ...redacted } = endpoint as Record<string, unknown>;
      void _secret;
      return redacted;
    }),
  };
}

async function loadLegacy(ctx: MutationCtx | QueryCtx) {
  return await ctx.db
    .query("journal")
    .withIndex("by_singleton", (q) => q.eq("singleton", SINGLETON))
    .unique();
}

async function deleteLegacy(ctx: MutationCtx) {
  const legacy = await loadLegacy(ctx);
  if (legacy) await ctx.db.delete(legacy._id);
}

async function upsertRecordRow(
  ctx: MutationCtx,
  collection: RecordCollection,
  record: Entry,
  updatedAt: string,
) {
  const merchantId =
    typeof record.merchantId === "string" && record.merchantId
      ? record.merchantId
      : undefined;
  const existing = await ctx.db
    .query("records")
    .withIndex("by_collection_record", (q) =>
      q.eq("collection", collection).eq("recordId", record.id),
    )
    .unique();
  if (existing) {
    await ctx.db.patch(existing._id, {
      document: record,
      merchantId,
      updatedAt,
    });
  } else {
    await ctx.db.insert("records", {
      collection,
      recordId: record.id,
      merchantId,
      document: record,
      updatedAt,
    });
  }
  const rows = await ctx.db
    .query("records")
    .withIndex("by_collection", (q) => q.eq("collection", collection))
    .order("asc")
    .collect();
  const overflow = rows.length - RECORD_LIMITS[collection];
  for (let index = 0; index < overflow; index += 1) {
    await ctx.db.delete(rows[index]._id);
  }
}

function deliveryFromRow(row: Record<string, unknown>) {
  return {
    id: String(row.deliveryId ?? ""),
    endpointId: String(row.endpointId ?? ""),
    merchantId: String(row.merchantId ?? ""),
    event: String(row.event ?? ""),
    eventId: typeof row.eventId === "string" ? row.eventId : undefined,
    url: String(row.url ?? ""),
    status: row.status === "delivered" || row.status === "failed" ? row.status : "pending",
    attempts: Number(row.attempts ?? 0),
    maxAttempts: Number(row.maxAttempts ?? 6),
    nextAttemptAt:
      typeof row.nextAttemptAt === "number" ? row.nextAttemptAt : undefined,
    statusCode: typeof row.statusCode === "number" ? row.statusCode : undefined,
    error: typeof row.error === "string" ? row.error : undefined,
    createdAt: String(row.createdAt ?? ""),
    deliveredAt: typeof row.deliveredAt === "string" ? row.deliveredAt : undefined,
    payload: row.payload ?? null,
    attemptLog: Array.isArray(row.attemptLog) ? row.attemptLog : [],
  };
}

async function writeDelivery(
  ctx: MutationCtx,
  raw: Record<string, unknown>,
) {
  const deliveryId = String(raw.id ?? raw.deliveryId ?? "");
  if (!deliveryId) return;
  const existing = await ctx.db
    .query("webhookDeliveries")
    .withIndex("by_delivery", (q) => q.eq("deliveryId", deliveryId))
    .unique();
  const delivery = deliveryFromRow({ ...raw, deliveryId });
  const row = {
    deliveryId,
    endpointId: delivery.endpointId,
    merchantId: delivery.merchantId,
    event: delivery.event,
    eventId: delivery.eventId ?? "",
    url: delivery.url,
    status: delivery.status as "pending" | "delivered" | "failed",
    attempts: delivery.attempts,
    maxAttempts: delivery.maxAttempts,
    ...(delivery.nextAttemptAt !== undefined
      ? { nextAttemptAt: delivery.nextAttemptAt }
      : {}),
    ...(delivery.statusCode !== undefined
      ? { statusCode: delivery.statusCode }
      : {}),
    ...(delivery.error !== undefined ? { error: delivery.error } : {}),
    ...(delivery.deliveredAt !== undefined
      ? { deliveredAt: delivery.deliveredAt }
      : {}),
    createdAt: delivery.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    payload: delivery.payload,
    ...(typeof raw.dedupeKey === "string" ? { dedupeKey: raw.dedupeKey } : {}),
    attemptLog: delivery.attemptLog,
  };
  if (existing) {
    await ctx.db.patch(existing._id, row);
  } else {
    await ctx.db.insert("webhookDeliveries", row);
  }
}

async function clearNormalized(ctx: MutationCtx) {
  for (const table of ["kv", "records", "webhookDeliveries"] as const) {
    const rows = await ctx.db.query(table).collect();
    for (const row of rows) await ctx.db.delete(row._id);
  }
}

async function writeJournal(ctx: MutationCtx, parsed: Partial<ReturnType<typeof emptyJournal>> & Record<string, unknown>) {
  const now = new Date().toISOString();
  for (const [key, value] of Object.entries(parsed.txHashes ?? {})) {
    if (typeof value !== "string") continue;
    const existing = await ctx.db
      .query("kv")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, { value, updatedAt: now });
    } else {
      await ctx.db.insert("kv", { key, value, updatedAt: now });
    }
  }
  for (const collection of RECORD_COLLECTIONS) {
    const items = Array.isArray(parsed[collection])
      ? (parsed[collection] as Entry[])
      : [];
    for (const item of items.slice(0, RECORD_LIMITS[collection])) {
      if (!item || typeof item !== "object" || typeof item.id !== "string") continue;
      await upsertRecordRow(ctx, collection, item, now);
    }
  }
  const deliveries = Array.isArray(parsed.webhookDeliveries)
    ? (parsed.webhookDeliveries as Record<string, unknown>[])
    : [];
  for (const delivery of deliveries.slice(0, WEBHOOK_DELIVERY_LIMIT)) {
    await writeDelivery(ctx, delivery);
  }
  const apiKeys = Array.isArray(parsed.apiKeys)
    ? (parsed.apiKeys as Record<string, unknown>[])
    : [];
  for (const key of apiKeys) {
    if (typeof key.id !== "string") continue;
    const existing = await ctx.db
      .query("apiKeys")
      .withIndex("by_key", (q) => q.eq("keyId", key.id as string))
      .unique();
    if (existing) continue;
    await ctx.db.insert("apiKeys", {
      keyId: key.id,
      merchantId: String(key.merchantId ?? "reel"),
      label: String(key.label ?? key.merchantId ?? "API key"),
      scopes: Array.isArray(key.scopes) ? key.scopes.map(String) : [],
      secretHash: String(key.secretHash ?? ""),
      keyHint: String(key.keyHint ?? ""),
      active: key.active !== false,
      createdAt: String(key.createdAt ?? now),
      createdBy: String(key.createdBy ?? "migration"),
      ...(typeof key.revokedAt === "string" ? { revokedAt: key.revokedAt } : {}),
    });
  }
  void emptyJournal;
}

async function buildSnapshot(ctx: QueryCtx) {
  const [kvRows, records, deliveryRows] = await Promise.all([
    ctx.db.query("kv").collect(),
    ctx.db.query("records").collect(),
    ctx.db.query("webhookDeliveries").collect(),
  ]);
  if (kvRows.length === 0 && records.length === 0 && deliveryRows.length === 0) {
    const legacy = await loadLegacy(ctx);
    return legacy ? redactLegacyJournal(legacyShape(legacy)) : null;
  }

  const txHashes: Record<string, string> = {};
  for (const row of kvRows) {
    if (typeof row.value === "string") txHashes[row.key] = row.value;
  }
  const collections: Record<RecordCollection, Entry[]> = {
    vaultTransactions: [],
    agentActivity: [],
    pendingApprovals: [],
    declinedCharges: [],
    operations: [],
    webhooks: [],
  };
  const sortedRecords = [...records].sort((left, right) => {
    if (left.updatedAt === right.updatedAt) return right._creationTime - left._creationTime;
    return right.updatedAt.localeCompare(left.updatedAt);
  });
  for (const row of sortedRecords) {
    if (!(RECORD_COLLECTIONS as readonly string[]).includes(row.collection)) continue;
    const collection = row.collection as RecordCollection;
    const document = row.document as Entry;
    if (collection === "webhooks" && document && typeof document === "object") {
      const { secret: _secret, ...redacted } = document;
      void _secret;
      collections[collection].push(redacted as Entry);
    } else {
      collections[collection].push(document);
    }
  }
  const webhookDeliveries = [...deliveryRows]
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .slice(0, WEBHOOK_DELIVERY_LIMIT)
    .map(deliveryFromRow);

  return {
    singleton: SINGLETON,
    version: 1,
    txHashes,
    ...collections,
    webhookDeliveries,
  };
}

export const get = query({
  args: { serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    return await buildSnapshot(ctx);
  },
});

export const snapshot = query({
  args: { serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    return await buildSnapshot(ctx);
  },
});

export const recordTxHash = mutation({
  args: { key: v.string(), hash: v.string(), serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const existing = await ctx.db
      .query("kv")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, {
        value: args.hash,
        updatedAt: new Date().toISOString(),
      });
    } else {
      await ctx.db.insert("kv", {
        key: args.key,
        value: args.hash,
        updatedAt: new Date().toISOString(),
      });
    }
  },
});

export const upsertRecord = mutation({
  args: {
    collection: v.string(),
    record: v.any(),
    serverSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    if (!(RECORD_COLLECTIONS as readonly string[]).includes(args.collection)) {
      throw new Error(`Unsupported journal collection: ${args.collection}`);
    }
    const record = args.record as Entry;
    if (!record || typeof record !== "object" || typeof record.id !== "string") {
      throw new Error("Journal records must include a string id.");
    }
    await upsertRecordRow(
      ctx,
      args.collection as RecordCollection,
      record,
      new Date().toISOString(),
    );
    return record;
  },
});

export const deleteRecord = mutation({
  args: {
    collection: v.string(),
    id: v.string(),
    serverSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    if (!(RECORD_COLLECTIONS as readonly string[]).includes(args.collection)) {
      throw new Error(`Unsupported journal collection: ${args.collection}`);
    }
    const existing = await ctx.db
      .query("records")
      .withIndex("by_collection_record", (q) =>
        q.eq("collection", args.collection).eq("recordId", args.id),
      )
      .unique();
    if (existing) await ctx.db.delete(existing._id);
  },
});

async function upsertLegacyRecord(
  ctx: MutationCtx,
  collection: RecordCollection,
  value: unknown,
) {
  const record = value as Entry;
  if (!record || typeof record !== "object" || typeof record.id !== "string") {
    throw new Error("Journal records must include a string id.");
  }
  await upsertRecordRow(ctx, collection, record, new Date().toISOString());
  return record;
}

async function deleteLegacyRecord(
  ctx: MutationCtx,
  collection: RecordCollection,
  id: string,
) {
  const existing = await ctx.db
    .query("records")
    .withIndex("by_collection_record", (q) =>
      q.eq("collection", collection).eq("recordId", id),
    )
    .unique();
  if (existing) await ctx.db.delete(existing._id);
}

// Backwards-compatible names kept so a Convex-first deploy does not break the
// previously deployed app runtime while the new web build rolls out. They write
// to the normalized tables, so both runtimes see the same state.
export const upsertVaultTransaction = mutation({
  args: { transaction: v.any(), serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    await upsertLegacyRecord(ctx, "vaultTransactions", args.transaction);
  },
});

export const upsertAgentActivity = mutation({
  args: { activity: v.any(), serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    await upsertLegacyRecord(ctx, "agentActivity", args.activity);
  },
});

export const upsertDeclinedCharge = mutation({
  args: { charge: v.any(), serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    await upsertLegacyRecord(ctx, "declinedCharges", args.charge);
  },
});

export const upsertPendingApproval = mutation({
  args: { approval: v.any(), serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    await upsertLegacyRecord(ctx, "pendingApprovals", args.approval);
  },
});

export const removePendingApproval = mutation({
  args: { id: v.string(), serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    await deleteLegacyRecord(ctx, "pendingApprovals", args.id);
  },
});

export const upsertOperation = mutation({
  args: { operation: v.any(), serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    await upsertLegacyRecord(ctx, "operations", args.operation);
  },
});

export const upsertWebhook = mutation({
  args: { endpoint: v.any(), serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    await upsertLegacyRecord(ctx, "webhooks", args.endpoint);
  },
});

export const removeWebhook = mutation({
  args: { id: v.string(), serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    await deleteLegacyRecord(ctx, "webhooks", args.id);
  },
});

export const updateOperation = mutation({
  args: {
    id: v.string(),
    patch: v.any(),
    serverSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const row = await ctx.db
      .query("records")
      .withIndex("by_collection_record", (q) =>
        q.eq("collection", "operations").eq("recordId", args.id),
      )
      .unique();
    if (!row) return null;
    const existing = row.document as Entry;
    const next = {
      ...existing,
      ...(args.patch as Record<string, unknown>),
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };
    await ctx.db.patch(row._id, {
      document: next,
      updatedAt: next.updatedAt as string,
    });
    return next;
  },
});

export const upsertWebhookDelivery = mutation({
  args: { delivery: v.any(), serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    await writeDelivery(ctx, args.delivery as Record<string, unknown>);
  },
});

export const replace = mutation({
  args: { journal: v.any(), serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const incoming = (args.journal ?? {}) as Partial<ReturnType<typeof emptyJournal>> &
      Record<string, unknown>;
    await clearNormalized(ctx);
    await writeJournal(ctx, incoming);
    // The normalized tables are now authoritative. Removing the legacy
    // singleton stops snapshot() from resurrecting old state when the
    // normalized tables are empty (for example after a reset).
    await deleteLegacy(ctx);
  },
});

export const migrateLegacy = mutation({
  args: { serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const legacy = await loadLegacy(ctx);
    if (!legacy) {
      return { migrated: false, reason: "no_legacy_journal" as const };
    }
    await clearNormalized(ctx);
    await writeJournal(ctx, legacyShape(legacy) as Record<string, unknown>);
    const counts = await Promise.all([
      ctx.db.query("kv").collect(),
      ctx.db.query("records").collect(),
      ctx.db.query("webhookDeliveries").collect(),
    ]);
    return {
      migrated: true,
      txHashes: counts[0].length,
      records: counts[1].length,
      webhookDeliveries: counts[2].length,
    };
  },
});

export const resetDemo = mutation({
  args: {
    serverSecret: v.optional(v.string()),
    includeApiKeys: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    await clearNormalized(ctx);
    await deleteLegacy(ctx);
    const runs = await ctx.db.query("automationRuns").collect();
    for (const row of runs) await ctx.db.delete(row._id);
    let apiKeysDeleted = 0;
    if (args.includeApiKeys) {
      const keys = await ctx.db.query("apiKeys").collect();
      for (const row of keys) {
        await ctx.db.delete(row._id);
        apiKeysDeleted += 1;
      }
    }
    return { ok: true as const, apiKeysDeleted };
  },
});

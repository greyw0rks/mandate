import { v } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";

const SINGLETON = "live";
const ACTIVITY_LIMIT = 250;
const WEBHOOK_LIMIT = 50;
const DELIVERY_LIMIT = 200;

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

async function load(ctx: MutationCtx) {
  return await ctx.db
    .query("journal")
    .withIndex("by_singleton", (q) => q.eq("singleton", SINGLETON))
    .unique();
}

async function ensure(ctx: MutationCtx) {
  const existing = await load(ctx);
  if (existing) return existing;
  const id = await ctx.db.insert("journal", emptyJournal());
  const created = await ctx.db.get(id);
  if (!created) throw new Error("Unable to initialize the MANDATE journal.");
  return created;
}

function upsertFront(items: Entry[], item: Entry, limit: number): Entry[] {
  return [item, ...items.filter((existing) => existing.id !== item.id)].slice(0, limit);
}

export const get = query({
  args: {},
  handler: async (ctx) => {
    const doc = await ctx.db
      .query("journal")
      .withIndex("by_singleton", (q) => q.eq("singleton", SINGLETON))
      .unique();
    if (!doc) return null;
    const { _id, _creationTime, ...journal } = doc;
    return journal;
  },
});

export const recordTxHash = mutation({
  args: { key: v.string(), hash: v.string() },
  handler: async (ctx, args) => {
    const doc = await ensure(ctx);
    await ctx.db.patch(doc._id, {
      txHashes: { ...doc.txHashes, [args.key]: args.hash },
    });
  },
});

export const upsertVaultTransaction = mutation({
  args: { transaction: v.any() },
  handler: async (ctx, args) => {
    const doc = await ensure(ctx);
    await ctx.db.patch(doc._id, {
      vaultTransactions: upsertFront(
        doc.vaultTransactions as Entry[],
        args.transaction as Entry,
        ACTIVITY_LIMIT,
      ),
    });
  },
});

export const upsertAgentActivity = mutation({
  args: { activity: v.any() },
  handler: async (ctx, args) => {
    const doc = await ensure(ctx);
    await ctx.db.patch(doc._id, {
      agentActivity: upsertFront(
        doc.agentActivity as Entry[],
        args.activity as Entry,
        ACTIVITY_LIMIT,
      ),
    });
  },
});

export const upsertDeclinedCharge = mutation({
  args: { charge: v.any() },
  handler: async (ctx, args) => {
    const doc = await ensure(ctx);
    await ctx.db.patch(doc._id, {
      declinedCharges: upsertFront(
        doc.declinedCharges as Entry[],
        args.charge as Entry,
        ACTIVITY_LIMIT,
      ),
    });
  },
});

export const upsertPendingApproval = mutation({
  args: { approval: v.any() },
  handler: async (ctx, args) => {
    const doc = await ensure(ctx);
    await ctx.db.patch(doc._id, {
      pendingApprovals: upsertFront(
        doc.pendingApprovals as Entry[],
        args.approval as Entry,
        ACTIVITY_LIMIT,
      ),
    });
  },
});

export const removePendingApproval = mutation({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const doc = await ensure(ctx);
    await ctx.db.patch(doc._id, {
      pendingApprovals: (doc.pendingApprovals as Entry[]).filter(
        (item) => item.id !== args.id,
      ),
    });
  },
});

export const upsertOperation = mutation({
  args: { operation: v.any() },
  handler: async (ctx, args) => {
    const doc = await ensure(ctx);
    await ctx.db.patch(doc._id, {
      operations: upsertFront(
        doc.operations as Entry[],
        args.operation as Entry,
        ACTIVITY_LIMIT,
      ),
    });
  },
});

export const updateOperation = mutation({
  args: { id: v.string(), patch: v.any() },
  handler: async (ctx, args) => {
    const doc = await ensure(ctx);
    const operations = doc.operations as Entry[];
    const existing = operations.find((item) => item.id === args.id);
    if (!existing) return null;
    const next = {
      ...existing,
      ...(args.patch as Record<string, unknown>),
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };
    await ctx.db.patch(doc._id, {
      operations: [
        next,
        ...operations.filter((item) => item.id !== args.id),
      ].slice(0, ACTIVITY_LIMIT),
    });
    return next;
  },
});

export const upsertWebhook = mutation({
  args: { endpoint: v.any() },
  handler: async (ctx, args) => {
    const doc = await ensure(ctx);
    await ctx.db.patch(doc._id, {
      webhooks: upsertFront(
        doc.webhooks as Entry[],
        args.endpoint as Entry,
        WEBHOOK_LIMIT,
      ),
    });
  },
});

export const removeWebhook = mutation({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const doc = await ensure(ctx);
    await ctx.db.patch(doc._id, {
      webhooks: (doc.webhooks as Entry[]).filter((item) => item.id !== args.id),
    });
  },
});

export const upsertWebhookDelivery = mutation({
  args: { delivery: v.any() },
  handler: async (ctx, args) => {
    const doc = await ensure(ctx);
    await ctx.db.patch(doc._id, {
      webhookDeliveries: upsertFront(
        doc.webhookDeliveries as Entry[],
        args.delivery as Entry,
        DELIVERY_LIMIT,
      ),
    });
  },
});

export const replace = mutation({
  args: { journal: v.any() },
  handler: async (ctx, args) => {
    const incoming = (args.journal ?? {}) as Partial<ReturnType<typeof emptyJournal>>;
    const next = {
      ...emptyJournal(),
      ...incoming,
      singleton: SINGLETON,
      version: 1,
    };
    const doc = await load(ctx);
    if (doc) {
      await ctx.db.replace(doc._id, next);
    } else {
      await ctx.db.insert("journal", next);
    }
  },
});

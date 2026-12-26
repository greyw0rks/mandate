import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Legacy singleton kept for migration compatibility. Runtime reads/writes use
  // the normalized tables below.
  journal: defineTable({
    singleton: v.string(),
    version: v.number(),
    txHashes: v.record(v.string(), v.string()),
    vaultTransactions: v.array(v.any()),
    agentActivity: v.array(v.any()),
    pendingApprovals: v.array(v.any()),
    declinedCharges: v.array(v.any()),
    operations: v.array(v.any()),
    webhooks: v.array(v.any()),
    webhookDeliveries: v.array(v.any()),
  }).index("by_singleton", ["singleton"]),

  kv: defineTable({
    key: v.string(),
    value: v.any(),
    updatedAt: v.string(),
  }).index("by_key", ["key"]),

  records: defineTable({
    collection: v.string(),
    recordId: v.string(),
    merchantId: v.optional(v.string()),
    document: v.any(),
    updatedAt: v.string(),
  })
    .index("by_collection_record", ["collection", "recordId"])
    .index("by_collection", ["collection", "updatedAt"])
    .index("by_collection_merchant", ["collection", "merchantId"]),

  webhookDeliveries: defineTable({
    deliveryId: v.string(),
    endpointId: v.string(),
    merchantId: v.string(),
    event: v.string(),
    eventId: v.string(),
    url: v.string(),
    status: v.union(v.literal("pending"), v.literal("delivered"), v.literal("failed")),
    attempts: v.number(),
    maxAttempts: v.number(),
    nextAttemptAt: v.optional(v.number()),
    statusCode: v.optional(v.number()),
    error: v.optional(v.string()),
    deliveredAt: v.optional(v.string()),
    createdAt: v.string(),
    updatedAt: v.string(),
    payload: v.any(),
    dedupeKey: v.optional(v.string()),
    attemptLog: v.array(v.any()),
  })
    .index("by_delivery", ["deliveryId"])
    .index("by_event_dedupe", ["event", "dedupeKey"])
    .index("by_endpoint", ["endpointId"]),

  apiKeys: defineTable({
    keyId: v.string(),
    merchantId: v.string(),
    label: v.string(),
    scopes: v.array(v.string()),
    secretHash: v.string(),
    keyHint: v.string(),
    active: v.boolean(),
    createdAt: v.string(),
    createdBy: v.string(),
    revokedAt: v.optional(v.string()),
  })
    .index("by_key", ["keyId"])
    .index("by_hash", ["secretHash"])
    .index("by_merchant", ["merchantId"]),

  automationRuns: defineTable({
    kind: v.string(),
    status: v.string(),
    detail: v.string(),
    txHash: v.optional(v.string()),
    batchNo: v.optional(v.string()),
    startedAt: v.string(),
    finishedAt: v.string(),
  }).index("by_kind_time", ["kind", "startedAt"]),
});

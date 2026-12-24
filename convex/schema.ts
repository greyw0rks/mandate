import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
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
});

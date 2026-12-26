import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import { assertServerSecret } from "./guard";

export const record = internalMutation({
  args: {
    kind: v.string(),
    status: v.string(),
    detail: v.string(),
    txHash: v.optional(v.string()),
    batchNo: v.optional(v.string()),
    startedAt: v.string(),
    finishedAt: v.string(),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("automationRuns", args);
    return await ctx.db.get(id);
  },
});

export const latest = query({
  args: {
    kind: v.optional(v.string()),
    serverSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const kind = args.kind ?? "settlement";
    const rows = await ctx.db
      .query("automationRuns")
      .withIndex("by_kind_time", (q) => q.eq("kind", kind))
      .order("desc")
      .take(1);
    const row = rows[0];
    if (!row) return null;
    return {
      id: row._id,
      kind: row.kind,
      status: row.status,
      detail: row.detail,
      txHash: row.txHash,
      batchNo: row.batchNo,
      startedAt: row.startedAt,
      finishedAt: row.finishedAt,
    };
  },
});

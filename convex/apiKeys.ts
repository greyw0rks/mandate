import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { assertServerSecret } from "./guard";

function publicKey(row: {
  keyId: string;
  merchantId: string;
  label: string;
  scopes: string[];
  keyHint: string;
  active: boolean;
  createdAt: string;
  createdBy: string;
  revokedAt?: string;
}) {
  return {
    id: row.keyId,
    merchantId: row.merchantId,
    label: row.label,
    scopes: row.scopes,
    keyHint: row.keyHint,
    active: row.active,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    revokedAt: row.revokedAt,
  };
}

export const list = query({
  args: { serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const rows = await ctx.db.query("apiKeys").collect();
    return rows
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map(publicKey);
  },
});

export const findByHash = query({
  args: { secretHash: v.string(), serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const row = await ctx.db
      .query("apiKeys")
      .withIndex("by_hash", (q) => q.eq("secretHash", args.secretHash))
      .unique();
    if (!row) return null;
    return publicKey(row);
  },
});

export const create = mutation({
  args: {
    keyId: v.string(),
    merchantId: v.string(),
    label: v.string(),
    scopes: v.array(v.string()),
    secretHash: v.string(),
    keyHint: v.string(),
    createdBy: v.string(),
    createdAt: v.string(),
    serverSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const existing = await ctx.db
      .query("apiKeys")
      .withIndex("by_key", (q) => q.eq("keyId", args.keyId))
      .unique();
    if (existing) throw new Error("An API key with this ID already exists.");
    const row = {
      keyId: args.keyId,
      merchantId: args.merchantId,
      label: args.label,
      scopes: args.scopes,
      secretHash: args.secretHash,
      keyHint: args.keyHint,
      active: true,
      createdAt: args.createdAt,
      createdBy: args.createdBy,
    };
    await ctx.db.insert("apiKeys", row);
    return publicKey(row);
  },
});

export const revoke = mutation({
  args: { keyId: v.string(), serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const row = await ctx.db
      .query("apiKeys")
      .withIndex("by_key", (q) => q.eq("keyId", args.keyId))
      .unique();
    if (!row) return null;
    const revokedAt = row.revokedAt ?? new Date().toISOString();
    await ctx.db.patch(row._id, { active: false, revokedAt });
    return publicKey({ ...row, active: false, revokedAt });
  },
});

import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  internalMutation,
  internalQuery,
  mutation,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { assertServerSecret } from "./guard";
import { MAX_WEBHOOK_ATTEMPTS } from "./retry";

type DeliveryRow = {
  deliveryId: string;
  endpointId: string;
  merchantId: string;
  event: string;
  eventId: string;
  url: string;
  status: "pending" | "delivered" | "failed";
  attempts: number;
  maxAttempts: number;
  nextAttemptAt?: number;
  statusCode?: number;
  error?: string;
  deliveredAt?: string;
  createdAt: string;
  updatedAt: string;
  payload: unknown;
  dedupeKey?: string;
  attemptLog: unknown[];
};

function publicDelivery(row: DeliveryRow) {
  return {
    id: row.deliveryId,
    endpointId: row.endpointId,
    merchantId: row.merchantId,
    event: row.event,
    eventId: row.eventId,
    url: row.url,
    status: row.status,
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
    nextAttemptAt: row.nextAttemptAt,
    statusCode: row.statusCode,
    error: row.error,
    createdAt: row.createdAt,
    deliveredAt: row.deliveredAt,
    payload: row.payload,
    attemptLog: row.attemptLog,
  };
}

async function endpointRow(ctx: MutationCtx | QueryCtx, endpointId: string) {
  return await ctx.db
    .query("records")
    .withIndex("by_collection_record", (q) =>
      q.eq("collection", "webhooks").eq("recordId", endpointId),
    )
    .unique();
}

export const enqueue = mutation({
  args: {
    event: v.string(),
    eventId: v.string(),
    payload: v.any(),
    dedupeKey: v.optional(v.string()),
    deliveries: v.array(
      v.object({ deliveryId: v.string(), endpointId: v.string() }),
    ),
    serverSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    if (args.dedupeKey) {
      const existing = await ctx.db
        .query("webhookDeliveries")
        .withIndex("by_event_dedupe", (q) =>
          q.eq("event", args.event).eq("dedupeKey", args.dedupeKey),
        )
        .collect();
      if (
        existing.some(
          (row) => row.status === "delivered" || row.status === "pending",
        )
      ) {
        return [];
      }
    }

    const now = new Date().toISOString();
    const created: DeliveryRow[] = [];
    for (const request of args.deliveries) {
      const endpoint = await endpointRow(ctx, request.endpointId);
      if (!endpoint) continue;
      const document = endpoint.document as {
        url?: string;
        merchantId?: string;
        active?: boolean;
        events?: string[];
      };
      if (document.active === false) continue;
      if (
        args.event !== "webhook.test" &&
        Array.isArray(document.events) &&
        !document.events.includes(args.event)
      ) {
        continue;
      }
      const row = {
        deliveryId: request.deliveryId,
        endpointId: request.endpointId,
        merchantId: document.merchantId ?? "reel",
        event: args.event,
        eventId: args.eventId,
        url: document.url ?? "",
        status: "pending" as const,
        attempts: 0,
        maxAttempts: MAX_WEBHOOK_ATTEMPTS,
        createdAt: now,
        updatedAt: now,
        payload: args.payload,
        ...(args.dedupeKey ? { dedupeKey: args.dedupeKey } : {}),
        attemptLog: [],
      };
      await ctx.db.insert("webhookDeliveries", row);
      await ctx.scheduler.runAfter(0, internal.webhookActions.processDelivery, {
        deliveryId: request.deliveryId,
      });
      created.push(row);
    }
    return created.map(publicDelivery);
  },
});

export const getForAttempt = internalQuery({
  args: { deliveryId: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("webhookDeliveries")
      .withIndex("by_delivery", (q) => q.eq("deliveryId", args.deliveryId))
      .unique();
    if (!row) return null;
    const endpoint = await endpointRow(ctx, row.endpointId);
    const document = endpoint?.document as
      | { url?: string; secret?: string }
      | undefined;
    return {
      delivery: publicDelivery(row),
      endpoint:
        document?.url && document.secret
          ? { url: document.url, secret: document.secret }
          : null,
    };
  },
});

export const recordAttempt = internalMutation({
  args: {
    deliveryId: v.string(),
    delivered: v.boolean(),
    statusCode: v.optional(v.number()),
    error: v.optional(v.string()),
    retryDelayMs: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("webhookDeliveries")
      .withIndex("by_delivery", (q) => q.eq("deliveryId", args.deliveryId))
      .unique();
    if (!row) return null;
    const attempts = row.attempts + 1;
    const now = new Date();
    const attempt = {
      attempt: attempts,
      at: now.toISOString(),
      delivered: args.delivered,
      statusCode: args.statusCode,
      error: args.error,
    };
    const attemptLog = [...row.attemptLog, attempt];

    if (args.delivered) {
      await ctx.db.patch(row._id, {
        status: "delivered",
        attempts,
        statusCode: args.statusCode,
        error: undefined,
        deliveredAt: now.toISOString(),
        nextAttemptAt: undefined,
        updatedAt: now.toISOString(),
        attemptLog,
      });
    } else if (args.retryDelayMs !== undefined && attempts < row.maxAttempts) {
      const delay = Math.max(0, args.retryDelayMs);
      await ctx.db.patch(row._id, {
        status: "pending",
        attempts,
        statusCode: args.statusCode,
        error: args.error ?? "Delivery failed.",
        nextAttemptAt: now.getTime() + delay,
        updatedAt: now.toISOString(),
        attemptLog,
      });
      await ctx.scheduler.runAfter(delay, internal.webhookActions.processDelivery, {
        deliveryId: args.deliveryId,
      });
    } else {
      await ctx.db.patch(row._id, {
        status: "failed",
        attempts,
        statusCode: args.statusCode,
        error: args.error ?? "Delivery failed.",
        nextAttemptAt: undefined,
        updatedAt: now.toISOString(),
        attemptLog,
      });
    }
    const updated = await ctx.db.get(row._id);
    return updated ? publicDelivery(updated) : null;
  },
});

export const retry = mutation({
  args: { deliveryId: v.string(), serverSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertServerSecret(args.serverSecret);
    const row = await ctx.db
      .query("webhookDeliveries")
      .withIndex("by_delivery", (q) => q.eq("deliveryId", args.deliveryId))
      .unique();
    if (!row) return null;
    if (row.status === "delivered") return publicDelivery(row);
    await ctx.db.patch(row._id, {
      status: "pending",
      maxAttempts: row.attempts + MAX_WEBHOOK_ATTEMPTS,
      nextAttemptAt: Date.now(),
      updatedAt: new Date().toISOString(),
    });
    await ctx.scheduler.runAfter(0, internal.webhookActions.processDelivery, {
      deliveryId: args.deliveryId,
    });
    const updated = await ctx.db.get(row._id);
    return updated ? publicDelivery(updated) : null;
  },
});

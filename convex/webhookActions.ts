"use node";

import { createHmac } from "node:crypto";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { isRetryableWebhookStatus, webhookRetryDelayMs } from "./retry";

export const processDelivery = internalAction({
  args: { deliveryId: v.string() },
  handler: async (ctx, args) => {
    const job = await ctx.runQuery(internal.webhooks.getForAttempt, {
      deliveryId: args.deliveryId,
    });
    if (!job || job.delivery.status !== "pending") return null;
    const delivery = job.delivery;
    if (!job.endpoint) {
      await ctx.runMutation(internal.webhooks.recordAttempt, {
        deliveryId: args.deliveryId,
        delivered: false,
        error: "The webhook endpoint was removed before delivery.",
      });
      return null;
    }

    const body = JSON.stringify(delivery.payload);
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", job.endpoint.secret)
      .update(`${timestamp}.${body}`)
      .digest("hex");

    let statusCode: number | undefined;
    let error: string | undefined;
    let delivered = false;
    let retryDelayMs: number | undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(job.endpoint.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "user-agent": "MANDATE-Webhooks/1.0",
          "x-mandate-event": delivery.event,
          "x-mandate-event-id": delivery.eventId,
          "x-mandate-timestamp": String(timestamp),
          "x-mandate-signature": `t=${timestamp},v1=${signature}`,
        },
        body,
        signal: controller.signal,
      });
      statusCode = response.status;
      if (response.ok) {
        delivered = true;
      } else {
        error = `Endpoint responded with HTTP ${response.status}.`;
        if (isRetryableWebhookStatus(response.status)) {
          retryDelayMs = webhookRetryDelayMs(delivery.attempts + 1);
        }
      }
    } catch (cause) {
      error =
        cause instanceof Error ? cause.message : "Webhook delivery failed.";
      retryDelayMs = webhookRetryDelayMs(delivery.attempts + 1);
    } finally {
      clearTimeout(timer);
    }

    await ctx.runMutation(internal.webhooks.recordAttempt, {
      deliveryId: args.deliveryId,
      delivered,
      statusCode,
      error,
      retryDelayMs,
    });
    return null;
  },
});

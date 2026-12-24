import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { after } from "next/server";
import { ApiError } from "./api-error";
import { readJournal, updateJournal } from "./journal";
import type { WebhookDelivery, WebhookEndpoint } from "@/lib/types";

export const WEBHOOK_EVENTS = [
  "mandate.created",
  "mandate.activation_requested",
  "mandate.activated",
  "mandate.updated",
  "mandate.paused",
  "mandate.resumed",
  "mandate.revoked",
  "charge.confirmed",
  "charge.declined",
  "settlement.completed",
  "agent.budget_exceeded",
] as const;

const MAX_DELIVERIES = 200;

function newId(prefix: string) {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
}

function validateEndpointUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ApiError(400, "invalid_url", "Webhook URL must be a valid absolute URL.");
  }
  const host = url.hostname.toLowerCase();
  const local = host === "localhost" || host === "127.0.0.1" || host === "::1";
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
    throw new ApiError(
      400,
      "invalid_url",
      "Webhook URL must use https:// (http:// is allowed only for localhost).",
    );
  }
  return url.toString();
}

function normaliseEvents(events: unknown): string[] {
  if (!Array.isArray(events) || events.length === 0) return [...WEBHOOK_EVENTS];
  const allowed = new Set<string>(WEBHOOK_EVENTS);
  const selected = events
    .filter((event): event is string => typeof event === "string")
    .map((event) => event.trim())
    .filter((event) => allowed.has(event));
  if (selected.length === 0) {
    throw new ApiError(
      400,
      "invalid_events",
      `events must contain at least one of: ${WEBHOOK_EVENTS.join(", ")}.`,
    );
  }
  return [...new Set(selected)];
}

export function listWebhookEndpoints(merchantId?: string | null): WebhookEndpoint[] {
  const endpoints = readJournal().webhooks;
  if (!merchantId) return endpoints;
  return endpoints.filter(
    (endpoint) => endpoint.merchantId === merchantId || endpoint.merchantId === "*",
  );
}

export function createWebhookEndpoint(input: {
  merchantId: string;
  url: string;
  events?: unknown;
  description?: string;
}): WebhookEndpoint {
  const url = validateEndpointUrl(input.url ?? "");
  const events = normaliseEvents(input.events);
  const endpoint: WebhookEndpoint = {
    id: newId("whk"),
    merchantId: input.merchantId || "reel",
    url,
    secret: `whsec_${randomBytes(24).toString("hex")}`,
    events,
    active: true,
    createdAt: new Date().toISOString(),
  };
  updateJournal((journal) => {
    journal.webhooks = [endpoint, ...journal.webhooks].slice(0, 50);
  });
  return endpoint;
}

export function deleteWebhookEndpoint(id: string, merchantId?: string | null): void {
  const existing = readJournal().webhooks.find((endpoint) => endpoint.id === id);
  if (!existing) throw new ApiError(404, "not_found", "No webhook endpoint matches this identifier.");
  if (merchantId && existing.merchantId !== merchantId) {
    throw new ApiError(403, "merchant_mismatch", "This webhook endpoint belongs to another merchant.");
  }
  updateJournal((journal) => {
    journal.webhooks = journal.webhooks.filter((endpoint) => endpoint.id !== id);
  });
}

export function listWebhookDeliveries(
  merchantId?: string | null,
  limit = 50,
): WebhookDelivery[] {
  const deliveries = readJournal().webhookDeliveries;
  const scoped = merchantId
    ? deliveries.filter(
        (delivery) => delivery.merchantId === merchantId || delivery.merchantId === "*",
      )
    : deliveries;
  return scoped.slice(0, Math.max(1, Math.min(limit, MAX_DELIVERIES)));
}

export function signWebhookPayload(secret: string, timestamp: number, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

function recordDelivery(delivery: WebhookDelivery) {
  updateJournal((journal) => {
    journal.webhookDeliveries = [
      delivery,
      ...journal.webhookDeliveries.filter((item) => item.id !== delivery.id),
    ].slice(0, MAX_DELIVERIES);
  });
}

async function postDelivery(
  endpoint: WebhookEndpoint,
  event: string,
  eventId: string,
  payload: unknown,
): Promise<WebhookDelivery> {
  const body = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signWebhookPayload(endpoint.secret, timestamp, body);
  const delivery: WebhookDelivery = {
    id: newId("whd"),
    endpointId: endpoint.id,
    merchantId: endpoint.merchantId,
    event,
    url: endpoint.url,
    status: "pending",
    attempts: 0,
    createdAt: new Date().toISOString(),
    payload,
  };

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    delivery.attempts = attempt;
    try {
      const response = await fetch(endpoint.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "user-agent": "MANDATE-Webhooks/1.0",
          "x-mandate-event": event,
          "x-mandate-event-id": eventId,
          "x-mandate-timestamp": String(timestamp),
          "x-mandate-signature": `t=${timestamp},v1=${signature}`,
        },
        body,
        signal: AbortSignal.timeout(4000),
      });
      if (response.ok) {
        delivery.status = "delivered";
        delivery.statusCode = response.status;
        delivery.deliveredAt = new Date().toISOString();
        break;
      }
      delivery.statusCode = response.status;
      delivery.status = "failed";
      delivery.error = `Endpoint responded with HTTP ${response.status}.`;
      if (response.status < 500) break;
    } catch (error) {
      delivery.status = "failed";
      delivery.error = error instanceof Error ? error.message : "Delivery failed.";
    }
    if (attempt === 1) {
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }

  recordDelivery(delivery);
  return delivery;
}

export interface WebhookEventData {
  merchantId?: string | null;
  [key: string]: unknown;
}

export async function dispatchWebhookEvent(
  event: string,
  data: WebhookEventData,
): Promise<WebhookDelivery[]> {
  if (typeof data.dedupeKey === "string" && data.dedupeKey) {
    const alreadyDelivered = readJournal().webhookDeliveries.some((delivery) => {
      const payload = delivery.payload as { data?: { dedupeKey?: string } } | null;
      return (
        delivery.event === event &&
        delivery.status === "delivered" &&
        payload?.data?.dedupeKey === data.dedupeKey
      );
    });
    if (alreadyDelivered) return [];
  }
  const endpoints = readJournal().webhooks.filter((endpoint) => {
    if (!endpoint.active) return false;
    if (!endpoint.events.includes(event)) return false;
    if (!data.merchantId) return true;
    if (endpoint.merchantId === "*") return true;
    return endpoint.merchantId === data.merchantId;
  });
  if (endpoints.length === 0) return [];

  const eventId = newId("evt");
  const payload = {
    id: eventId,
    type: event,
    createdAt: new Date().toISOString(),
    livemode: process.env.MANDATE_CHAIN_MODE === "live",
    data,
  };
  return Promise.all(
    endpoints.map((endpoint) => postDelivery(endpoint, event, eventId, payload)),
  );
}

/**
 * Queue webhook delivery so it runs after the HTTP response (Next `after`).
 * Delivery failures are swallowed: a webhook must never break a payment.
 */
export function emitWebhookEvent(event: string, data: WebhookEventData): void {
  const run = () => {
    dispatchWebhookEvent(event, data).catch((error) => {
      console.error("[mandate-webhook]", event, error);
    });
  };
  try {
    after(run);
  } catch {
    run();
  }
}

export async function sendTestWebhook(
  endpointId: string,
  merchantId?: string | null,
): Promise<WebhookDelivery> {
  const endpoint = readJournal().webhooks.find((item) => item.id === endpointId);
  if (!endpoint) throw new ApiError(404, "not_found", "No webhook endpoint matches this identifier.");
  if (merchantId && endpoint.merchantId !== merchantId) {
    throw new ApiError(403, "merchant_mismatch", "This webhook endpoint belongs to another merchant.");
  }
  const eventId = newId("evt");
  const payload = {
    id: eventId,
    type: "webhook.test",
    createdAt: new Date().toISOString(),
    livemode: process.env.MANDATE_CHAIN_MODE === "live",
    data: {
      merchantId: endpoint.merchantId,
      message: "This is a MANDATE test event. Your signing secret and endpoint are working.",
    },
  };
  return postDelivery(endpoint, "webhook.test", eventId, payload);
}

import { apiHandler, parseJson } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import {
  createWebhookEndpoint,
  listWebhookEndpoints,
} from "@/lib/stellar/webhooks";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "webhooks:read");
    return {
      ok: true as const,
      endpoints: (await listWebhookEndpoints(identity.merchantId)).map(
        ({ secret: _secret, ...endpoint }) => endpoint,
      ),
    };
  });
}

export async function POST(request: Request) {
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "webhooks:write");
    const input = await parseJson<{
      url?: string;
      events?: unknown;
      merchantId?: string;
    }>(request);
    const merchantId =
      identity.merchantId ?? (typeof input.merchantId === "string" && input.merchantId
        ? input.merchantId
        : "reel");
    const endpoint = await createWebhookEndpoint({
      merchantId,
      url: input.url ?? "",
      events: input.events,
    });
    const { secret, ...summary } = endpoint;
    return { ok: true as const, endpoint: summary, secret };
  });
}

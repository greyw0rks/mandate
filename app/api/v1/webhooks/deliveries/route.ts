import { apiHandler } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { listWebhookDeliveries } from "@/lib/stellar/webhooks";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "webhooks:read");
    const url = new URL(request.url);
    const limit = Number(url.searchParams.get("limit") ?? 50);
    return {
      ok: true as const,
      deliveries: await listWebhookDeliveries(
        identity.merchantId,
        Number.isFinite(limit) ? limit : 50,
      ),
    };
  });
}

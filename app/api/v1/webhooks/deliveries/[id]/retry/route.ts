import { apiHandler } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { ApiError } from "@/lib/stellar/api-error";
import { retryQueuedWebhookDelivery } from "@/lib/stellar/journal";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "webhooks:write");
    const updated = await retryQueuedWebhookDelivery(id);
    if (!updated) {
      throw new ApiError(
        404,
        "not_found",
        "No queued webhook delivery matches this identifier.",
      );
    }
    if (identity.merchantId && updated.merchantId !== identity.merchantId) {
      throw new ApiError(403, "merchant_mismatch", "This delivery belongs to another merchant.");
    }
    return { ok: true as const, delivery: updated };
  });
}

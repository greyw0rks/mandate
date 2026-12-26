import { apiHandler, parseJson } from "@/lib/api-response";
import { assertMerchantAccess, authorizeMerchant } from "@/lib/api-auth";
import { ApiError } from "@/lib/stellar/api-error";
import { getMandateById, updateMandate } from "@/lib/stellar/service";
import { emitWebhookEvent } from "@/lib/stellar/webhooks";

export const dynamic = "force-dynamic";

interface MandatePatch {
  maxAmount?: number;
  exactAmount?: number | null;
  expiresAt?: string;
  autoRenew?: boolean;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "mandates:read");
    const result = await getMandateById(id);
    if (identity.merchantId && result.mandate.merchantId !== identity.merchantId) {
      throw new ApiError(403, "merchant_mismatch", "This mandate belongs to another merchant.");
    }
    return result;
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "mandates:write");
    const current = await getMandateById(id);
    assertMerchantAccess(identity, current.mandate.merchantId);
    const patch = await parseJson<MandatePatch>(request);
    const result = await updateMandate(id, patch);
    emitWebhookEvent("mandate.updated", {
      merchantId: result.mandate.merchantId,
      mandate: result.mandate,
    });
    return result;
  });
}

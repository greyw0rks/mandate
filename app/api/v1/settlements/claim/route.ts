import { apiHandler, parseJson } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { ApiError } from "@/lib/stellar/api-error";
import { claimMerchant } from "@/lib/stellar/service";
import { emitWebhookEvent } from "@/lib/stellar/webhooks";

export async function POST(request: Request) {
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "settlements:write");
    const input = await parseJson<{ merchantId?: string }>(request);
    let merchantId = typeof input.merchantId === "string" ? input.merchantId : "";
    if (identity.merchantId) {
      if (merchantId && merchantId !== identity.merchantId) {
        throw new ApiError(
          403,
          "merchant_mismatch",
          `This API key belongs to ${identity.merchantId}, not ${merchantId}.`,
        );
      }
      merchantId = identity.merchantId;
    }
    const result = await claimMerchant(merchantId);
    emitWebhookEvent("settlement.completed", {
      merchantId,
      settlement: result.settlement,
      txHash: result.txHash,
    });
    return result;
  });
}

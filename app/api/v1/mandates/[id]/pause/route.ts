import { apiHandler } from "@/lib/api-response";
import { assertMerchantAccess, authorizeMerchant } from "@/lib/api-auth";
import { getMandateById, pauseMandate } from "@/lib/stellar/service";
import { emitWebhookEvent } from "@/lib/stellar/webhooks";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "mandates:write");
    const current = await getMandateById(id);
    assertMerchantAccess(identity, current.mandate.merchantId);
    const result = await pauseMandate(id);
    emitWebhookEvent("mandate.paused", {
      merchantId: result.mandate.merchantId,
      mandate: result.mandate,
      txHash: result.txHash,
    });
    return result;
  });
}

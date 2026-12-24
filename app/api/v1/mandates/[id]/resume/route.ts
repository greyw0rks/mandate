import { apiHandler } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { resumeMandate } from "@/lib/stellar/service";
import { emitWebhookEvent } from "@/lib/stellar/webhooks";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return apiHandler(async () => {
    authorizeMerchant(request, "mandates:write");
    const result = await resumeMandate(id);
    emitWebhookEvent("mandate.resumed", {
      merchantId: result.mandate.merchantId,
      mandate: result.mandate,
      txHash: result.txHash,
    });
    return result;
  });
}

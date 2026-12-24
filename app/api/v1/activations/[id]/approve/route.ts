import { apiHandler, parseJson } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { approveActivation } from "@/lib/stellar/service";
import { emitWebhookEvent } from "@/lib/stellar/webhooks";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return apiHandler(async () => {
    authorizeMerchant(request, "mandates:write");
    const input = await parseJson<{ merchantId?: string; accountRef?: string }>(request);
    const result = await approveActivation(id, input);
    emitWebhookEvent("mandate.activated", {
      merchantId: result.mandate.merchantId,
      dedupeKey: `mandate.activated:${result.mandate.id}`,
      mandate: result.mandate,
      txHash: result.txHash,
    });
    return result;
  });
}

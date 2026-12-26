import { apiHandler, parseJson } from "@/lib/api-response";
import { assertMerchantAccess, authorizeMerchant } from "@/lib/api-auth";
import { approveActivation, getMandateById } from "@/lib/stellar/service";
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

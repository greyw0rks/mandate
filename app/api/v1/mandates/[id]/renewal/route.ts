import { apiHandler } from "@/lib/api-response";
import { assertMerchantAccess, authorizeMerchant } from "@/lib/api-auth";
import { approveRenewal, getMandateById } from "@/lib/stellar/service";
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
    const result = await approveRenewal(id);
    const merchantId = result.charge?.merchantId;
    emitWebhookEvent(result.status === "confirmed" ? "charge.confirmed" : "charge.declined", {
      merchantId,
      dedupeKey: result.charge ? `charge.confirmed:${result.charge.id}` : undefined,
      charge: result.charge ?? null,
      code: result.code,
      reason: result.reason,
    });
    return result;
  });
}

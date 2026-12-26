import { apiHandler } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { listSettlements } from "@/lib/stellar/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "settlements:read");
    const result = await listSettlements();
    if (!identity.merchantId) return result;
    const merchantId = identity.merchantId;
    return {
      ok: true as const,
      settlements: result.settlements.filter((settlement) =>
        settlement.merchantIds.includes(merchantId),
      ),
    };
  });
}

import { apiHandler, parseJson } from "@/lib/api-response";
import { assertMerchantAccess, authorizeMerchant } from "@/lib/api-auth";
import { createMandate, getLiveSnapshot } from "@/lib/stellar/service";
import { emitWebhookEvent } from "@/lib/stellar/webhooks";
import type { CreateMandateInput } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "mandates:read");
    const snapshot = await getLiveSnapshot();
    const mandates = identity.merchantId
      ? snapshot.state.mandates.filter(
          (mandate) => mandate.merchantId === identity.merchantId,
        )
      : snapshot.state.mandates;
    return { ok: true as const, mandates };
  });
}

export async function POST(request: Request) {
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "mandates:write");
    const input = await parseJson<CreateMandateInput>(request);
    if (identity.merchantId) {
      if (typeof input.merchantId === "string" && input.merchantId) {
        assertMerchantAccess(identity, input.merchantId);
      } else {
        input.merchantId = identity.merchantId;
      }
    }
    const result = await createMandate(input);
    emitWebhookEvent("mandate.created", {
      merchantId: result.mandate.merchantId,
      mandate: result.mandate,
    });
    return result;
  });
}

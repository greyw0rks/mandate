import { apiHandler, parseJson } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { createMandate } from "@/lib/stellar/service";
import { emitWebhookEvent } from "@/lib/stellar/webhooks";
import type { CreateMandateInput } from "@/lib/types";

export async function POST(request: Request) {
  return apiHandler(async () => {
    authorizeMerchant(request, "mandates:write");
    const input = await parseJson<CreateMandateInput>(request);
    const result = await createMandate(input);
    emitWebhookEvent("mandate.created", {
      merchantId: result.mandate.merchantId,
      mandate: result.mandate,
    });
    return result;
  });
}

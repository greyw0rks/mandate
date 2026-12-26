import { apiHandler } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { getChainMode } from "@/lib/stellar/config";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request);
    return {
      ok: true as const,
      mode: getChainMode(),
      webhookSigning: {
        header: "X-Mandate-Signature",
        format: "t=<unix>,v1=<hex>",
        algorithm: "HMAC-SHA256",
        payload: "${timestamp}.${rawBody}",
      },
      account: {
        type: identity.kind,
        merchantId: identity.merchantId,
        label: identity.label,
        scopes: identity.scopes,
        keyHint: identity.keyHint,
      },
    };
  });
}

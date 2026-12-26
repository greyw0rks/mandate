import { apiHandler } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { sendTestWebhook } from "@/lib/stellar/webhooks";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "webhooks:write");
    const delivery = await sendTestWebhook(id, identity.merchantId);
    return { ok: true as const, delivery };
  });
}

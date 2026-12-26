import { apiHandler } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { deleteWebhookEndpoint } from "@/lib/stellar/webhooks";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "webhooks:write");
    await deleteWebhookEndpoint(id, identity.merchantId);
    return { ok: true as const, deleted: id };
  });
}

import { apiHandler } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { ApiError } from "@/lib/stellar/api-error";
import { getChargeById } from "@/lib/stellar/service";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "charges:read");
    const result = await getChargeById(id);
    if (
      identity.merchantId &&
      result.charge.merchantId &&
      result.charge.merchantId !== identity.merchantId
    ) {
      throw new ApiError(403, "merchant_mismatch", "This charge belongs to another merchant.");
    }
    return result;
  });
}

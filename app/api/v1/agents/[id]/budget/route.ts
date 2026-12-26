import { apiHandler } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { getAgentBudget } from "@/lib/stellar/service";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiHandler(async () => {
    await authorizeMerchant(request, "agents:read");
    const { id } = await params;
    return getAgentBudget(id);
  });
}

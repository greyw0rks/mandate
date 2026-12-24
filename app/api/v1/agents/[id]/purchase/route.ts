import { apiHandler, parseJson } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { agentPurchase } from "@/lib/stellar/service";
import { emitWebhookEvent } from "@/lib/stellar/webhooks";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiHandler(async () => {
    authorizeMerchant(request, "agents:write");
    const { id } = await params;
    const input = await parseJson<{
      merchantId?: string;
      amount?: number;
      description?: string;
    }>(request);
    const merchantId = typeof input.merchantId === "string" ? input.merchantId : "";
    const result = await agentPurchase(id, {
      merchantId,
      amount: typeof input.amount === "number" ? input.amount : Number.NaN,
      description: input.description,
    });
    if (!result.ok && result.code === "agent_budget") {
      emitWebhookEvent("agent.budget_exceeded", {
        merchantId,
        agentId: id,
        amount: typeof input.amount === "number" ? input.amount : null,
        code: result.code,
        title: result.title,
        reason: result.reason,
        budgetRemainingAfter: result.budgetRemainingAfter ?? null,
      });
    }
    return result;
  });
}

import { apiHandler, parseJson } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { ApiError } from "@/lib/stellar/api-error";
import { agentPurchase } from "@/lib/stellar/service";
import { emitWebhookEvent } from "@/lib/stellar/webhooks";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "agents:write");
    const { id } = await params;
    const input = await parseJson<{
      merchantId?: string;
      amount?: number;
      description?: string;
    }>(request);
    let merchantId = typeof input.merchantId === "string" ? input.merchantId : "";
    if (identity.merchantId) {
      if (merchantId && merchantId !== identity.merchantId) {
        throw new ApiError(
          403,
          "merchant_mismatch",
          `This API key belongs to ${identity.merchantId}, not ${merchantId}.`,
        );
      }
      merchantId = identity.merchantId;
    }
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

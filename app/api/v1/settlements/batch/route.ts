import { apiHandler } from "@/lib/api-response";
import { authorizeOperator } from "@/lib/api-auth";
import { settleBatch } from "@/lib/stellar/service";
import { emitWebhookEvent } from "@/lib/stellar/webhooks";

export async function POST(request: Request) {
  return apiHandler(async () => {
    await authorizeOperator(request);
    const result = await settleBatch();
    emitWebhookEvent("settlement.completed", {
      settlement: result.settlement,
      txHash: result.txHash,
    });
    return result;
  });
}

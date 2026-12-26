import { apiHandler } from "@/lib/api-response";
import { ApiError } from "@/lib/stellar/api-error";
import { assertMaintenanceSecret } from "@/lib/maintenance-auth";
import { settleBatch } from "@/lib/stellar/service";
import { emitWebhookEvent } from "@/lib/stellar/webhooks";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return apiHandler(async () => {
    assertMaintenanceSecret(request);
    try {
      const result = await settleBatch();
      emitWebhookEvent("settlement.completed", {
        automated: true,
        settlement: result.settlement,
        txHash: result.txHash,
      });
      return { ...result, settled: true as const };
    } catch (error) {
      if (error instanceof ApiError && error.code === "nothing_due") {
        return {
          ok: true as const,
          settled: false,
          status: "nothing_due" as const,
          message: error.message,
        };
      }
      throw error;
    }
  });
}

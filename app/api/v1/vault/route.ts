import { apiHandler, parseJson } from "@/lib/api-response";
import { authorizeOperator } from "@/lib/api-auth";
import { getLiveSnapshot, vaultAction } from "@/lib/stellar/service";
import { ApiError } from "@/lib/stellar/api-error";

export const dynamic = "force-dynamic";

export async function GET() {
  return apiHandler(async () => {
    const snapshot = await getLiveSnapshot();
    return {
      ok: true as const,
      mode: "live" as const,
      vault: snapshot.state.vault,
      chain: snapshot.chain,
    };
  });
}

export async function POST(request: Request) {
  return apiHandler(async () => {
    await authorizeOperator(request);
    const input = await parseJson<{ action?: string; amount?: number }>(request);
    if (input.action !== "deposit" && input.action !== "withdraw") {
      throw new ApiError(400, "invalid_action", 'Action must be "deposit" or "withdraw".');
    }
    const amount = typeof input.amount === "number" ? input.amount : Number.NaN;
    return vaultAction(input.action as "deposit" | "withdraw", amount);
  });
}

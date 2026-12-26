import { apiHandler, parseJson } from "@/lib/api-response";
import { assertMaintenanceSecret } from "@/lib/maintenance-auth";
import { resetJournal } from "@/lib/stellar/journal";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return apiHandler(async () => {
    assertMaintenanceSecret(request);
    const input = await parseJson<{ includeApiKeys?: boolean }>(request);
    const reset = await resetJournal({ includeApiKeys: input.includeApiKeys === true });
    return {
      ok: true as const,
      reset,
      contractState: "unchanged" as const,
      note:
        "Off-chain journal, webhook deliveries and settlement-run history were cleared. On-chain contract state is immutable; deploy a fresh contract for a completely clean ledger.",
    };
  });
}

import { apiHandler } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { readLatestAutomationRun } from "@/lib/stellar/journal";

export const dynamic = "force-dynamic";

const INTERVAL_MINUTES = 15;

export async function GET(request: Request) {
  return apiHandler(async () => {
    await authorizeMerchant(request, "settlements:read");
    const disabled = process.env.MANDATE_AUTO_SETTLE_ENABLED?.trim() === "false";
    const configured = Boolean(
      process.env.MANDATE_APP_URL?.trim() &&
        process.env.MANDATE_MAINTENANCE_SECRET?.trim(),
    );
    return {
      ok: true as const,
      automation: {
        enabled: !disabled && configured,
        intervalMinutes: INTERVAL_MINUTES,
        lastRun: await readLatestAutomationRun("settlement"),
      },
    };
  });
}

import { apiHandler, parseJson } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { ApiError } from "@/lib/stellar/api-error";
import { getLiveSnapshot, submitCharge } from "@/lib/stellar/service";
import { emitWebhookEvent } from "@/lib/stellar/webhooks";
import type { ChargeInput } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "charges:read");
    const snapshot = await getLiveSnapshot();
    const charges = identity.merchantId
      ? snapshot.state.charges.filter(
          (charge) => charge.merchantId === identity.merchantId,
        )
      : snapshot.state.charges;
    return { ok: true as const, charges };
  });
}

export async function POST(request: Request) {
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "charges:write");
    const input = await parseJson<ChargeInput>(request);
    if (identity.merchantId) {
      if (input.merchantId && input.merchantId !== identity.merchantId) {
        throw new ApiError(
          403,
          "merchant_mismatch",
          `This API key belongs to ${identity.merchantId}, not ${input.merchantId}.`,
        );
      }
      input.merchantId = identity.merchantId;
    }
    const result = await submitCharge(input);
    const merchantId = result.charge?.merchantId ?? input.merchantId;
    if (result.status === "confirmed" && result.charge) {
      emitWebhookEvent("charge.confirmed", {
        merchantId,
        dedupeKey: `charge.confirmed:${result.charge.id}`,
        charge: result.charge,
      });
    } else if (result.status === "declined") {
      emitWebhookEvent("charge.declined", {
        merchantId,
        code: result.code,
        title: result.title,
        reason: result.reason,
        amount: input.amount,
        mandateId: input.mandateId,
        invoiceId: input.invoiceId ?? null,
      });
    }
    return result;
  });
}

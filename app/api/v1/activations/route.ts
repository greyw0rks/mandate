import { createHash } from "node:crypto";
import { apiHandler, parseJson } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { ApiError } from "@/lib/stellar/api-error";
import { checkRateLimit } from "@/lib/stellar/rate-limit";
import { requestActivation } from "@/lib/stellar/service";
import { emitWebhookEvent } from "@/lib/stellar/webhooks";

function clientKey(request: Request) {
  const raw =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local";
  return createHash("sha256").update(raw).digest("hex").slice(0, 16);
}

export async function POST(request: Request) {
  return apiHandler(async () => {
    const identity = await authorizeMerchant(request, "activations:write");
    const limit = checkRateLimit(`activation:${clientKey(request)}`, 12, 60_000);
    if (!limit.allowed) {
      throw new ApiError(
        429,
        "rate_limited",
        `Too many code attempts. Try again in ${limit.retryAfterSeconds} seconds.`,
      );
    }
    const input = await parseJson<{ code?: string; merchantId?: string }>(request);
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
    const result = await requestActivation(input);
    emitWebhookEvent("mandate.activation_requested", {
      merchantId: result.mandate.merchantId,
      activationId: result.activation.id,
      mandate: result.mandate,
    });
    return result;
  });
}

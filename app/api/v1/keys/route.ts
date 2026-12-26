import { apiHandler, parseJson } from "@/lib/api-response";
import { authorizeOperator } from "@/lib/api-auth";
import { createApiKey, listApiKeys } from "@/lib/api-keys";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return apiHandler(async () => {
    await authorizeOperator(request);
    return { ok: true as const, keys: await listApiKeys() };
  });
}

export async function POST(request: Request) {
  return apiHandler(async () => {
    const identity = await authorizeOperator(request);
    const input = await parseJson<{
      merchantId?: string;
      label?: string;
      scopes?: unknown;
    }>(request);
    const created = await createApiKey({
      merchantId: input.merchantId,
      label: input.label,
      scopes: input.scopes,
      createdBy: identity.label,
    });
    return { ok: true as const, key: created.key, apiKey: created.summary };
  });
}

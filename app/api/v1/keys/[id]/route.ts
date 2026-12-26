import { apiHandler } from "@/lib/api-response";
import { authorizeOperator } from "@/lib/api-auth";
import { revokeApiKey } from "@/lib/api-keys";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return apiHandler(async () => {
    await authorizeOperator(request);
    return { ok: true as const, apiKey: await revokeApiKey(id) };
  });
}

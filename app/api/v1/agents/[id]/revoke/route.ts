import { apiHandler } from "@/lib/api-response";
import { authorizeOperator } from "@/lib/api-auth";
import { revokeAgent } from "@/lib/stellar/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiHandler(async () => {
    await authorizeOperator(request);
    const { id } = await params;
    return revokeAgent(id);
  });
}

import { apiHandler, parseJson } from "@/lib/api-response";
import { authorizeOperator } from "@/lib/api-auth";
import { approveAgentActivity } from "@/lib/stellar/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiHandler(async () => {
    await authorizeOperator(request);
    const { id } = await params;
    const { activityId } = await parseJson<{ activityId?: string }>(request);
    return approveAgentActivity(id, typeof activityId === "string" ? activityId : "");
  });
}

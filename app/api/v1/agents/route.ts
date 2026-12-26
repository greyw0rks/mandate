import { apiHandler, parseJson } from "@/lib/api-response";
import { authorizeMerchant } from "@/lib/api-auth";
import { createAgent, listAgents } from "@/lib/stellar/service";
import type { CreateAgentInput } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return apiHandler(async () => {
    await authorizeMerchant(request, "agents:read");
    return listAgents();
  });
}

export async function POST(request: Request) {
  return apiHandler(async () => {
    await authorizeMerchant(request, "agents:write");
    const input = await parseJson<CreateAgentInput>(request);
    return createAgent(input);
  });
}

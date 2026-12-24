import { apiHandler } from "@/lib/api-response";
import { getChainStatus } from "@/lib/stellar/service";

export const dynamic = "force-dynamic";

export async function GET() {
  return apiHandler(() => getChainStatus());
}

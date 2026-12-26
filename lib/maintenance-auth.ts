import { timingSafeEqual } from "node:crypto";
import { ApiError } from "./stellar/api-error";

export function assertMaintenanceSecret(request: Request): void {
  const expected = process.env.MANDATE_MAINTENANCE_SECRET?.trim();
  if (!expected) {
    throw new ApiError(
      503,
      "maintenance_not_configured",
      "Set MANDATE_MAINTENANCE_SECRET to enable maintenance endpoints.",
    );
  }
  const header = request.headers.get("x-mandate-maintenance-secret");
  const authorization = request.headers.get("authorization");
  const bearer = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  const supplied = header?.trim() || bearer || "";
  const left = Buffer.from(expected);
  const right = Buffer.from(supplied);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    throw new ApiError(401, "unauthorized", "Invalid maintenance secret.");
  }
}

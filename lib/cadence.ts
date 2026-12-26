import type { PaymentType } from "./types";

// The deployed contract uses 30 and 365 as calendar-period selectors.
export function validCadence(type: PaymentType, days: number) {
  if (type === "one-time" || type === "agent") return days === 0;
  if (!["fixed", "variable", "conditional"].includes(type)) return false;
  return days === 30 || days === 365 || (days === 0 && type !== "fixed");
}

export function cadenceLabel(days: number, type: PaymentType) {
  if (type === "one-time") return "One-time";
  if (type === "agent") return "Per purchase";
  if (!days) return "Per charge";
  // Reflect the actual enforcement of legacy records, including 14 and 90.
  return days >= 180 ? "Yearly (UTC)" : "Monthly (UTC)";
}

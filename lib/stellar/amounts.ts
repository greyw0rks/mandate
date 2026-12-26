export const ATOMIC_UNITS = 10_000_000n;

export function toAtomic(value: number | string): bigint {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) {
    throw new Error("Amount must be a non-negative number.");
  }
  const fixed = numeric.toFixed(12);
  if (!/^\d+\.\d{12}$/.test(fixed) || !fixed.endsWith("00000")) {
    throw new Error("Amount must have at most seven decimal places.");
  }
  return BigInt(fixed.slice(0, -5).replace(".", ""));
}

export function toAmount(value: bigint | number | string | null | undefined): number {
  if (value === null || value === undefined) return 0;
  try {
    return Number(BigInt(value)) / Number(ATOMIC_UNITS);
  } catch {
    return Number(value) / Number(ATOMIC_UNITS);
  }
}

export function roundAmount(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

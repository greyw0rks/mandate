import type { Charge, ChargeInput } from "./types";

export function newInvoice(merchant: string) {
  return `inv_${merchant}_${crypto.randomUUID().replaceAll("-", "")}`;
}

export type Purchase = Pick<Required<ChargeInput>, "merchantId" | "mandateId" | "invoiceId" | "amount">;

export function samePurchase(a: Purchase, b: Purchase) {
  return a.merchantId === b.merchantId && a.mandateId === b.mandateId &&
    a.invoiceId === b.invoiceId && a.amount === b.amount;
}

export function confirmedReceipt(charges: Charge[], purchase: Purchase) {
  return charges.find(c => c.status === "confirmed" && samePurchase(c, purchase));
}

// One unresolved checkout per merchant and surface in this tab. Never store the payment code.
export function pendingInvoice(key: string): Purchase | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (value && typeof value.merchantId === "string" && typeof value.mandateId === "string" &&
      typeof value.invoiceId === "string" && value.invoiceId && Number.isFinite(value.amount) && value.amount > 0) return value;
  } catch { /* Storage may be unavailable in private browsing. */ }
  return null;
}

export function rememberInvoice(key: string, purchase: Purchase | null) {
  try {
    if (purchase) sessionStorage.setItem(key, JSON.stringify(purchase));
    else sessionStorage.removeItem(key);
  } catch { /* In-memory state still guards retries while this page is open. */ }
}

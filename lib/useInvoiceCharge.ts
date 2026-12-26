"use client";

import { useEffect, useRef, useState } from "react";
import { confirmedReceipt, newInvoice, pendingInvoice, rememberInvoice, type Purchase } from "./invoices";
import { useMandate } from "./store";
import type { ChargeResult } from "./types";

export function useInvoiceCharge(merchantId: string, source: "checkout" | "renewal") {
  const { mode, chain, state, submitCharge, refreshLive } = useMandate();
  const key = `mandate:invoice:${mode}:${chain?.contractId ?? ""}:${merchantId}:${source}`;
  const [invoice, setInvoice] = useState("");
  const [recovery, setRecovery] = useState<{ key: string; purchase: Purchase } | null>(null);
  const pending = recovery?.key === key ? recovery.purchase : null;
  const [result, setResult] = useState<ChargeResult | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const active = useRef(key);

  useEffect(() => {
    active.current = key;
    const saved = pendingInvoice(key);
    setChecked(false);
    setRecovery(saved ? { key, purchase: saved } : null);
    setInvoice(saved?.invoiceId ?? newInvoice(merchantId));
    setResult(null);
  }, [key, merchantId]);

  useEffect(() => {
    if (!pending || busy || pending.merchantId !== merchantId) return;
    const charge = confirmedReceipt(state.charges, pending);
    if (!charge) return;
    rememberInvoice(key, null);
    setRecovery(null);
    setInvoice(newInvoice(merchantId));
    setResult({
      ok: true, status: "confirmed", code: "approved", title: "Payment confirmed",
      reason: "This invoice was already paid. No additional charge was submitted.", charge,
      balanceAfter: state.vault.available,
      merchantBalanceAfter: state.charges.filter(c => c.merchantId === merchantId && c.status === "confirmed" && !c.settled)
        .reduce((total, c) => total + (c.netAmount ?? c.amount), 0),
    });
  }, [pending, busy, state, merchantId, key]);

  async function send(purchase: Purchase, description: string) {
    if (lock.current || active.current !== key) return;
    lock.current = true;
    setBusy(true);
    try {
      if (pending && !checked) {
        // Refresh first. A lost response can still represent a successful debit.
        const synced = await refreshLive();
        if (active.current !== key) return;
        setChecked(synced.ok);
        if (synced.ok) return;
        setResult(null);
        return;
      }
      if (pending) purchase = pending;
      setChecked(false);
      if (mode === "live") rememberInvoice(key, purchase);
      const next = await submitCharge({ ...purchase, source, description });
      if (next.status !== "pending") rememberInvoice(key, null);
      if (active.current !== key) return;
      setResult(next);
      if (next.status === "pending") {
        setRecovery({ key, purchase });
        setInvoice(purchase.invoiceId);
      } else {
        setInvoice(newInvoice(merchantId));
      }
      return next;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return { checked, invoice, setInvoice, result, setResult, pending, busy, send };
}

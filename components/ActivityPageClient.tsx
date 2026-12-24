"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { AppShell } from "./AppShell";
import { MerchantMark } from "./Brand";
import { useMandate } from "@/lib/store";
import { dateTime, money, shortHash } from "@/lib/format";

type ActivityFilter = "All" | "Approved" | "Declined";

export function ActivityPageClient() {
  const { state, mode } = useMandate();
  const live = mode === "live";
  const [filter, setFilter] = useState<ActivityFilter>("All");
  const [copied, setCopied] = useState(false);

  const allCharges = useMemo(
    () =>
      state.charges
        .filter((charge) => charge.customerId === "me")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.charges],
  );

  const charges = allCharges.filter((charge) => {
    if (filter === "All") return true;
    if (filter === "Approved") return charge.status === "confirmed";
    return charge.status === "declined";
  });

  const approved = allCharges.filter((charge) => charge.status === "confirmed");
  const declined = allCharges.filter((charge) => charge.status === "declined");
  const approvedTotal = approved.reduce((sum, charge) => sum + charge.amount, 0);
  const declinedTotal = declined.reduce((sum, charge) => sum + charge.amount, 0);

  const exportCsv = () => {
    const rows = [
      ["id", "type", "merchant", "amount_usdc", "status", "invoice", "reason", "tx_hash", "created_at"],
      ...charges.map((charge) => [
        charge.id,
        charge.status === "confirmed" ? "charge.confirmed" : "charge.declined",
        state.merchants.find((merchant) => merchant.id === charge.merchantId)?.name ?? charge.merchantId,
        charge.amount.toFixed(2),
        charge.status,
        charge.invoiceId,
        charge.reason ?? "",
        charge.txHash,
        charge.createdAt,
      ]),
    ];
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "mandate-activity.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <AppShell>
      <section className="page-head">
        <div>
          <h1>Payment activity</h1>
          <p>
            Every charge request against your mandates, including the ones the contract refused.
            Declined attempts never change your vault balance.
          </p>
        </div>
        <button type="button" className="btn btn-lime" onClick={exportCsv}>
          {copied ? <ShieldCheck size={16} /> : <Download size={16} />}
          {copied ? "Exported" : "Export CSV"}
        </button>
      </section>

      <section className="activity-summary">
        <div className="activity-summary-card activity-summary-card--cream">
          <span>Approved charges</span>
          <strong>{approved.length}</strong>
          <small>{money(approvedTotal, 2)} USDC moved inside your rules</small>
        </div>
        <div className="activity-summary-card activity-summary-card--dark">
          <span>Declined requests</span>
          <strong>{declined.length}</strong>
          <small>{money(declinedTotal, 2)} USDC blocked · balance unchanged</small>
        </div>
        <div className="activity-summary-card activity-summary-card--moss">
          <span>Success rate</span>
          <strong>
            {allCharges.length > 0
              ? Math.round((approved.length / allCharges.length) * 100)
              : 100}
            %
          </strong>
          <small>{live ? "Includes every confirmed and declined request" : "Includes every simulated and demo-ledger request"}</small>
        </div>
      </section>

      <div className="page-filter-row">
        <div className="filter-pills">
          {(["All", "Approved", "Declined"] as ActivityFilter[]).map((item) => (
            <button
              key={item}
              type="button"
              className="filter-pill"
              data-active={filter === item}
              onClick={() => setFilter(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <span className="page-count">{charges.length} events</span>
      </div>

      <section className="activity-table-panel">
        <div className="activity-table-head" aria-hidden="true">
          <span>Event</span>
          <span>Merchant</span>
          <span>Amount</span>
          <span>Result</span>
          <span>Reference</span>
          <span>Date</span>
        </div>
        {charges.length === 0 ? (
          <div className="activity-empty">
            <ShieldCheck size={22} />
            <strong>No activity in this view.</strong>
            <span>Try merchant checkout to submit a charge request.</span>
            <Link href="/checkout/reel" className="btn btn-lime btn-small">
              Open ReelRank checkout <ArrowUpRight size={14} />
            </Link>
          </div>
        ) : (
          charges.map((charge) => {
            const merchant = state.merchants.find((item) => item.id === charge.merchantId);
            const isConfirmed = charge.status === "confirmed";
            return (
              <article key={charge.id} className="activity-row">
                <div className="activity-event">
                  <span className={`activity-event-icon ${isConfirmed ? "is-approved" : "is-declined"}`}>
                    {isConfirmed ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                  </span>
                  <div>
                    <strong>{isConfirmed ? "Charge confirmed" : "Charge declined"}</strong>
                    <small>{charge.description ?? charge.source}</small>
                  </div>
                </div>
                <div className="activity-merchant">
                  <MerchantMark merchantId={charge.merchantId} size="sm" />
                  <span>{merchant?.name ?? charge.merchantId}</span>
                </div>
                <div className="activity-amount">
                  <strong>{money(charge.amount, 2)}</strong>
                  <small>USDC</small>
                </div>
                <div>
                  <span className={`activity-result ${isConfirmed ? "is-approved" : "is-declined"}`}>
                    {isConfirmed ? "Confirmed" : "Declined"}
                  </span>
                </div>
                <div className="activity-reference">
                  {isConfirmed ? (
                    <code title={charge.txHash}>{shortHash(charge.txHash)}</code>
                  ) : (
                    <code>{charge.invoiceId}</code>
                  )}
                  {!isConfirmed && <small>{charge.reason}</small>}
                </div>
                <div className="activity-date">
                  <span>{dateTime(charge.createdAt)}</span>
                </div>
              </article>
            );
          })
        )}
      </section>

      <div className="activity-footnote">
        <span>
          <RefreshCw size={14} /> Duplicate invoice and billing-period checks run before funds move.
        </span>
        <Link href="/app/mandates">
          Review mandate permissions <ArrowUpRight size={14} />
        </Link>
      </div>
    </AppShell>
  );
}

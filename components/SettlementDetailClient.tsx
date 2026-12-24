"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  CircleDollarSign,
  Download,
  Layers3,
  ShieldCheck,
} from "lucide-react";
import { AppShell, CONSUMER_NAV } from "./AppShell";
import { MerchantMark, StatusPill } from "./Brand";
import { useMandate } from "@/lib/store";
import { dateTime, money, shortHash } from "@/lib/format";

export function SettlementDetailClient({ batchId }: { batchId: string }) {
  const { state, mode } = useMandate();
  const live = mode === "live";
  const [copied, setCopied] = useState(false);

  const settlement = state.settlements.find(
    (item) => item.batchNo === batchId || item.id === batchId,
  );

  const relatedCharges = useMemo(() => {
    if (!settlement) return [];
    const ids = new Set(settlement.chargeIds);
    return state.charges.filter(
      (charge) => ids.has(charge.id) || charge.settlementBatch === settlement.batchNo,
    );
  }, [settlement, state.charges]);

  if (!settlement) {
    return (
      <AppShell navItems={CONSUMER_NAV} profileName="Public explorer" profileMeta="Stellar testnet · Read only">
        <section className="dashboard-empty explorer-missing">
          <span className="empty-icon"><Layers3 size={22} /></span>
          <h2>Settlement batch not found.</h2>
          <p>{live ? "This statement is not present in the current live testnet snapshot." : "This statement may have been created from a different local demo ledger."}</p>
          <div className="empty-actions">
            <Link href="/settlement" className="btn btn-lime"><ArrowLeft size={15} /> Back to Explorer</Link>
          </div>
        </section>
      </AppShell>
    );
  }

  const merchantBreakdown = settlement.payouts.map((payout) => {
    const merchant = state.merchants.find((item) => item.id === payout.merchantId);
    const charges = relatedCharges.filter((charge) => charge.merchantId === payout.merchantId);
    return {
      merchant,
      payout,
      count: charges.length,
      derivedAmount: charges.reduce((sum, charge) => sum + charge.amount, 0),
    };
  });

  const downloadStatement = () => {
    const rows = [
      [`MANDATE settlement statement — Batch #${settlement.batchNo}`],
      ["Confirmed charge transactions", settlement.chargeIds.length],
      ["Participating merchants", settlement.payouts.length],
      ["Gross value", settlement.gross.toFixed(2), "USDC"],
      ["Adjustments", settlement.adjustments.toFixed(2), "USDC"],
      ["Merchant payouts", settlement.payouts.length],
      ["Stellar settlement transactions", 1],
      ["Paid value", settlement.paid.toFixed(2), "USDC"],
      [],
      ["Merchant", "Charges", "Payout", "Payout status", "Payout tx", "Settlement tx"],
      ...merchantBreakdown.map((row) => [
        row.merchant?.name ?? row.payout.merchantId,
        row.count || "—",
        row.payout.amount.toFixed(2),
        row.payout.status,
        row.payout.txHash,
        settlement.txHash,
      ]),
    ];
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `mandate-settlement-${settlement.batchNo}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <AppShell navItems={CONSUMER_NAV} profileName="Public explorer" profileMeta="Stellar testnet · Read only">
      <section className="batch-detail-head">
        <div>
          <Link href="/settlement" className="detail-back-link"><ArrowLeft size={15} /> Settlement Explorer</Link>
          <span className="page-kicker"><i className="online-dot" /> Settlement statement</span>
          <h1>Batch #{settlement.batchNo}</h1>
          <p>
            {settlement.kind === "claim" ? "Independent merchant claim" : "Consolidated merchant settlement"} ·
            recorded {dateTime(settlement.createdAt)}. This statement preserves the link between every
            confirmed charge and the settlement transaction that paid it.
          </p>
        </div>
        <div className="page-head-actions">
          <button type="button" className="btn btn-dark-ghost" onClick={downloadStatement}>
            <Download size={16} /> {copied ? "Downloaded" : "Download CSV"}
          </button>
          <Link href="/settlement" className="btn btn-lime">
            <Layers3 size={16} /> All settlements
          </Link>
        </div>
      </section>

      <section className="batch-detail-metrics">
        <div className="batch-metric batch-metric--cream">
          <span>Confirmed charge transactions</span>
          <strong>{settlement.chargeIds.length}</strong>
          <small>Linked at batch creation</small>
        </div>
        <div className="batch-metric batch-metric--black">
          <span>Participating merchants</span>
          <strong>{settlement.payouts.length}</strong>
          <small>Registered payout addresses</small>
        </div>
        <div className="batch-metric batch-metric--moss">
          <span>Gross value</span>
          <strong>{money(settlement.gross, 2)} <small>USDC</small></strong>
          <small>Adjustments {money(settlement.adjustments, 2)} USDC</small>
        </div>
        <div className="batch-metric batch-metric--cream">
          <span>Paid value</span>
          <strong>{money(settlement.paid, 2)} <small>USDC</small></strong>
          <small>1 Stellar transaction · {settlement.payouts.length} merchant payout{settlement.payouts.length === 1 ? "" : "s"}</small>
        </div>
      </section>

      <section className="batch-detail-grid">
        <div className="batch-payout-card">
          <div className="explorer-panel-head">
            <div>
              <span className="panel-eyebrow"><CircleDollarSign size={14} /> Payout transaction</span>
              <h2>Merchant settlement transfers</h2>
            </div>
            <StatusPill status={settlement.status} />
          </div>

          <div className="batch-tx-banner">
            <span className="batch-tx-icon"><CheckCircle2 size={21} /></span>
            <div>
              <span>Batch settlement transaction</span>
              <code>{settlement.txHash}</code>
            </div>
            <small>{dateTime(settlement.createdAt)}</small>
          </div>

          <div className="batch-payout-list">
            {merchantBreakdown.map((row) => (
              <div key={row.payout.merchantId} className="batch-payout-row">
                <div className="batch-payout-merchant">
                  <MerchantMark merchantId={row.payout.merchantId} size="md" />
                  <div>
                    <strong>{row.merchant?.name ?? row.payout.merchantId}</strong>
                    <small>{row.merchant?.payoutAddress ?? "Registered payout address"}</small>
                  </div>
                </div>
                <div>
                  <span>Charges</span>
                  <strong>{row.count || "—"}</strong>
                </div>
                <div>
                  <span>Payout</span>
                  <strong>{money(row.payout.amount, 2)} USDC</strong>
                </div>
                <div>
                  <span>Payout tx</span>
                  <code title={row.payout.txHash}>{shortHash(row.payout.txHash)}</code>
                </div>
                <StatusPill status={row.payout.status} />
              </div>
            ))}
          </div>

          <div className="batch-reconcile-note">
            <ShieldCheck size={17} />
            <span>
              Reconciles to <strong>{money(settlement.payouts.reduce((sum, payout) => sum + payout.amount, 0), 2)} USDC</strong> across {settlement.payouts.length} merchant payout{settlement.payouts.length === 1 ? "" : "s"}.
              Charge amounts remain attached to their original transaction hashes below.
            </span>
          </div>
        </div>

        <aside className="batch-detail-side">
          <div className="explorer-distinction-card">
            <span className="panel-eyebrow"><Layers3 size={14} /> Statement model</span>
            <h3>One payout, many verified charges.</h3>
            <div className="batch-side-row"><span>Gross obligations</span><strong>{money(settlement.gross, 2)} USDC</strong></div>
            <div className="batch-side-row"><span>Adjustments</span><strong>{money(settlement.adjustments, 2)} USDC</strong></div>
            <div className="batch-side-row"><span>Paid value</span><strong>{money(settlement.paid, 2)} USDC</strong></div>
            <div className="batch-side-row"><span>Customer billing data</span><strong>Restricted</strong></div>
            <p>
              Public explorers expose settlement references, merchant payout addresses and transaction
              hashes. Customer account references and sensitive billing details stay private.
            </p>
          </div>
          <Link href="/docs#contracts" className="btn btn-dark-ghost">
            Verify contract behaviour <ArrowUpRight size={15} />
          </Link>
        </aside>
      </section>

      <section className="batch-charges-panel">
        <div className="explorer-panel-head">
          <div>
            <span className="panel-eyebrow"><CheckCircle2 size={14} /> Linked charge transactions</span>
            <h2>{relatedCharges.length > 0 ? `${relatedCharges.length} confirmed charges in this batch` : "Charge references"}</h2>
          </div>
          <span className="soft-chip">{settlement.chargeIds.length} obligations</span>
        </div>
        {relatedCharges.length > 0 ? (
          <div className="explorer-table-wrap">
            <table className="explorer-table">
              <thead>
                <tr>
                  <th>Charge reference</th>
                  <th>Merchant</th>
                  <th>Amount</th>
                  <th>Invoice</th>
                  <th>Charge tx hash</th>
                  <th>Recorded</th>
                </tr>
              </thead>
              <tbody>
                {relatedCharges.map((charge) => (
                  <tr key={charge.id}>
                    <td><code>{charge.id}</code></td>
                    <td>
                      <span className="explorer-merchant-cell">
                        <MerchantMark merchantId={charge.merchantId} size="sm" />
                        {state.merchants.find((item) => item.id === charge.merchantId)?.name ?? charge.merchantId}
                      </span>
                    </td>
                    <td><strong>{money(charge.amount, 2)} USDC</strong></td>
                    <td><code>{charge.invoiceId}</code></td>
                    <td><code title={charge.txHash}>{shortHash(charge.txHash)}</code></td>
                    <td>{dateTime(charge.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="explorer-empty">
            <Layers3 size={22} />
            <strong>{live ? "No linked charge records are available for this settlement." : "This seeded statement predates the local charge ledger."}</strong>
            <span>Only the payout summary is available for batch #{settlement.batchNo}.</span>
          </div>
        )}
      </section>
    </AppShell>
  );
}

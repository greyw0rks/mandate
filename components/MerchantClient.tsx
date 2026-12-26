"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  CreditCard,
  Download,
  ExternalLink,
  Landmark,
  Layers3,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  WalletCards,
} from "lucide-react";
import { AppShell, MERCHANT_NAV } from "./AppShell";
import { FinancialFigure, MerchantMark, StatusPill } from "./Brand";
import { ChargeResultCard } from "./ChargeResultCard";
import { formatCodeInput } from "@/lib/data";
import { useMandate } from "@/lib/store";
import { dateTime, money, shortAddress, shortDate, shortHash } from "@/lib/format";
import type { ChargeResult } from "@/lib/types";

type ChartRange = "Daily" | "Weekly" | "Monthly";

function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function labelFor(date: Date, range: ChartRange) {
  if (range === "Monthly") {
    return date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
  }
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function MerchantClient() {
  const { state, claimMerchant, findMandateByCode, submitCharge, mode, chain } = useMandate();
  const live = mode === "live";
  const [merchantId, setMerchantId] = useState("reel");
  const [range, setRange] = useState<ChartRange>("Daily");
  const [notice, setNotice] = useState("");
  const [claimed, setClaimed] = useState(false);
  const [settlementMode, setSettlementMode] = useState<"claim" | "batch">("batch");
  const [chargeCode, setChargeCode] = useState("");
  const [chargeAmount, setChargeAmount] = useState("15");
  const [chargeInvoice, setChargeInvoice] = useState("inv_reel_web_001");
  const [chargeResult, setChargeResult] = useState<ChargeResult | null>(null);
  const [chargeBusy, setChargeBusy] = useState(false);

  const merchant = state.merchants.find((item) => item.id === merchantId) ?? state.merchants[0];
  const overLimitAmount = merchant.price + 25;

  useEffect(() => {
    setChargeCode("");
    setChargeAmount(String(merchant.price));
    setChargeInvoice(`inv_${merchant.id}_web_001`);
    setChargeResult(null);
  }, [merchant.id, merchant.price]);
  const merchantCharges = state.charges
    .filter((charge) => charge.merchantId === merchant.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const confirmed = merchantCharges.filter((charge) => charge.status === "confirmed");
  const declined = merchantCharges.filter((charge) => charge.status === "declined");
  const outstandingCharges = confirmed.filter((charge) => !charge.settled);
  const settledCharges = confirmed.filter((charge) => charge.settled);
  const collected = confirmed.reduce((sum, charge) => sum + charge.amount, 0);
  const outstanding = outstandingCharges.reduce((sum, charge) => sum + charge.amount, 0);
  const settled = settledCharges.reduce((sum, charge) => sum + charge.amount, 0);
  const failedValue = declined.reduce((sum, charge) => sum + charge.amount, 0);
  const successRate = merchantCharges.length > 0 ? Math.round((confirmed.length / merchantCharges.length) * 100) : 100;
  const activeMandates = state.mandates.filter(
    (mandate) => mandate.merchantId === merchant.id && mandate.status === "active",
  );
  const merchantSettlements = state.settlements.filter((batch) =>
    batch.payouts.some((payout) => payout.merchantId === merchant.id),
  );

  const chartBuckets = useMemo(() => {
    const count = range === "Daily" ? 7 : range === "Weekly" ? 4 : 6;
    const now = new Date();
    const buckets = Array.from({ length: count }, (_, index) => {
      const offset = count - 1 - index;
      const start = new Date(now);
      if (range === "Daily") {
        start.setUTCHours(0, 0, 0, 0);
        start.setUTCDate(start.getUTCDate() - offset);
      } else if (range === "Weekly") {
        start.setUTCHours(0, 0, 0, 0);
        start.setUTCDate(start.getUTCDate() - offset * 7 - 6);
      } else {
        start.setUTCDate(1);
        start.setUTCHours(0, 0, 0, 0);
        start.setUTCMonth(start.getUTCMonth() - offset);
      }
      return { start, label: labelFor(start, range), confirmed: 0, settled: 0, failed: 0 };
    });
    merchantCharges.forEach((charge) => {
      const created = new Date(charge.createdAt);
      const bucket = buckets.find((item, index) => {
        const next = buckets[index + 1];
        return created >= item.start && (!next || created < next.start);
      }) ?? (range === "Monthly" ? buckets[buckets.length - 1] : undefined);
      if (!bucket) return;
      if (charge.status === "confirmed") {
        bucket.confirmed += charge.amount;
        if (charge.settled) bucket.settled += charge.amount;
      } else {
        bucket.failed += charge.amount;
      }
    });
    return buckets;
  }, [merchantCharges, range]);
  const maxBucket = Math.max(1, ...chartBuckets.map((bucket) => Math.max(bucket.confirmed, bucket.failed)));

  const recentAuthorizations = [...state.mandates]
    .filter((mandate) => mandate.merchantId === merchant.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 4);

  const claim = async () => {
    try {
      const created = await claimMerchant(merchant.id);
      if (!created) {
        setNotice(`${merchant.name} has no unsettled balance to claim.`);
        return;
      }
      setNotice(`Claim ${created.batchNo} settled ${money(created.paid, 2)} USDC to ${merchant.name}.`);
      setClaimed(true);
      window.setTimeout(() => setClaimed(false), 1800);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Merchant claim failed.");
    }
  };

  const requestCharge = async (overrides?: { amount?: number; invoice?: string }) => {
    const mandate = findMandateByCode(chargeCode);
    if (!mandate) {
      setChargeResult({
        ok: false,
        status: "declined",
        code: "invalid",
        title: "Payment code not found",
        reason: "Enter the 16-digit payment code issued for an active customer authorization.",
        balanceAfter: state.vault.available,
        merchantBalanceAfter: outstanding,
      });
      return;
    }
    const amount = overrides?.amount ?? Number(chargeAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setChargeResult({
        ok: false,
        status: "declined",
        code: "invalid",
        title: "Invalid amount",
        reason: "Enter a charge amount greater than zero.",
        balanceAfter: state.vault.available,
        merchantBalanceAfter: outstanding,
      });
      return;
    }
    const invoice =
      overrides?.invoice?.trim() ||
      chargeInvoice.trim() ||
      `inv_${merchant.id}_web_${Date.now().toString(36)}`;
    setChargeBusy(true);
    try {
      const next = await submitCharge({
        mandateId: mandate.id,
        merchantId: merchant.id,
        amount,
        invoiceId: invoice,
        source: "renewal",
        description: `${merchant.name} merchant renewal — ${amount.toFixed(2)} USDC`,
      });
      setChargeResult(next);
      if (next.ok) {
        setChargeInvoice(`inv_${merchant.id}_web_${Date.now().toString(36)}`);
      }
    } finally {
      setChargeBusy(false);
    }
  };

  const exportPayments = () => {
    const rows = [
      ["MANDATE merchant payments", merchant.name],
      ["charge_id", "customer", "amount_usdc", "status", "invoice", "settled", "batch", "tx_hash", "created_at"],
      ...merchantCharges.map((charge) => [
        charge.id,
        charge.customerId,
        charge.amount.toFixed(2),
        charge.status,
        charge.invoiceId,
        charge.settled ? "yes" : "no",
        charge.settlementBatch ?? "",
        charge.txHash,
        charge.createdAt,
      ]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `mandate-${merchant.id}-payments.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      navItems={MERCHANT_NAV}
      profileName={merchant.name}
      profileMeta={`${merchant.payoutAddress} · Merchant`}
    >
      <section className="page-head merchant-head">
        <div>
          <span className="page-kicker"><i className="online-dot" /> Merchant workspace · {merchant.category}</span>
          <h1>{merchant.name} overview</h1>
          <p>
            Collect authorized subscription payments, monitor mandate health and consolidate earned
            balances into merchant settlement payouts.
          </p>
        </div>
        <div className="page-head-actions">
          <button type="button" className="btn btn-dark-ghost" onClick={exportPayments}>
            <Download size={16} /> Export payments
          </button>
          <Link href={`/checkout/${merchant.id}`} className="btn btn-lime">
            <CreditCard size={16} /> Open hosted checkout
          </Link>
        </div>
      </section>

      <div className="merchant-switcher" aria-label="Switch merchant">
        {state.merchants.map((item) => (
          <button
            key={item.id}
            type="button"
            data-active={item.id === merchant.id}
            onClick={() => {
              setMerchantId(item.id);
              setNotice("");
            }}
          >
            <MerchantMark merchantId={item.id} size="sm" />
            <span>
              <strong>{item.name}</strong>
              <small>{item.product}</small>
            </span>
          </button>
        ))}
        <span className="merchant-switcher-note">
          <ShieldCheck size={14} /> Separate merchant identity &amp; payout address
        </span>
      </div>

      {notice && (
        <div className="explorer-notice" role="status">
          <CheckCircle2 size={17} />
          <span>{notice}</span>
          <button type="button" className="icon-close" onClick={() => setNotice("")} aria-label="Dismiss notice">×</button>
        </div>
      )}

      <section className="merchant-metrics">
        <div className="merchant-metric merchant-metric--cream">
          <span>Collected revenue</span>
          <FinancialFigure value={collected} decimals={2} className="merchant-metric-figure" showCurrency={false} />
          <footer><span>{confirmed.length} confirmed charges</span><span>USDC</span></footer>
        </div>
        <div className="merchant-metric merchant-metric--black">
          <span>Outstanding balance</span>
          <FinancialFigure value={outstanding} decimals={2} className="merchant-metric-figure" showCurrency={false} />
          <footer><span>{outstandingCharges.length} obligations awaiting payout</span><span>USDC</span></footer>
        </div>
        <div className="merchant-metric merchant-metric--moss">
          <span>Settled revenue</span>
          <FinancialFigure value={settled} decimals={2} className="merchant-metric-figure" showCurrency={false} />
          <footer><span>{merchantSettlements.length} statements</span><span>USDC</span></footer>
        </div>
        <div className="merchant-metric merchant-metric--cream">
          <span>Payment success rate</span>
          <strong className="merchant-metric-plain">{successRate}%</strong>
          <footer><span>{declined.length} failed attempts</span><span>{money(failedValue, 0)} USDC blocked</span></footer>
        </div>
      </section>

      <section className="merchant-main-grid">
        <article className="merchant-revenue-panel">
          <div className="merchant-panel-head">
            <div>
              <span className="panel-eyebrow"><BarChart3 size={14} /> Revenue performance</span>
              <h2>Charge volume</h2>
              <p>Confirmed customer charges compared with failed attempts across {merchant.name}.</p>
            </div>
            <div className="segmented merchant-range" role="tablist" aria-label="Revenue range">
              {(["Daily", "Weekly", "Monthly"] as ChartRange[]).map((item) => (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  data-active={range === item}
                  aria-selected={range === item}
                  onClick={() => setRange(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="merchant-chart-legend">
            <span><i className="legend-dot legend-dot--lime" /> Collected charge</span>
            <span><i className="legend-dot legend-dot--sage" /> Pending entitlement</span>
            <span><i className="legend-dot legend-dot--danger" /> Failed charge</span>
            <span><i className="legend-dot legend-dot--cream" /> Settlement payout</span>
          </div>

          <div className="merchant-chart" aria-label={`${merchant.name} ${range} charge volume`}>
            {chartBuckets.map((bucket) => {
              const confirmedHeight = Math.max(3, (bucket.confirmed / maxBucket) * 100);
              const settledShare = bucket.confirmed > 0 ? (bucket.settled / bucket.confirmed) * 100 : 0;
              const failedHeight = Math.max(0, (bucket.failed / maxBucket) * 100);
              return (
                <div key={bucket.label} className="merchant-chart-column">
                  <div className="merchant-chart-bar-area">
                    <span className="merchant-chart-value">
                      {bucket.confirmed > 0 ? money(bucket.confirmed, 0) : "0"}
                    </span>
                    {bucket.failed > 0 && (
                      <span className="merchant-chart-failed" style={{ height: `${Math.max(8, failedHeight)}%` }} title={`${money(bucket.failed, 2)} USDC failed`} />
                    )}
                    <span className="merchant-chart-bar" style={{ height: `${confirmedHeight}%` }}>
                      <i style={{ height: `${settledShare}%` }} />
                    </span>
                  </div>
                  <span>{bucket.label}</span>
                </div>
              );
            })}
          </div>

          <div className="merchant-chart-foot">
            <div><span>Average charge</span><strong>{money(confirmed.length ? collected / confirmed.length : 0, 2)} USDC</strong></div>
            <div><span>Largest charge</span><strong>{money(Math.max(0, ...confirmed.map((charge) => charge.amount)), 2)} USDC</strong></div>
            <div><span>Failed requests</span><strong>{declined.length}</strong></div>
            <div><span>Active mandates</span><strong>{activeMandates.length}</strong></div>
          </div>
        </article>

        <aside className="merchant-side-stack">
          <div className="merchant-payout-card">
            <div className="merchant-payout-head">
              <span className="panel-eyebrow"><CircleDollarSign size={14} /> Upcoming payout</span>
              <span className="status-pill status-pill--pending-settlement"><span className="status-dot" /> Pending</span>
            </div>
            <strong className="merchant-payout-amount">{money(outstanding, 2)} <small>USDC</small></strong>
            <p>
              {outstandingCharges.length} confirmed charges are eligible for the next batch or an
              independent claim to {merchant.payoutAddress}.
            </p>
            <div className="merchant-payout-actions">
              <Link href="/settlement" className="btn btn-lime">
                <Layers3 size={15} /> Settlement Explorer
              </Link>
              <button type="button" className="btn btn-dark-ghost" onClick={claim} disabled={outstanding <= 0}>
                {claimed ? <Check size={15} /> : <ArrowDownRight size={15} />} {claimed ? "Claimed" : "Claim now"}
              </button>
            </div>
          </div>

          <div className="merchant-charge-card">
            <div className="merchant-panel-head">
              <div>
                <span className="panel-eyebrow"><CreditCard size={14} /> Charge request</span>
                <h3>Request a renewal charge</h3>
                <p>
                  Submit a signed charge against a customer payment code. The Soroban contract
                  enforces every rule and returns the real rejection reason.
                </p>
              </div>
            </div>
            <div className="merchant-charge-form">
              <label>
                <span>Payment code</span>
                <input
                  value={chargeCode}
                  onChange={(event) => setChargeCode(formatCodeInput(event.target.value))}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="••••  ••••  ••••  ••••"
                />
              </label>
              <div className="merchant-charge-row">
                <label>
                  <span>Amount (USDC)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={chargeAmount}
                    onChange={(event) => setChargeAmount(event.target.value)}
                  />
                </label>
                <label>
                  <span>Invoice ID</span>
                  <input
                    value={chargeInvoice}
                    onChange={(event) => setChargeInvoice(event.target.value)}
                  />
                </label>
              </div>
            </div>
            <div className="merchant-charge-actions">
              <button
                type="button"
                className="btn btn-lime"
                onClick={() => requestCharge()}
                disabled={chargeBusy || chargeCode.replace(/\D/g, "").length !== 16}
              >
                <CreditCard size={15} /> {chargeBusy ? "Submitting…" : "Request charge"}
              </button>
              <button
                type="button"
                className="btn btn-dark-ghost"
                onClick={() => requestCharge({ amount: overLimitAmount })}
                disabled={chargeBusy || chargeCode.replace(/\D/g, "").length !== 16}
              >
                Attempt {money(overLimitAmount, 2)} USDC
              </button>
            </div>
            {chargeResult && (
              <div className="merchant-charge-result">
                <ChargeResultCard result={chargeResult} merchantName={merchant.name} />
              </div>
            )}
          </div>

          <div className="merchant-auth-card">
            <div className="merchant-panel-head">
              <div>
                <span className="panel-eyebrow"><Users size={14} /> Customer authorizations</span>
                <h3>Recent mandates</h3>
              </div>
              <Link href="/settlement" className="circle-button circle-button--ghost" aria-label="View settlement explorer">
                <ArrowUpRight size={15} />
              </Link>
            </div>
            <div className="merchant-auth-list">
              {recentAuthorizations.length === 0 && (
                <p className="merchant-auth-empty">
                  No customer authorizations yet. A payment code creates the first billing
                  relationship.
                </p>
              )}
              {recentAuthorizations.map((mandate) => {
                const agent = mandate.agentId
                  ? state.agents.find((item) => item.id === mandate.agentId)
                  : undefined;
                return (
                  <div key={mandate.id} className="merchant-auth-row">
                    <span className="merchant-auth-avatar">
                      {mandate.agentId ? <Sparkles size={14} /> : live ? "C" : "AK"}
                    </span>
                    <div>
                      <strong>
                        {mandate.agentId
                          ? agent?.name ?? "AI agent"
                          : live
                            ? shortAddress(chain?.customerAddress ?? "Customer")
                            : "Anshika Khola"}
                      </strong>
                      <small>{mandate.description ?? mandate.id} · {money(mandate.maxAmount, 2)} USDC</small>
                    </div>
                    <StatusPill status={mandate.status} />
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </section>

      <section className="merchant-payments-panel" id="payments">
        <div className="merchant-panel-head">
          <div>
            <span className="panel-eyebrow"><ReceiptText size={14} /> Payment ledger</span>
            <h2>Recent charges</h2>
            <p>Each row is an individual charge transaction. Settled flags refer to payout batching, not the original charge.</p>
          </div>
          <span className="soft-chip">{merchantCharges.length} total events</span>
        </div>
        <div className="explorer-table-wrap">
          <table className="explorer-table merchant-payments-table">
            <thead>
              <tr>
                <th>Charge</th>
                <th>Customer</th>
                <th>Amount</th>
                <th>Result</th>
                <th>Invoice</th>
                <th>Settlement</th>
                <th>Recorded</th>
              </tr>
            </thead>
            <tbody>
              {merchantCharges.slice(0, 12).map((charge) => (
                <tr key={charge.id}>
                  <td><code>{shortHash(charge.id)}</code></td>
                  <td>{charge.customerId === "me" ? "Anshika Khola" : `Customer ${charge.customerId.replace("cust_", "#")}`}</td>
                  <td><strong>{money(charge.amount, 2)} USDC</strong></td>
                  <td>
                    <span className={`activity-result ${charge.status === "confirmed" ? "is-approved" : "is-declined"}`}>
                      {charge.status === "confirmed" ? "Confirmed" : "Declined"}
                    </span>
                  </td>
                  <td><code>{charge.invoiceId}</code></td>
                  <td>
                    {charge.status === "declined"
                      ? "—"
                      : charge.settled
                        ? `Batch ${charge.settlementBatch ?? "paid"}`
                        : "Outstanding"}
                  </td>
                  <td>{dateTime(charge.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="merchant-bottom-grid">
        <div className="merchant-mandates-panel">
          <div className="merchant-panel-head">
            <div>
              <span className="panel-eyebrow"><WalletCards size={14} /> Billing relationships</span>
              <h2>Active &amp; pending mandates</h2>
            </div>
            <Link href={`/checkout/${merchant.id}`} className="btn btn-dark-ghost btn-small">
              New checkout
            </Link>
          </div>
          <div className="merchant-mandate-list">
            {state.mandates
              .filter((mandate) => mandate.merchantId === merchant.id)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .slice(0, 6)
              .map((mandate) => (
                <div key={mandate.id} className="merchant-mandate-row">
                  <div>
                    <strong>{mandate.agentId ? "Kite agent mandate" : "Customer mandate"} · {mandate.intervalLabel}</strong>
                    <small>{mandate.description ?? mandate.id} · next {shortDate(mandate.nextCharge)}</small>
                  </div>
                  <code>{mandate.code.replace(/\d(?=\d{4})/g, "•")}</code>
                  <strong>{money(mandate.maxAmount, 2)} USDC</strong>
                  <StatusPill status={mandate.status} />
                </div>
              ))}
          </div>
        </div>

        <div className="merchant-settlement-prefs">
          <div className="merchant-panel-head">
            <div>
              <span className="panel-eyebrow"><Landmark size={14} /> Settlement preferences</span>
              <h2>Payout method</h2>
            </div>
          </div>
          <div className="merchant-settlement-options">
            <button type="button" data-active={settlementMode === "batch"} onClick={() => setSettlementMode("batch")}>
              <span className="checkout-radio"><i /></span>
              <span>
                <strong>Consolidated batch</strong>
                <small>Include eligible obligations in the next network batch.</small>
              </span>
              <Check size={15} />
            </button>
            <button type="button" data-active={settlementMode === "claim"} onClick={() => setSettlementMode("claim")}>
              <span className="checkout-radio"><i /></span>
              <span>
                <strong>Independent claim</strong>
                <small>Collect this merchant&apos;s entitlement directly at any time.</small>
              </span>
              <Check size={15} />
            </button>
          </div>
          <div className="merchant-payout-address">
            <span>Registered payout address</span>
            <code>{merchant.payoutAddress}</code>
            <small>USDC · Stellar testnet{live ? "" : " demonstration"}</small>
          </div>
          <div className="merchant-pref-note">
            <ShieldCheck size={15} />
            <span>{live ? "Only manual claims and batch settlement are exposed. Scheduled and threshold payouts are not enabled yet." : "Only manual claims and batch settlement are exposed in this demonstration. Scheduled and threshold payouts are not enabled yet."}</span>
          </div>
          <Link href="/developers" className="merchant-dev-link">
            Merchant API &amp; webhook health <ArrowUpRight size={14} />
          </Link>
        </div>
      </section>

      <div className="agent-console-footnote">
        <span><RefreshCw size={14} /> Revenue and payout figures derive from confirmed charge records {live ? "on Stellar testnet" : "in this browser ledger"}.</span>
        <Link href={`/checkout/${merchant.id}`}>Preview {merchant.name} checkout <ExternalLink size={13} /></Link>
      </div>
    </AppShell>
  );
}

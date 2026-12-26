"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Download,
  ExternalLink,
  Landmark,
  Layers3,
  RefreshCw,
  ShieldCheck,
  WalletCards,
} from "lucide-react";
import { AppShell, CONSUMER_NAV } from "./AppShell";
import { MerchantMark, StatusPill } from "./Brand";
import { useMandate } from "@/lib/store";
import { dateTime, money, shortHash } from "@/lib/format";
import type { Settlement } from "@/lib/types";

type ChargeFilter = "Outstanding" | "All confirmed" | "Settled";

interface AutomationRun {
  id: string;
  kind: string;
  status: string;
  detail: string;
  txHash?: string;
  batchNo?: string;
  startedAt: string;
  finishedAt: string;
}

interface AutomationStatus {
  enabled: boolean;
  intervalMinutes: number;
  lastRun: AutomationRun | null;
}

export function SettlementExplorerClient() {
  const { state, settleBatch, claimMerchant } = useMandate();
  const [filter, setFilter] = useState<ChargeFilter>("Outstanding");
  const [notice, setNotice] = useState("");
  const [exported, setExported] = useState(false);
  const [latest, setLatest] = useState<Settlement | null>(null);
  const [automation, setAutomation] = useState<AutomationStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/settlements/automation", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { automation?: AutomationStatus } | null) => {
        if (!cancelled && payload?.automation) setAutomation(payload.automation);
      })
      .catch(() => {
        // The manual settlement controls remain available without automation status.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const confirmedCharges = useMemo(
    () =>
      state.charges
        .filter((charge) => charge.status === "confirmed")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.charges],
  );
  const outstandingCharges = confirmedCharges.filter((charge) => !charge.settled);
  const settledCharges = confirmedCharges.filter((charge) => charge.settled);
  const visibleCharges =
    filter === "Outstanding"
      ? outstandingCharges
      : filter === "Settled"
        ? settledCharges
        : confirmedCharges;

  const merchantRows = state.merchants.map((merchant) => {
    const pending = outstandingCharges.filter((charge) => charge.merchantId === merchant.id);
    const settled = settledCharges.filter((charge) => charge.merchantId === merchant.id);
    return {
      merchant,
      pendingCount: pending.length,
      outstanding: pending.reduce((sum, charge) => sum + charge.amount, 0),
      settledCount: settled.length,
      settled: settled.reduce((sum, charge) => sum + charge.amount, 0),
    };
  });

  const totalOutstanding = outstandingCharges.reduce((sum, charge) => sum + charge.amount, 0);
  const participating = merchantRows.filter((row) => row.pendingCount > 0);
  const nextBatchNo = String(state.nextBatchNo).padStart(4, "0");
  const batches = [...state.settlements].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const totalSettled = state.settlements.reduce((sum, batch) => sum + batch.paid, 0);

  const contractEvents = useMemo(() => {
    const chargeEvents = state.charges.slice(0, 10).map((charge) => ({
      id: charge.id,
      at: charge.createdAt,
      kind: charge.status === "confirmed" ? "Charge confirmed" : "Charge declined",
      detail:
        charge.status === "confirmed"
          ? `${money(charge.amount, 2)} USDC · ${charge.invoiceId}`
          : charge.reason ?? "Rule rejected the request",
      tone: charge.status === "confirmed" ? "approved" : "declined",
      hash: charge.txHash,
    }));
    const settlementEvents = state.settlements.slice(0, 6).map((batch) => ({
      id: batch.id,
      at: batch.createdAt,
      kind: batch.kind === "claim" ? "Independent claim" : `Batch #${batch.batchNo} settled`,
      detail: `${money(batch.paid, 2)} USDC · ${batch.payouts.length} payout${batch.payouts.length === 1 ? "" : "s"}`,
      tone: "settled",
      hash: batch.txHash,
    }));
    return [...chargeEvents, ...settlementEvents]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 9);
  }, [state.charges, state.settlements]);

  const runBatch = async () => {
    try {
      const created = await settleBatch();
      if (!created) {
        setNotice("Nothing is currently due for batch settlement.");
        return;
      }
      setLatest(created);
      setNotice(`Batch #${created.batchNo} settled ${money(created.paid, 2)} USDC across ${created.payouts.length} merchant payout${created.payouts.length === 1 ? "" : "s"}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Batch settlement failed.");
    }
  };

  const runClaim = async (merchantId: string, merchantName: string) => {
    try {
      const created = await claimMerchant(merchantId);
      if (!created) {
        setNotice(`${merchantName} has no unsettled balance to claim.`);
        return;
      }
      setLatest(created);
      setNotice(`${merchantName} independently claimed ${money(created.paid, 2)} USDC in settlement ${created.batchNo}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Merchant claim failed.");
    }
  };

  const downloadCsv = () => {
    const rows = [
      ["MANDATE settlement explorer"],
      ["Batch", "Kind", "Created", "Charges", "Merchants", "Gross USDC", "Paid USDC", "Status", "Tx hash"],
      ...batches.map((batch) => [
        batch.batchNo,
        batch.kind,
        batch.createdAt,
        batch.chargeIds.length,
        batch.merchantIds.length,
        batch.gross.toFixed(2),
        batch.paid.toFixed(2),
        batch.status,
        batch.txHash,
      ]),
      [],
      ["Outstanding charge obligations"],
      ["Charge ID", "Merchant", "Amount USDC", "Invoice", "Tx hash", "Created"],
      ...outstandingCharges.map((charge) => [
        charge.id,
        state.merchants.find((merchant) => merchant.id === charge.merchantId)?.name ?? charge.merchantId,
        charge.amount.toFixed(2),
        charge.invoiceId,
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
    anchor.download = "mandate-settlement-explorer.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    setExported(true);
    window.setTimeout(() => setExported(false), 1800);
  };

  return (
    <AppShell navItems={CONSUMER_NAV} profileName="Public explorer" profileMeta="Stellar testnet · Read only">
      <section className="page-head explorer-head">
        <div>
          <span className="page-kicker"><i className="online-dot" /> Public settlement ledger</span>
          <h1>Settlement Explorer</h1>
          <p>
            Confirmed customer charges become merchant entitlements. Inspect every obligation,
            consolidate eligible balances manually, let the scheduled Convex settlement run every
            15 minutes, or let a merchant claim independently.
          </p>
        </div>
        <div className="page-head-actions">
          <button type="button" className="btn btn-dark-ghost" onClick={downloadCsv}>
            <Download size={16} /> {exported ? "Exported" : "Export CSV"}
          </button>
          <button type="button" className="btn btn-lime" onClick={runBatch} disabled={outstandingCharges.length === 0}>
            <Layers3 size={16} /> Settle {outstandingCharges.length} obligations
          </button>
        </div>
      </section>

      {notice && (
        <div className="explorer-notice" role="status">
          <CheckCircle2 size={17} />
          <span>{notice}</span>
          {latest && (
            <Link href={`/settlement/${latest.batchNo}`}>
              Open batch #{latest.batchNo} <ArrowRight size={14} />
            </Link>
          )}
          <button type="button" className="icon-close" onClick={() => setNotice("")} aria-label="Dismiss notice">
            ×
          </button>
        </div>
      )}

      <section className="explorer-metrics">
        <div className="explorer-metric explorer-metric--cream">
          <span>Outstanding obligations</span>
          <strong>{money(totalOutstanding, 2)} <small>USDC</small></strong>
          <footer>
            <span>{outstandingCharges.length} confirmed charges</span>
            <span>Awaiting payout</span>
          </footer>
        </div>
        <div className="explorer-metric explorer-metric--black">
          <span>Next settlement batch</span>
          <strong>#{nextBatchNo}</strong>
          <footer>
            <span>{participating.length} eligible merchants</span>
            <span>1 payout transaction</span>
          </footer>
        </div>
        <div className="explorer-metric explorer-metric--moss">
          <span>Settled to date</span>
          <strong>{money(totalSettled, 2)} <small>USDC</small></strong>
          <footer>
            <span>{batches.length} statements</span>
            <span>{money(state.settlements.reduce((sum, batch) => sum + batch.chargeIds.length, 0), 0)} linked charges</span>
          </footer>
        </div>
      </section>

      <div className="explorer-automation-strip" role="status">
        <span className={`explorer-automation-dot ${automation?.enabled ? "is-on" : ""}`} />
        <strong>Automated settlement</strong>
        <span>
          {automation
            ? automation.enabled
              ? `Scheduled every ${automation.intervalMinutes} minutes by Convex.`
              : "Scheduled settlement is disabled on this deployment; manual batches remain active."
            : "Checking scheduled settlement status…"}
        </span>
        {automation?.lastRun && (
          <span className="explorer-automation-last">
            Last run {dateTime(automation.lastRun.finishedAt)} · {automation.lastRun.status}
            {automation.lastRun.batchNo ? ` · batch #${automation.lastRun.batchNo}` : ""}
            {automation.lastRun.txHash ? ` · ${shortHash(automation.lastRun.txHash)}` : ""}
          </span>
        )}
      </div>

      <section className="explorer-main-grid">
        <div className="explorer-balances-panel">
          <div className="explorer-panel-head">
            <div>
              <span className="panel-eyebrow"><WalletCards size={14} /> Live merchant obligations</span>
              <h2>Outstanding balances</h2>
            </div>
            <span className="soft-chip"><ShieldCheck size={14} /> Reconciled · 0 drift</span>
          </div>

          <div className="explorer-balance-list">
            {merchantRows.map((row) => {
              const share = totalOutstanding > 0 ? Math.round((row.outstanding / totalOutstanding) * 100) : 0;
              return (
                <article key={row.merchant.id} className="explorer-balance-row">
                  <div className="explorer-balance-identity">
                    <MerchantMark merchantId={row.merchant.id} size="md" />
                    <div>
                      <strong>{row.merchant.name}</strong>
                      <small>{row.merchant.payoutAddress}</small>
                    </div>
                  </div>
                  <div className="explorer-balance-bar-wrap">
                    <div className="explorer-balance-bar">
                      <span style={{ width: `${share}%` }} />
                    </div>
                    <small>{row.pendingCount} payments · {share}% of open obligations</small>
                  </div>
                  <div className="explorer-balance-figure">
                    <span>Outstanding</span>
                    <strong>{money(row.outstanding, 2)} <small>USDC</small></strong>
                  </div>
                  <div className="explorer-balance-settled">
                    <span>Settled</span>
                    <strong>{money(row.settled, 2)} USDC</strong>
                  </div>
                  <button
                    type="button"
                    className="btn btn-dark-ghost btn-small"
                    onClick={() => runClaim(row.merchant.id, row.merchant.name)}
                    disabled={row.outstanding <= 0}
                  >
                    Claim <ArrowUpRight size={14} />
                  </button>
                </article>
              );
            })}
          </div>

          <div className="explorer-batch-preview">
            <div className="explorer-batch-preview-copy">
              <span className="panel-eyebrow"><Layers3 size={14} /> Batch preview #{nextBatchNo}</span>
              <h3>
                {outstandingCharges.length} charge transactions consolidate into{" "}
                {participating.length === 1 ? "1 merchant payout" : `${participating.length} merchant payouts`}.
              </h3>
              <p>
                All obligations are already confirmed. Creating the batch marks each linked charge as
                settled and distributes one Stellar settlement transaction across the participating
                merchant payout addresses.
              </p>
            </div>
            <dl className="explorer-batch-figures">
              <div><dt>Confirmed charges</dt><dd>{outstandingCharges.length}</dd></div>
              <div><dt>Participating merchants</dt><dd>{participating.length}</dd></div>
              <div><dt>Gross value</dt><dd>{money(totalOutstanding, 2)} USDC</dd></div>
              <div><dt>Adjustments</dt><dd>0.00 USDC</dd></div>
              <div><dt>Merchant payouts</dt><dd>{participating.length}</dd></div>
              <div><dt>Paid value</dt><dd>{money(totalOutstanding, 2)} USDC</dd></div>
            </dl>
            <button type="button" className="btn btn-lime" onClick={runBatch} disabled={outstandingCharges.length === 0}>
              <Layers3 size={16} /> Create settlement batch #{nextBatchNo}
            </button>
          </div>
        </div>

        <aside className="explorer-side">
          <div className="explorer-distinction-card">
            <span className="panel-eyebrow"><CircleDollarSign size={14} /> Transaction model</span>
            <h3>Charges and payouts are different events.</h3>
            <div className="explorer-flow-step">
              <span className="explorer-flow-icon"><CircleDollarSign size={16} /></span>
              <div>
                <strong>Charge transaction</strong>
                <p>Debits the customer vault and credits one merchant entitlement. Each invoice can confirm once.</p>
              </div>
            </div>
            <span className="explorer-flow-connector" aria-hidden="true" />
            <div className="explorer-flow-step">
              <span className="explorer-flow-icon explorer-flow-icon--lime"><Layers3 size={16} /></span>
              <div>
                <strong>Payout transaction</strong>
                <p>Moves consolidated merchant entitlements to registered settlement addresses. One batch can contain many payouts.</p>
              </div>
            </div>
            <div className="explorer-invariant">
              <span>V = C + M + F + R</span>
              <small>No amount belongs to two buckets</small>
            </div>
          </div>

          <div className="explorer-rules-card">
            <span className="panel-eyebrow"><Landmark size={14} /> Settlement policy</span>
            <h3>Batch or independent claim</h3>
            <ul>
              <li><Check size={14} /> Only confirmed charges are eligible</li>
              <li><Check size={14} /> Registered payout address receives funds</li>
              <li><Check size={14} /> Failed payouts remain visible and retryable</li>
              <li><Check size={14} /> Public records never expose customer billing refs</li>
            </ul>
            <div className="explorer-address-list">
              {state.merchants.map((merchant) => (
                <div key={merchant.id}>
                  <span>{merchant.name}</span>
                  <code>{merchant.payoutAddress}</code>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </section>

      <section className="explorer-obligations-panel">
        <div className="explorer-panel-head">
          <div>
            <span className="panel-eyebrow"><Clock3 size={14} /> Charge transaction references</span>
            <h2>Confirmed charge obligations</h2>
          </div>
          <div className="filter-pills">
            {(["Outstanding", "All confirmed", "Settled"] as ChargeFilter[]).map((item) => (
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
        </div>

        <div className="explorer-table-wrap">
          <table className="explorer-table">
            <thead>
              <tr>
                <th>Charge reference</th>
                <th>Merchant</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Invoice</th>
                <th>Transaction hash</th>
                <th>Recorded</th>
              </tr>
            </thead>
            <tbody>
              {visibleCharges.slice(0, 18).map((charge) => {
                const merchant = state.merchants.find((item) => item.id === charge.merchantId);
                return (
                  <tr key={charge.id}>
                    <td><code>{charge.id}</code></td>
                    <td>
                      <span className="explorer-merchant-cell">
                        <MerchantMark merchantId={charge.merchantId} size="sm" />
                        {merchant?.name ?? charge.merchantId}
                      </span>
                    </td>
                    <td><strong>{money(charge.amount, 2)} USDC</strong></td>
                    <td>
                      <span className={`activity-result ${charge.settled ? "is-settled" : "is-pending"}`}>
                        {charge.settled ? "Settled" : "Obligation open"}
                      </span>
                    </td>
                    <td><code>{charge.invoiceId}</code></td>
                    <td><code title={charge.txHash}>{shortHash(charge.txHash)}</code></td>
                    <td>{dateTime(charge.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {visibleCharges.length === 0 && (
            <div className="explorer-empty">
              <CheckCircle2 size={24} />
              <strong>No obligations in this view.</strong>
              <span>Create a charge at merchant checkout to add a new obligation.</span>
              <Link href="/checkout/reel" className="btn btn-lime btn-small">Open checkout</Link>
            </div>
          )}
          {visibleCharges.length > 18 && (
            <div className="explorer-table-foot">
              Showing 18 of {visibleCharges.length} confirmed charges. Export CSV for the full list.
            </div>
          )}
        </div>
      </section>

      <section className="explorer-bottom-grid">
        <div className="explorer-history-panel">
          <div className="explorer-panel-head">
            <div>
              <span className="panel-eyebrow"><Layers3 size={14} /> Settlement statements</span>
              <h2>Batch history</h2>
            </div>
            <span className="soft-chip">{batches.length} records</span>
          </div>
          <div className="explorer-table-wrap">
            <table className="explorer-table explorer-table--batches">
              <thead>
                <tr>
                  <th>Batch</th>
                  <th>Type</th>
                  <th>Charges</th>
                  <th>Gross</th>
                  <th>Payout tx</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {batches.map((batch) => (
                  <tr key={batch.id}>
                    <td>
                      <strong>#{batch.batchNo}</strong>
                      <small>{dateTime(batch.createdAt)}</small>
                    </td>
                    <td>{batch.kind === "claim" ? "Independent claim" : "Batch settlement"}</td>
                    <td>{batch.chargeIds.length}</td>
                    <td><strong>{money(batch.gross, 2)} USDC</strong></td>
                    <td><code title={batch.txHash}>{shortHash(batch.txHash)}</code></td>
                    <td><StatusPill status={batch.status} /></td>
                    <td>
                      <Link href={`/settlement/${batch.batchNo}`} className="circle-button circle-button--ghost" aria-label={`Open batch ${batch.batchNo}`}>
                        <ArrowUpRight size={15} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="explorer-events-panel">
          <div className="explorer-panel-head">
            <div>
              <span className="panel-eyebrow"><RefreshCw size={14} /> Contract event history</span>
              <h2>Recent events</h2>
            </div>
          </div>
          <div className="explorer-events-list">
            {contractEvents.map((event) => (
              <div key={`${event.id}-${event.at}`} className="explorer-event">
                <span className={`explorer-event-dot explorer-event-dot--${event.tone}`} />
                <div>
                  <strong>{event.kind}</strong>
                  <small>{event.detail}</small>
                </div>
                <code>{shortHash(event.hash)}</code>
              </div>
            ))}
          </div>
          <Link href="/docs#contracts" className="explorer-doc-link">
            Read contract notes <ExternalLink size={13} />
          </Link>
        </div>
      </section>
    </AppShell>
  );
}

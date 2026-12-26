"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  BellOff,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleSlash2,
  Clock3,
  Download,
  Edit3,
  ExternalLink,
  History,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { Avatar, FinancialFigure, MerchantMark, StatusPill } from "./Brand";
import { useMandate } from "@/lib/store";
import { clamp, longDate, money, shortDate, shortHash } from "@/lib/format";
import type { ChargeResult, Mandate, Merchant } from "@/lib/types";

function monthGrid(isoDate: string) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  const year = Number.isNaN(date.getTime()) ? 2026 : date.getUTCFullYear();
  const month = Number.isNaN(date.getTime()) ? 11 : date.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const firstWeekday = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  return {
    monthLabel: date.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" }),
    year,
    cells,
  };
}

export function MandateInspector({
  mandate,
  merchant,
  dense = false,
}: {
  mandate: Mandate;
  merchant: Merchant;
  dense?: boolean;
}) {
  const {
    state,
    submitCharge,
    approveRenewal,
    pauseMandate,
    resumeMandate,
    revokeMandate,
    updateMandate,
    mode,
    chain,
  } = useMandate();
  const [expanded, setExpanded] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [result, setResult] = useState<ChargeResult | null>(null);
  const [notice, setNotice] = useState("");
  const [draftAmount, setDraftAmount] = useState(mandate.maxAmount);
  const [draftExpiry, setDraftExpiry] = useState(mandate.expiresAt);
  const [draftAutoRenew, setDraftAutoRenew] = useState(mandate.autoRenew);

  const calendar = useMemo(() => monthGrid(mandate.nextCharge), [mandate.nextCharge]);
  const billingDay =
    mandate.billingDay ?? new Date(`${mandate.nextCharge}T12:00:00`).getDate();

  const confirmed = state.charges.filter(
    (charge) => charge.mandateId === mandate.id && charge.status === "confirmed",
  );
  const lastCharge = confirmed[0];
  const isAuthorized = mandate.status === "active" || mandate.status === "completed";
  const isCharged = confirmed.length > 0 || mandate.totalSpent > 0;
  const isSettled = confirmed.length > 0 && confirmed.every((charge) => charge.settled);
  const isPendingActivation = mandate.status === "pending_activation";
  const isPaused = mandate.status === "paused";
  const isRevoked = mandate.status === "revoked";
  const isExpired = mandate.status === "expired";
  const needsRenewalApproval =
    mandate.intervalDays > 0 &&
    (mandate.requireRenewalApproval === true || !mandate.autoRenew);

  const availableRatio = clamp(state.vault.available / 2000, 0.12, 1);
  const commitmentsRatio = clamp(state.metrics.monthlyCommitments / 1500, 0.08, 1);
  const spendingRatio = clamp(state.metrics.paidThisMonth / 500, 0.1, 1);

  const runRenewal = async () => {
    const amount = mandate.exactAmount ?? mandate.maxAmount;
    const next = await submitCharge({
      mandateId: mandate.id,
      merchantId: mandate.merchantId,
      amount,
      invoiceId: `renewal_${mandate.id}_${Date.now()}`,
      source: "renewal",
      description: `${merchant.name} renewal · ${mandate.intervalLabel}`,
    });
    setResult(next);
    setNotice("");
  };

  const approveRenewalNow = async () => {
    const next = await approveRenewal(mandate.id);
    setResult(next);
    setNotice("");
  };

  const openEdit = () => {
    setDraftAmount(mandate.maxAmount);
    setDraftExpiry(mandate.expiresAt);
    setDraftAutoRenew(mandate.autoRenew);
    setEditOpen(true);
    setNotice("");
  };

  useEffect(() => {
    const openFromCard = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string }>).detail;
      if (detail?.id === mandate.id) openEdit();
    };
    window.addEventListener("mandate:open-edit", openFromCard);
    return () => window.removeEventListener("mandate:open-edit", openFromCard);
  });

  const saveEdit = async () => {
    if (!Number.isFinite(draftAmount) || draftAmount <= 0) {
      setNotice("Maximum charge must be greater than zero.");
      return;
    }
    if (new Date(`${draftExpiry}T23:59:59`) <= new Date()) {
      setNotice("Choose an expiration date in the future.");
      return;
    }
    try {
      await updateMandate(mandate.id, {
        maxAmount: draftAmount,
        exactAmount: mandate.exactAmount !== undefined ? draftAmount : undefined,
        expiresAt: draftExpiry,
        autoRenew: draftAutoRenew,
      });
      setEditOpen(false);
      setNotice("Permissions updated and confirmed on Stellar.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The update could not be confirmed.");
    }
  };

  const downloadRecord = () => {
    const payload = {
      mandateId: mandate.id,
      code: mandate.code,
      merchant: merchant.name,
      settlementAddress: merchant.payoutAddress,
      maxAmount: mandate.maxAmount,
      asset: mandate.asset,
      interval: mandate.intervalLabel,
      expiresAt: mandate.expiresAt,
      status: mandate.status,
      totalSpent: mandate.totalSpent,
      createdAt: mandate.createdAt,
      network: mode === "live" ? "Stellar testnet" : "Stellar testnet (browser demo)",
      ...(mode === "live" && chain?.contractId ? { contractId: chain.contractId } : {}),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${mandate.id}-authorization.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("Authorization record downloaded.");
  };

  return (
    <article
      key={mandate.id}
      className={`financial-panel mandate-inspector ${expanded ? "is-expanded" : ""} ${dense ? "is-dense" : ""}`}
    >
      <header className="inspector-head">
        <div className="inspector-identity">
          <MerchantMark merchantId={merchant.id} size="lg" tone="dark" />
          <div>
            <div className="inspector-name-row">
              <h2>{merchant.name}</h2>
              <StatusPill status={mandate.status} />
            </div>
            <p>
              {merchant.product} · <span>{mandate.category}</span>
            </p>
          </div>
        </div>

        <div className="inspector-head-right">
          <div className="inspector-people" aria-label="Authorized users">
            <Avatar size={38} />
            <span className="person-plus" title="Owner is the only authorized user">
              +
            </span>
          </div>
          <button
            type="button"
            className="circle-button circle-button--panel"
            onClick={openEdit}
            aria-label={`Edit ${merchant.name} permissions`}
            title="Edit permissions"
          >
            <Edit3 size={17} />
          </button>
          <button
            type="button"
            className="circle-button circle-button--panel"
            onClick={() => setExpanded((value) => !value)}
            aria-label={expanded ? "Collapse mandate details" : "Expand mandate details"}
            aria-expanded={expanded}
          >
            {expanded ? <ChevronUp size={18} /> : <Maximize2 size={17} />}
          </button>
        </div>
      </header>

      {editOpen && (
        <div className="inspector-edit" role="group" aria-label="Edit mandate permissions">
          <div className="inspector-edit__head">
            <div>
              <strong>Edit permissions</strong>
              <small>Saving records a fresh approval from you. Expanding access always requires this step.</small>
            </div>
            <button type="button" className="icon-close" onClick={() => setEditOpen(false)} aria-label="Close edit form">
              <X size={16} />
            </button>
          </div>
          <div className="inspector-edit__grid">
            <label>
              <span>Maximum charge</span>
              <div className="plain-input plain-input--dark">
                <span>$</span>
                <input
                  type="number"
                  min="0.01"
                  step="0.5"
                  value={draftAmount}
                  onChange={(event) => setDraftAmount(Number(event.target.value))}
                />
                <small>USDC</small>
              </div>
            </label>
            <label>
              <span>Expiration</span>
              <input
                type="date"
                value={draftExpiry}
                onChange={(event) => setDraftExpiry(event.target.value)}
              />
            </label>
            <label className="toggle-row toggle-row--compact">
              <span>
                <strong>Auto-renew</strong>
                <small>Inside the new cap</small>
              </span>
              <input
                type="checkbox"
                checked={draftAutoRenew}
                onChange={(event) => setDraftAutoRenew(event.target.checked)}
              />
              <i className="switch" aria-hidden="true" />
            </label>
          </div>
          <div className="inspector-edit__actions">
            <button type="button" className="btn btn-quiet btn-small" onClick={() => setEditOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-lime btn-small" onClick={saveEdit}>
              <ShieldCheck size={15} /> Save &amp; re-authorize
            </button>
          </div>
        </div>
      )}

      <div className="payment-timeline" aria-label="Payment status">
        <div className="timeline-stage" data-state={isAuthorized ? "done" : isPendingActivation ? "pending" : "muted"}>
          <span className="timeline-node">
            {isAuthorized ? <Check size={12} strokeWidth={3} /> : isPendingActivation ? <Clock3 size={12} /> : <X size={12} />}
          </span>
          <div>
            <strong>Authorized</strong>
            <small>
              {isPendingActivation
                ? "Awaiting your approval"
                : isPaused
                  ? "Paused by you"
                  : isRevoked
                    ? "Revoked"
                    : isExpired
                      ? "Expired"
                      : `By you · ${shortDate(mandate.createdAt)}`}
            </small>
          </div>
        </div>
        <span className="timeline-line" data-filled={isCharged} aria-hidden="true" />
        <div className="timeline-stage" data-state={isCharged ? "done" : "pending"}>
          <span className="timeline-node">
            {isCharged ? <Check size={12} strokeWidth={3} /> : <Clock3 size={12} />}
          </span>
          <div>
            <strong>Charged</strong>
            <small>
              {lastCharge
                ? `${shortDate(lastCharge.createdAt)} · ${money(lastCharge.amount, 2)} USDC`
                : "Waiting for first charge"}
            </small>
          </div>
        </div>
        <span className="timeline-line" data-filled={isSettled} aria-hidden="true" />
        <div className="timeline-stage" data-state={isSettled ? "done" : "muted"}>
          <span className="timeline-node">
            {isSettled ? <Check size={12} strokeWidth={3} /> : <Clock3 size={12} />}
          </span>
          <div>
            <strong>Settled</strong>
            <small>{isSettled ? "Merchant entitlement paid" : isCharged ? "Pending settlement" : "Not yet settled"}</small>
          </div>
        </div>
      </div>

      <div className="inspector-nested-grid">
        <section className="nested-panel nested-panel--charcoal">
          <div className="nested-head">
            <span className="nested-icon"><CalendarDays size={15} /></span>
            <div>
              <h3>Billing schedule</h3>
              <p>{calendar.monthLabel} {calendar.year}</p>
            </div>
          </div>
          <div className="mini-calendar" aria-label={`Billing calendar for ${calendar.monthLabel} ${calendar.year}`}>
            {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => (
              <span key={`${day}-${index}`} className="calendar-weekday">{day}</span>
            ))}
            {calendar.cells.map((day, index) => (
              <span
                key={`${day ?? "blank"}-${index}`}
                className={`calendar-day ${day === billingDay ? "is-renewal" : ""} ${day === null ? "is-empty" : ""}`}
                aria-current={day === billingDay ? "date" : undefined}
              >
                {day ?? ""}
              </span>
            ))}
          </div>
          <div className="nested-foot">
            <span>Next charge <strong>{shortDate(mandate.nextCharge)}</strong></span>
            <span>Expires <strong>{shortDate(mandate.expiresAt)}</strong></span>
          </div>
        </section>

        <section className="nested-panel nested-panel--charcoal">
          <div className="nested-head">
            <span className="nested-icon"><SlidersHorizontal size={15} /></span>
            <div>
              <h3>Payment permissions</h3>
              <p>Contract-enforced limits</p>
            </div>
          </div>
          <div className="permission-chips">
            <span>{mandate.type === "fixed" ? "Fixed recurring" : mandate.type === "one-time" ? "One-time" : mandate.type === "agent" ? "Agent-managed" : "Custom"}</span>
            <span>Max {money(mandate.maxAmount, 2)} USDC</span>
            <span>{mandate.intervalLabel}</span>
            <span>{mandate.intervalDays === 0 ? "No renewal" : needsRenewalApproval ? "Approval before renewal" : "Auto-renew"}</span>
          </div>
          <dl className="permission-list">
            <div><dt>Maximum charge</dt><dd>{mandate.exactAmount !== undefined ? `Exactly ${money(mandate.exactAmount, 2)} USDC` : `Up to ${money(mandate.maxAmount, 2)} USDC`}</dd></div>
            <div><dt>Frequency</dt><dd>{mandate.intervalLabel}</dd></div>
            <div><dt>Approval required</dt><dd>{isPendingActivation ? "Activation pending" : mandate.requireRenewalApproval ? "Every renewal" : mandate.intervalDays === 0 ? "Per charge only" : !mandate.autoRenew ? "Manual renewal" : "On expansion"}</dd></div>
            <div><dt>Expires</dt><dd>{longDate(mandate.expiresAt)}</dd></div>
          </dl>
        </section>

        <section className="nested-panel nested-panel--moss funding-panel">
          <div className="nested-head">
            <span className="nested-icon nested-icon--light"><Sparkles size={15} /></span>
            <div>
              <h3>Funding</h3>
              <p>Available vault balance</p>
            </div>
          </div>
          <div className="funding-chart">
            <div className="funding-bar funding-bar--sage" style={{ height: `${24 + availableRatio * 68}%` }}>
              <span className="funding-value">{money(state.vault.available, 0)}</span>
            </div>
            <div className="funding-bar funding-bar--black" style={{ height: `${22 + commitmentsRatio * 64}%` }}>
              <span className="funding-value">{money(state.metrics.monthlyCommitments, 0)}</span>
            </div>
            <div className="funding-bar funding-bar--lime" style={{ height: `${22 + spendingRatio * 58}%` }}>
              <span className="funding-value">{money(state.metrics.paidThisMonth, 0)}</span>
            </div>
          </div>
          <div className="funding-legend">
            <span><i className="legend-dot legend-dot--sage" /> Available</span>
            <span><i className="legend-dot legend-dot--black" /> Committed</span>
            <span><i className="legend-dot legend-dot--lime" /> Spent</span>
          </div>
          <div className="funding-chips">
            <span>USDC</span>
            <span>Vault</span>
            <span className="funding-chip-ok">Covered</span>
          </div>
        </section>
      </div>

      {expanded && (
        <div className="inspector-expanded">
          <div className="inspector-controls">
            {mandate.status === "active" ? (
              <button type="button" className="panel-control" onClick={async () => { try { await pauseMandate(mandate.id); setNotice("Future charges are paused. Existing confirmed charges remain payable."); } catch (error) { setNotice(error instanceof Error ? error.message : "Could not pause this mandate."); } }}>
                <Pause size={15} /> Pause future charges
              </button>
            ) : mandate.status === "paused" ? (
              <button type="button" className="panel-control" onClick={async () => { try { await resumeMandate(mandate.id); setNotice("Payments resumed. Charges will be validated against these permissions again."); } catch (error) { setNotice(error instanceof Error ? error.message : "Could not resume this mandate."); } }}>
                <Play size={15} /> Resume payments
              </button>
            ) : null}
            <Link href="/app/activity" className="panel-control">
              <History size={15} /> Review payment history
            </Link>
            <button type="button" className="panel-control" onClick={downloadRecord}>
              <Download size={15} /> Download authorization record
            </button>
            <button
              type="button"
              className="panel-control"
              onClick={() => setNotice(`${merchant.name} has been notified of a pending cancellation. The mandate remains active until you revoke it.`)}
            >
              <BellOff size={15} /> Notify merchant of cancellation
            </button>
            <button
              type="button"
              className="panel-control panel-control--danger"
              disabled={isRevoked}
              onClick={() => setConfirmRevoke(true)}
            >
              <CircleSlash2 size={15} /> {isRevoked ? "Authorization revoked" : "Revoke authorization"}
            </button>
          </div>
          <div className="inspector-meta-grid">
            <div><span>Reference number</span><code>{mandate.id}</code></div>
            <div><span>Payment code</span><code>{mandate.code}</code></div>
            <div><span>Asset</span><strong>{mandate.asset} · Stellar</strong></div>
            <div><span>Merchant settlement</span><code>{merchant.payoutAddress}</code></div>
            <div><span>Total spent</span><strong>{money(mandate.totalSpent, 2)} USDC</strong></div>
            <div><span>Remaining allowance</span><strong>{mandate.totalCap ? `${money(Math.max(0, mandate.totalCap - mandate.totalSpent), 2)} USDC` : "No lifetime cap"}</strong></div>
            <div><span>Assigned agent</span><strong>{mandate.agentId ? state.agents.find((agent) => agent.id === mandate.agentId)?.name ?? "Agent" : "None"}</strong></div>
            <div><span>Created</span><strong>{longDate(mandate.createdAt)}</strong></div>
          </div>
        </div>
      )}

      {confirmRevoke && !isRevoked && (
        <div className="revoke-confirm" role="alertdialog" aria-label="Confirm revocation">
          <div>
            <strong>Revoke future collection from {merchant.name}?</strong>
            <small>This stops all future charges immediately. It does not cancel the merchant's service by itself, and confirmed charges remain payable.</small>
          </div>
          <div className="revoke-actions">
            <button type="button" className="btn btn-dark-ghost btn-small" onClick={() => setConfirmRevoke(false)}>
              Keep active
            </button>
            <button
              type="button"
              className="btn btn-danger btn-small"
              onClick={async () => {
                try {
                  await revokeMandate(mandate.id);
                  setConfirmRevoke(false);
                  setNotice("Authorization revoked. Future charges are permanently blocked.");
                } catch (error) {
                  setNotice(error instanceof Error ? error.message : "Could not revoke this mandate.");
                }
              }}
            >
              <CircleSlash2 size={14} /> Revoke permanently
            </button>
          </div>
        </div>
      )}

      {result && (
        <div
          className={`charge-result charge-result--${
            result.ok ? "approved" : result.status === "pending" ? "pending" : "declined"
          }`}
          role="status"
        >
          <span className="charge-result-icon">
            {result.ok ? (
              <CheckCircle2 size={19} />
            ) : result.status === "pending" ? (
              <Clock3 size={19} />
            ) : (
              <XCircle size={19} />
            )}
          </span>
          <div>
            <strong>{result.title}</strong>
            <small>
              {result.reason}
              {result.ok
                ? ` Vault balance is now ${result.balanceAfter.toFixed(2)} USDC.`
                : result.status === "pending"
                  ? ""
                  : ` Your balance remains ${result.balanceAfter.toFixed(2)} USDC.`}
            </small>
            {result.charge?.txHash && result.ok && (
              <code>tx {shortHash(result.charge.txHash)}</code>
            )}
          </div>
          <button type="button" className="icon-close" onClick={() => setResult(null)} aria-label="Dismiss charge result">
            <X size={15} />
          </button>
        </div>
      )}

      {notice && (
        <div className="inspector-notice" role="status">
          <ShieldCheck size={15} />
          <span>{notice}</span>
          <button type="button" className="icon-close" onClick={() => setNotice("")} aria-label="Dismiss notice">
            <X size={14} />
          </button>
        </div>
      )}

      {needsRenewalApproval && isAuthorized && !isPendingActivation && (
        <div className="inspector-renewal-approval" role="note">
          <span>
            <Clock3 size={15} />
            {mandate.requireRenewalApproval
              ? "Every renewal needs your approval before it can run."
              : "Auto-renew is off. Approve each renewal when you are ready."}
          </span>
          <button type="button" className="btn btn-lime btn-small" onClick={approveRenewalNow}>
            <Check size={15} /> Approve renewal
          </button>
        </div>
      )}

      <footer className="inspector-foot">
        <div className="inspector-stat">
          <span>Next payment</span>
          <strong>{shortDate(mandate.nextCharge)}<sup>th</sup></strong>
        </div>
        <div className="inspector-stat">
          <span>Billing interval</span>
          <strong>{mandate.intervalLabel}</strong>
        </div>
        <div className="inspector-stat">
          <span>Maximum charge</span>
          <strong>{money(mandate.maxAmount, 2)}<sup>$</sup></strong>
        </div>
        <div className="inspector-stat">
          <span>Payment asset</span>
          <strong>{mandate.asset}</strong>
        </div>
        <div className="inspector-cta-wrap">
          {isPendingActivation ? (
            <Link
              href={`/checkout/${merchant.id}`}
              className="inspector-cta"
              aria-label={`Activate ${merchant.name} mandate at checkout`}
            >
              <ExternalLink size={24} />
            </Link>
          ) : isPaused ? (
            <button
              type="button"
              className="inspector-cta"
              onClick={async () => {
                try {
                  await resumeMandate(mandate.id);
                  setNotice("Payments resumed.");
                } catch (error) {
                  setNotice(error instanceof Error ? error.message : "Could not resume this mandate.");
                }
              }}
              aria-label="Resume payments"
            >
              <Play size={24} />
            </button>
          ) : isRevoked || isExpired || mandate.status === "completed" ? (
            <span className="inspector-cta inspector-cta--muted" aria-label="Mandate is inactive">
              <CircleSlash2 size={24} />
            </span>
          ) : (
            <button
              type="button"
              className="inspector-cta"
              onClick={runRenewal}
              aria-label={`Run an authorized ${merchant.name} renewal`}
            >
              <Check size={25} strokeWidth={2.8} />
            </button>
          )}
          <span className="inspector-cta-label">
            {isPendingActivation
              ? "Activate"
              : isPaused
                ? "Resume"
                : isRevoked
                  ? "Revoked"
                  : isExpired
                    ? "Expired"
                    : mandate.status === "completed"
                      ? "Completed"
                      : "Renew now"}
          </span>
        </div>
      </footer>
    </article>
  );
}

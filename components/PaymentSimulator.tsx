"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  Check,
  CheckCircle2,
  CircleSlash2,
  Copy,
  CreditCard,
  LockKeyhole,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { MerchantMark } from "./Brand";
import { MERCHANTS, demoHash } from "@/lib/data";
import { money } from "@/lib/format";

type AttemptKind =
  | "authorized"
  | "overlimit"
  | "duplicate"
  | "unauthorized"
  | "revoked";

type Outcome = {
  kind: AttemptKind | "idle";
  status: "approved" | "declined" | "duplicate" | "idle";
  title: string;
  reason: string;
  amount: number;
  merchantName: string;
  txHash?: string;
};

type LogEntry = {
  id: string;
  label: string;
  amount: number;
  status: "approved" | "declined" | "duplicate";
  reason: string;
};

const FREQUENCIES = ["Monthly", "Quarterly", "Yearly"] as const;
const EXPIRIES = ["December 2027", "December 2030", "December 2036"] as const;

function codeFor(parts: (string | number | boolean)[]) {
  const hash = demoHash(parts.join("|"), 32);
  let digits = "";
  for (let i = 0; i < hash.length; i += 1) {
    digits += String(Number.parseInt(hash[i], 16) % 10);
  }
  return digits.slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

export function PaymentSimulator() {
  const [merchantId, setMerchantId] = useState("reel");
  const [maxAmount, setMaxAmount] = useState(20);
  const [frequency, setFrequency] = useState<(typeof FREQUENCIES)[number]>("Monthly");
  const [expiry, setExpiry] = useState<(typeof EXPIRIES)[number]>("December 2036");
  const [autoRenew, setAutoRenew] = useState(true);
  const [revoked, setRevoked] = useState(false);
  const [pending, setPending] = useState<AttemptKind | null>(null);
  const [outcome, setOutcome] = useState<Outcome>({
    kind: "idle",
    status: "idle",
    title: "Ready for a request",
    reason:
      "Try an authorized charge, then test the limit, a duplicate invoice, another merchant, or revocation.",
    amount: 0,
    merchantName: "ReelRank",
  });
  const [log, setLog] = useState<LogEntry[]>([]);
  const [invoiceNo, setInvoiceNo] = useState(1);
  const [lastInvoice, setLastInvoice] = useState<string | null>(null);
  const [codeNonce, setCodeNonce] = useState(0);
  const [copied, setCopied] = useState(false);
  const timers = useRef<number[]>([]);

  const merchant = MERCHANTS.find((item) => item.id === merchantId) ?? MERCHANTS[0];
  const authorizedAmount = Math.min(maxAmount, merchant.price);

  const code = useMemo(
    () =>
      codeFor([
        merchantId,
        maxAmount,
        frequency,
        expiry,
        autoRenew,
        codeNonce,
      ]),
    [merchantId, maxAmount, frequency, expiry, autoRenew, codeNonce],
  );

  useEffect(() => {
    return () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    setMaxAmount(merchant.price);
  }, [merchant.price]);

  const setResult = (
    kind: AttemptKind,
    status: Outcome["status"],
    title: string,
    reason: string,
    amount: number,
    txHash?: string,
  ) => {
    setOutcome({
      kind,
      status,
      title,
      reason,
      amount,
      merchantName: merchant.name,
      txHash,
    });
    setLog((entries) =>
      [
        {
          id: `${Date.now()}-${Math.random()}`,
          label: merchant.name,
          amount,
          status: (status === "approved" || status === "duplicate" ? status : "declined") as LogEntry["status"],
          reason: title,
        },
        ...entries,
      ].slice(0, 4),
    );
  };

  const runAttempt = (kind: AttemptKind) => {
    if (pending) return;
    if (kind === "revoked") {
      setRevoked(true);
      setPending(kind);
      const timer = window.setTimeout(() => {
        setPending(null);
        setResult(
          kind,
          "declined",
          "Authorization revoked",
          "The owner revoked this mandate. Future charges are permanently blocked and your balance is unchanged.",
          authorizedAmount,
        );
      }, 560);
      timers.current.push(timer);
      return;
    }

    setPending(kind);
    const attemptAmount =
      kind === "overlimit"
        ? maxAmount + 5
        : kind === "authorized" || kind === "duplicate" || kind === "unauthorized"
          ? authorizedAmount
          : 0;
    const invoice =
      kind === "duplicate" ? lastInvoice ?? "inv_demo_001" : `inv_demo_${String(invoiceNo).padStart(3, "0")}`;

    const timer = window.setTimeout(() => {
      setPending(null);
      if (revoked) {
        setResult(
          kind,
          "declined",
          "Authorization revoked",
          "This mandate is revoked. No charge can pass the contract boundary.",
          attemptAmount,
        );
        return;
      }
      if (kind === "unauthorized") {
        setResult(
          kind,
          "declined",
          "Unauthorized merchant",
          "The requesting merchant address does not match the merchant bound to this code. No funds moved.",
          attemptAmount,
        );
        return;
      }
      if (kind === "overlimit") {
        setResult(
          kind,
          "declined",
          "Above spending limit",
          `Requested ${money(attemptAmount, 2)} USDC. This code allows at most ${money(maxAmount, 2)} USDC per charge. No funds moved.`,
          attemptAmount,
        );
        return;
      }
      if (kind === "duplicate") {
        setResult(
          kind,
          "duplicate",
          "Already processed",
          `Invoice ${invoice} was already recorded for this billing period. The contract prevents a second collection.`,
          attemptAmount,
        );
        return;
      }
      if (attemptAmount > maxAmount) {
        setResult(
          kind,
          "declined",
          "Above spending limit",
          `Requested ${money(attemptAmount, 2)} USDC against a ${money(maxAmount, 2)} USDC limit.`,
          attemptAmount,
        );
        return;
      }
      const txHash = codeFor([invoice, attemptAmount, merchantId, Date.now()]);
      setInvoiceNo((value) => value + 1);
      setLastInvoice(`inv_demo_${String(invoiceNo).padStart(3, "0")}`);
      setResult(
        kind,
        "approved",
        "Payment approved",
        `${money(attemptAmount, 2)} USDC was charged to ${merchant.name}. The charge stays inside your ${money(maxAmount, 2)} USDC limit.`,
        attemptAmount,
        txHash,
      );
    }, 560);
    timers.current.push(timer);
  };

  const resetSimulation = () => {
    setRevoked(false);
    setOutcome({
      kind: "idle",
      status: "idle",
      title: "Ready for a request",
      reason:
        "Try an authorized charge, then test the limit, a duplicate invoice, another merchant, or revocation.",
      amount: 0,
      merchantName: merchant.name,
    });
    setLog([]);
    setLastInvoice(null);
    setInvoiceNo(1);
  };

  return (
    <div className="simulator-grid" id="simulator">
      <div className="simulator-controls">
        <div className="sim-control-head">
          <span className="sim-step-tag">Your rules</span>
          <span className="sim-live-label">
            <i className="pulse-dot" /> Live simulation
          </span>
        </div>

        <div className="sim-control-block">
          <label className="sim-label">Merchant</label>
          <div className="sim-merchant-picker">
            {MERCHANTS.map((item) => (
              <button
                key={item.id}
                type="button"
                data-active={merchantId === item.id}
                onClick={() => setMerchantId(item.id)}
                disabled={Boolean(pending)}
              >
                <MerchantMark merchantId={item.id} size="sm" />
                <span>{item.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="sim-control-block">
          <div className="sim-label-row">
            <label className="sim-label" htmlFor="sim-limit">
              Maximum charge
            </label>
            <span className="sim-value">
              {money(maxAmount, 2)} <small>USDC</small>
            </span>
          </div>
          <input
            id="sim-limit"
            type="range"
            className="range-input"
            min="5"
            max="50"
            step="1"
            value={maxAmount}
            onChange={(event) => setMaxAmount(Number(event.target.value))}
            disabled={Boolean(pending)}
          />
          <div className="range-scale">
            <span>5 USDC</span>
            <span>50 USDC</span>
          </div>
        </div>

        <div className="sim-control-row">
          <div className="sim-control-block">
            <label className="sim-label">Billing frequency</label>
            <div className="segmented" role="group" aria-label="Billing frequency">
              {FREQUENCIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  data-active={frequency === item}
                  onClick={() => setFrequency(item)}
                  disabled={Boolean(pending)}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div className="sim-control-block">
            <label className="sim-label" htmlFor="sim-expiry">
              Valid until
            </label>
            <select
              id="sim-expiry"
              value={expiry}
              onChange={(event) => setExpiry(event.target.value as (typeof EXPIRIES)[number])}
              disabled={Boolean(pending)}
            >
              {EXPIRIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="sim-toggle">
          <span>
            <strong>Automatic renewal</strong>
            <small>Apply these rules every billing period.</small>
          </span>
          <input
            type="checkbox"
            checked={autoRenew}
            onChange={(event) => setAutoRenew(event.target.checked)}
            disabled={Boolean(pending)}
          />
          <i className="switch" aria-hidden="true" />
        </label>

        <div className="sim-code-box">
          <div>
            <span className="sim-code-label">
              <LockKeyhole size={13} /> Demonstration payment code
            </span>
            <strong>{code}</strong>
          </div>
          <div className="sim-code-actions">
            <button
              type="button"
              className="sim-icon-button"
              aria-label="Copy demonstration code"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(code);
                } catch {
                  // Clipboard can be unavailable in embedded previews.
                }
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
            </button>
            <button
              type="button"
              className="sim-icon-button"
              aria-label="Regenerate demonstration code"
              onClick={() => setCodeNonce((value) => value + 1)}
            >
              <RefreshCw size={15} />
            </button>
          </div>
        </div>
      </div>

      <div className="simulator-terminal">
        <div className="sim-terminal-head">
          <div>
            <span className="sim-terminal-kicker">
              Merchant charge request
            </span>
            <h3>
              {merchant.name} <span>· {merchant.product}</span>
            </h3>
          </div>
          <span className={`sim-status-chip sim-status-chip--${outcome.status}`}>
            {outcome.status === "approved"
              ? "Approved"
              : outcome.status === "duplicate"
                ? "Already processed"
                : outcome.status === "declined"
                  ? "Declined"
                  : "Awaiting request"}
          </span>
        </div>

        <div className={`sim-path sim-path--${outcome.status} ${pending ? "is-moving" : ""}`}>
          <div className="sim-path-node is-start">
            <span className="sim-node-icon">
              <ShieldCheck size={16} />
            </span>
            <div>
              <strong>Code active</strong>
              <small>{money(maxAmount, 2)} USDC cap</small>
            </div>
          </div>
          <span className="sim-path-line"><i /></span>
          <div className="sim-path-node is-request">
            <span className="sim-node-icon">
              <CreditCard size={16} />
            </span>
            <div>
              <strong>{pending ? "Submitting request" : `${merchant.name} requests`}</strong>
              <small>{outcome.amount > 0 ? `${money(outcome.amount, 2)} USDC` : "Waiting for amount"}</small>
            </div>
          </div>
          <span className="sim-path-line"><i /></span>
          <div className="sim-path-node is-outcome">
            <span className="sim-node-icon">
              {outcome.status === "approved" ? (
                <CheckCircle2 size={16} />
              ) : outcome.status === "idle" ? (
                <ShieldAlert size={16} />
              ) : outcome.status === "duplicate" ? (
                <RefreshCw size={16} />
              ) : (
                <XCircle size={16} />
              )}
            </span>
            <div>
              <strong>
                {outcome.status === "idle"
                  ? "Contract decision"
                  : outcome.status === "approved"
                    ? "Funds moved"
                    : outcome.status === "duplicate"
                      ? "Stopped"
                      : "Blocked"}
              </strong>
              <small>
                {outcome.status === "approved"
                  ? "Balance updated"
                  : outcome.status === "idle"
                    ? "Rules enforce first"
                    : "Balance unchanged"}
              </small>
            </div>
          </div>
        </div>

        <div className={`sim-result sim-result--${outcome.status}`} role="status" aria-live="polite">
          <span className="sim-result-icon">
            {outcome.status === "approved" ? (
              <CheckCircle2 size={24} />
            ) : outcome.status === "idle" ? (
              <LockKeyhole size={22} />
            ) : outcome.status === "duplicate" ? (
              <RefreshCw size={22} />
            ) : (
              <Ban size={23} />
            )}
          </span>
          <div className="sim-result-copy">
            <span>{pending ? "Checking the mandate…" : outcome.title}</span>
            <p>{pending ? "Request is moving through the authorization boundary." : outcome.reason}</p>
            {outcome.status === "approved" && outcome.txHash && (
              <code>sim_tx_{outcome.txHash.slice(0, 12)}</code>
            )}
            {outcome.status === "declined" && (
              <em>
                <ShieldCheck size={13} /> Customer balance unchanged
              </em>
            )}
          </div>
        </div>

        <div className="sim-attempts">
          <button
            type="button"
            className="sim-attempt sim-attempt--approve"
            onClick={() => runAttempt("authorized")}
            disabled={Boolean(pending)}
          >
            <CheckCircle2 size={16} />
            <span>
              <strong>Charge {money(authorizedAmount, 2)} USDC</strong>
              <small>Within the limit</small>
            </span>
          </button>
          <button
            type="button"
            className="sim-attempt"
            onClick={() => runAttempt("overlimit")}
            disabled={Boolean(pending)}
          >
            <ShieldAlert size={16} />
            <span>
              <strong>Request {money(maxAmount + 5, 2)} USDC</strong>
              <small>Above the spending limit</small>
            </span>
          </button>
          <button
            type="button"
            className="sim-attempt"
            onClick={() => runAttempt("duplicate")}
            disabled={Boolean(pending)}
          >
            <RefreshCw size={16} />
            <span>
              <strong>Duplicate invoice</strong>
              <small>Same billing period</small>
            </span>
          </button>
          <button
            type="button"
            className="sim-attempt"
            onClick={() => runAttempt("unauthorized")}
            disabled={Boolean(pending)}
          >
            <Ban size={16} />
            <span>
              <strong>Unauthorized merchant</strong>
              <small>Different settlement address</small>
            </span>
          </button>
          <button
            type="button"
            className="sim-attempt sim-attempt--danger"
            onClick={() => runAttempt("revoked")}
            disabled={Boolean(pending) || revoked}
          >
            <CircleSlash2 size={16} />
            <span>
              <strong>{revoked ? "Mandate revoked" : "Revoke authorization"}</strong>
              <small>{revoked ? "Future charges blocked" : "Permanent stop"}</small>
            </span>
          </button>
        </div>

        {revoked && (
          <button type="button" className="sim-reset" onClick={resetSimulation}>
            <RotateCcw size={14} /> Reactivate simulation
          </button>
        )}

        {log.length > 0 && (
          <div className="sim-log">
            <span className="sim-log-title">Request log</span>
            {log.map((entry) => (
              <div key={entry.id} className="sim-log-row">
                <i className={`sim-log-dot sim-log-dot--${entry.status}`} />
                <span>{entry.label}</span>
                <span>{money(entry.amount, 2)} USDC</span>
                <strong>{entry.reason}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

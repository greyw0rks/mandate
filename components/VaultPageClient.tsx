"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Landmark,
  LockKeyhole,
  Plus,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { AppShell } from "./AppShell";
import { FinancialFigure, MerchantMark } from "./Brand";
import { useMandate } from "@/lib/store";
import { dateTime, longDate, money, shortDate, shortHash } from "@/lib/format";

export function VaultPageClient() {
  const { state, deposit, withdraw, mode: chainMode } = useMandate();
  const [mode, setMode] = useState<"deposit" | "withdraw">("deposit");
  const [amount, setAmount] = useState("100");
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; message: string } | null>(null);

  const upcoming = useMemo(
    () =>
      state.mandates
        .filter((mandate) => mandate.status === "active" && !mandate.agentId && mandate.intervalDays > 0)
        .sort((a, b) => a.nextCharge.localeCompare(b.nextCharge)),
    [state.mandates],
  );
  const upcomingTotal = upcoming.reduce((sum, mandate) => sum + mandate.maxAmount, 0);
  const lowBalance = state.vault.available < state.vault.lowBalanceThreshold;
  const insufficient = state.vault.available < upcomingTotal;
  const transactions = [...state.vault.transactions].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );

  const submit = async () => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      setFeedback({ type: "error", message: "Enter an amount greater than zero." });
      return;
    }
    const result =
      mode === "deposit" ? await deposit(value) : await withdraw(value);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error ?? "The operation could not be completed." });
      return;
    }
    setFeedback({
      type: "ok",
      message:
        mode === "deposit"
          ? `${money(value, 2)} USDC deposited into your vault.`
          : `${money(value, 2)} USDC withdrawn to your Stellar wallet.`,
    });
    setAmount("");
  };

  const downloadStatement = () => {
    const rows = [
      [`Vault statement — MANDATE ${chainMode === "live" ? "live testnet" : "demo"} ledger`],
      ["Available balance", state.vault.available.toFixed(2), "USDC"],
      ["Upcoming commitments", upcomingTotal.toFixed(2), "USDC"],
      ["Pending operations", state.vault.pending.toFixed(2), "USDC"],
      ["Lifetime payments", state.vault.lifetime.toFixed(2), "USDC"],
      [],
      ["date", "type", "counterparty", "amount_usdc", "status", "tx_hash"],
      ...transactions.map((transaction) => [
        transaction.createdAt,
        transaction.type,
        transaction.counterparty,
        transaction.amount.toFixed(2),
        transaction.status,
        transaction.txHash,
      ]),
    ];
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "mandate-vault-statement.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    setFeedback({ type: "ok", message: "Vault statement downloaded." });
  };

  const availableHeight = Math.min(96, Math.max(18, (state.vault.available / 2000) * 100));
  const upcomingHeight = Math.min(92, Math.max(12, (upcomingTotal / 500) * 100));
  const spentHeight = Math.min(88, Math.max(12, (state.metrics.paidThisMonth / 500) * 100));

  return (
    <AppShell>
      <section className="page-head">
        <div>
          <h1>Vault</h1>
          <p>
            The source of funds for every mandate. Available money stays yours to withdraw;
            upcoming commitments are forecasts until a charge is confirmed.
          </p>
        </div>
        <button type="button" className="btn btn-lime" onClick={downloadStatement}>
          <Download size={16} /> Download statement
        </button>
      </section>

      <section className="vault-top-grid">
        <div className="vault-balance-card">
          <div className="vault-balance-head">
            <span>
              <Wallet size={16} /> Available balance
            </span>
            <span className="vault-network">
              <i className="online-dot" /> {chainMode === "live" ? "Stellar testnet" : "Demo ledger"}
            </span>
          </div>
          <FinancialFigure value={state.vault.available} decimals={2} className="vault-balance-figure" />
          <div className="vault-asset-row">
            <span className="vault-asset-icon"><Landmark size={15} /></span>
            <div>
              <strong>USDC</strong>
              <small>Issuer G…USDC · {chainMode === "live" ? "Stellar testnet asset" : "Stellar testnet demo asset"}</small>
            </div>
            <span className="vault-asset-verified"><ShieldCheck size={14} /> Verified</span>
          </div>
          <div className={`vault-health ${lowBalance || insufficient ? "is-warning" : "is-healthy"}`}>
            {lowBalance || insufficient ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
            <span>
              {insufficient
                ? "Available funds do not cover all upcoming commitments. Top up before the next renewal."
                : lowBalance
                  ? `Available balance is below your ${money(state.vault.lowBalanceThreshold, 0)} USDC alert threshold.`
                  : "Fully funded for every upcoming commitment."}
            </span>
          </div>
        </div>

        <div className="vault-actions-card">
          <div className="vault-action-tabs" role="tablist" aria-label="Vault action">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "deposit"}
              data-active={mode === "deposit"}
              onClick={() => {
                setMode("deposit");
                setFeedback(null);
              }}
            >
              <ArrowDownLeft size={15} /> Deposit
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "withdraw"}
              data-active={mode === "withdraw"}
              onClick={() => {
                setMode("withdraw");
                setFeedback(null);
              }}
            >
              <ArrowUpRight size={15} /> Withdraw
            </button>
          </div>
          <div className="vault-amount-field">
            <span>$</span>
            <input
              type="number"
              min="0"
              step="1"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
              aria-label={`${mode === "deposit" ? "Deposit" : "Withdraw"} amount`}
            />
            <small>USDC</small>
          </div>
          <div className="vault-quick-amounts">
            {[10, 50, 100, 250].map((value) => (
              <button key={value} type="button" onClick={() => setAmount(String(value))}>
                +{value}
              </button>
            ))}
            {mode === "withdraw" && (
              <button type="button" onClick={() => setAmount(String(state.vault.available))}>
                Max
              </button>
            )}
          </div>
          <button
            type="button"
            className="btn btn-lime vault-submit"
            onClick={submit}
          >
            {mode === "deposit" ? <Plus size={16} /> : <ArrowUpRight size={16} />}
            {mode === "deposit" ? "Deposit into vault" : "Withdraw available funds"}
          </button>
          {feedback && (
            <div className={`vault-feedback vault-feedback--${feedback.type}`} role="status">
              {feedback.type === "ok" ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
              <span>{feedback.message}</span>
            </div>
          )}
          <p className="vault-action-note">
            <LockKeyhole size={13} /> Withdrawals only use available funds. Scheduled charges never
            reserve your balance in advance.
          </p>
        </div>

        <div className="vault-bars-card">
          <div className="vault-bars-head">
            <div>
              <span>Funding position</span>
              <strong>Three buckets, one balance</strong>
            </div>
            <span className="vault-bars-badge">USDC</span>
          </div>
          <div className="vault-bars-chart" aria-label="Available, upcoming and recent spending bars">
            <div className="vault-bar-group">
              <div className="vault-bar-track">
                <div className="vault-bar vault-bar--cream" style={{ height: `${availableHeight}%` }}>
                  <span>{money(state.vault.available, 0)}</span>
                </div>
              </div>
              <small>Available</small>
            </div>
            <div className="vault-bar-group">
              <div className="vault-bar-track">
                <div className="vault-bar vault-bar--black" style={{ height: `${upcomingHeight}%` }}>
                  <span>{money(upcomingTotal, 0)}</span>
                </div>
              </div>
              <small>Upcoming</small>
            </div>
            <div className="vault-bar-group">
              <div className="vault-bar-track">
                <div className="vault-bar vault-bar--lime" style={{ height: `${spentHeight}%` }}>
                  <span>{money(state.metrics.paidThisMonth, 0)}</span>
                </div>
              </div>
              <small>Spent</small>
            </div>
          </div>
          <div className="vault-bars-foot">
            <span>Available is withdrawable now</span>
            <span>Upcoming is a forecast</span>
          </div>
        </div>
      </section>

      <section className="vault-metrics-row">
        <div>
          <span>Available balance</span>
          <strong>{money(state.vault.available, 2)} USDC</strong>
        </div>
        <div>
          <span>Upcoming commitments</span>
          <strong>{money(upcomingTotal, 2)} USDC</strong>
        </div>
        <div>
          <span>Pending operations</span>
          <strong>{money(state.vault.pending, 2)} USDC</strong>
        </div>
        <div>
          <span>Lifetime payments</span>
          <strong>{money(state.vault.lifetime, 2)} USDC</strong>
        </div>
      </section>

      <section className="vault-bottom-grid">
        <div className="vault-commitments">
          <div className="vault-section-head">
            <div>
              <h2>Upcoming commitments</h2>
              <p>Forecasts from active mandates. Nothing is reserved until a charge confirms.</p>
            </div>
            <span className="soft-chip">{money(upcomingTotal, 2)} USDC</span>
          </div>
          <div className="commitment-list">
            {upcoming.length === 0 ? (
              <p className="vault-empty">No scheduled recurring mandates.</p>
            ) : (
              upcoming.map((mandate) => {
                const merchant = state.merchants.find((item) => item.id === mandate.merchantId);
                return (
                  <div key={mandate.id} className="commitment-row">
                    <MerchantMark merchantId={mandate.merchantId} size="sm" />
                    <div>
                      <strong>{merchant?.name ?? mandate.merchantId}</strong>
                      <small>{mandate.intervalLabel} · next {shortDate(mandate.nextCharge)}</small>
                    </div>
                    <span>{money(mandate.maxAmount, 2)} USDC</span>
                    <small>Expires {shortDate(mandate.expiresAt)}</small>
                  </div>
                );
              })
            )}
          </div>
          <div className="vault-commitments-foot">
            <span>
              <ShieldCheck size={14} /> Low-balance alert active at {money(state.vault.lowBalanceThreshold, 0)} USDC
            </span>
            <span>No funds reserved</span>
          </div>
        </div>

        <div className="vault-history">
          <div className="vault-section-head">
            <div>
              <h2>Vault history</h2>
              <p>Deposits, withdrawals and confirmed payments.</p>
            </div>
            <span className="soft-chip">{transactions.length} entries</span>
          </div>
          <div className="vault-history-table">
            {transactions.slice(0, 8).map((transaction) => (
              <div key={transaction.id} className="vault-history-row">
                <span className={`history-type history-type--${transaction.type}`}>
                  {transaction.type === "deposit" ? (
                    <ArrowDownLeft size={15} />
                  ) : transaction.type === "withdrawal" ? (
                    <ArrowUpRight size={15} />
                  ) : (
                    <Wallet size={15} />
                  )}
                </span>
                <div>
                  <strong>{transaction.counterparty}</strong>
                  <small>{dateTime(transaction.createdAt)} · {transaction.type}</small>
                </div>
                <span className="vault-history-amount">
                  {transaction.type === "deposit" ? "+" : "−"}
                  {money(transaction.amount, 2)} USDC
                </span>
                <code title={transaction.txHash}>{shortHash(transaction.txHash)}</code>
              </div>
            ))}
          </div>
        </div>
      </section>
    </AppShell>
  );
}

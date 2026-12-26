"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  FileCheck2,
  Landmark,
  LockKeyhole,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  TimerReset,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { CredentialVisual } from "./PaymentCredential";
import { MerchantMark, StatusPill } from "./Brand";
import { useMandate } from "@/lib/store";
import { useWallet } from "@/lib/wallet";
import { longDate, money, shortAddress } from "@/lib/format";
import type { CreateMandateInput, Mandate, PaymentType } from "@/lib/types";

const STEPS = [
  { id: 1, label: "Merchant" },
  { id: 2, label: "Payment type" },
  { id: 3, label: "Permissions" },
  { id: 4, label: "Funding" },
  { id: 5, label: "Review" },
];

const PAYMENT_TYPES: {
  id: PaymentType;
  title: string;
  copy: string;
  icon: React.ReactNode;
  available: boolean;
  tag?: string;
}[] = [
  {
    id: "fixed",
    title: "Fixed recurring",
    copy: "A set amount every billing period, capped by your maximum.",
    icon: <TimerReset size={19} />,
    available: true,
  },
  {
    id: "one-time",
    title: "One-time payment",
    copy: "A single approved payment. The mandate closes after it succeeds.",
    icon: <Zap size={19} />,
    available: true,
  },
  {
    id: "agent",
    title: "Agent-managed",
    copy: "Delegate bounded purchasing to a registered AI agent inside a shared budget.",
    icon: <Bot size={19} />,
    available: true,
    tag: "Constrained",
  },
  {
    id: "variable",
    title: "Variable recurring",
    copy: "Merchant can vary the amount within a cap you define.",
    icon: <CircleDollarSign size={19} />,
    available: false,
    tag: "Roadmap",
  },
  {
    id: "conditional",
    title: "Conditional payment",
    copy: "Release funds when an onchain condition is met.",
    icon: <FileCheck2 size={19} />,
    available: false,
    tag: "Roadmap",
  },
];

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function defaultExpiry() {
  const date = new Date();
  date.setFullYear(date.getFullYear() + 1);
  return isoDate(date);
}

function intervalCopy(days: number, type: PaymentType) {
  if (type === "one-time") return "One-time";
  if (type === "agent") return "Per purchase";
  if (days === 365) return "Yearly";
  if (days === 90) return "Quarterly";
  if (days === 14) return "Every 14 days";
  return "Monthly";
}

export function MandateDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const {
    state,
    createMandate,
    revokeMandate,
    mode,
    chain,
  } = useMandate();
  const { wallet } = useWallet();
  const customerShort =
    wallet
      ? shortAddress(wallet.address)
      : mode === "live" && chain?.customerAddress
        ? shortAddress(chain.customerAddress)
        : "GAY7…4K2P";
  const [step, setStep] = useState(1);
  const [merchantId, setMerchantId] = useState("reel");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [paymentType, setPaymentType] = useState<PaymentType>("fixed");
  const [maxAmount, setMaxAmount] = useState(15);
  const [exactAmount, setExactAmount] = useState(true);
  const [intervalDays, setIntervalDays] = useState(30);
  const [expiry, setExpiry] = useState(defaultExpiry());
  const [autoRenew, setAutoRenew] = useState(true);
  const [totalCap, setTotalCap] = useState(240);
  const [maxCharges, setMaxCharges] = useState(12);
  const [allowPriceIncrease, setAllowPriceIncrease] = useState(false);
  const [requireRenewalApproval, setRequireRenewalApproval] = useState(false);
  const [agentId, setAgentId] = useState("agt_kite_01");
  const [lowBalance, setLowBalance] = useState(true);
  const [error, setError] = useState("");
  const [generated, setGenerated] = useState<Mandate | null>(null);
  const [lastInput, setLastInput] = useState<CreateMandateInput | null>(null);
  const [revealed, setRevealed] = useState(true);
  const [copied, setCopied] = useState(false);
  const [showPermissions, setShowPermissions] = useState(false);

  const merchants = state.merchants;
  const selectedMerchant =
    merchants.find((merchant) => merchant.id === merchantId) ?? merchants[0];
  const selectedAgent =
    state.agents.find((agent) => agent.id === agentId) ?? state.agents[0];
  const categories = ["All", ...Array.from(new Set(merchants.map((item) => item.category)))];
  const visibleMerchants = merchants.filter((merchant) => {
    const matchesCategory = category === "All" || merchant.category === category;
    const query = search.trim().toLowerCase();
    const matchesSearch =
      !query ||
      merchant.name.toLowerCase().includes(query) ||
      merchant.product.toLowerCase().includes(query);
    return matchesCategory && matchesSearch;
  });

  useEffect(() => {
    if (!open) {
      setGenerated(null);
      setStep(1);
      setError("");
      setCopied(false);
      return;
    }
    document.body.classList.add("modal-open");
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("modal-open");
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const amount = selectedMerchant.price;
    setMaxAmount(amount);
    setTotalCap(amount * 12);
  }, [merchantId, open, selectedMerchant.price]);

  useEffect(() => {
    if (paymentType === "one-time") {
      setIntervalDays(0);
      setAutoRenew(false);
      setRequireRenewalApproval(false);
      setMaxCharges(1);
    } else if (paymentType === "agent") {
      setIntervalDays(0);
      setAutoRenew(false);
      setRequireRenewalApproval(false);
      setMaxCharges(0);
      if (selectedAgent) setExpiry(selectedAgent.expiresAt);
    } else {
      setIntervalDays((value) => (value === 0 ? 30 : value));
      setAutoRenew(true);
      setMaxCharges(12);
    }
  }, [paymentType, selectedAgent]);

  if (!open) return null;

  const intervalLabel = intervalCopy(intervalDays, paymentType);
  const suggestedCap =
    paymentType === "one-time"
      ? maxAmount
      : intervalDays >= 180
        ? maxAmount * 3
        : maxAmount * 12;

  const goNext = () => {
    setError("");
    if (step === 3) {
      if (!Number.isFinite(maxAmount) || maxAmount <= 0) {
        setError("Set a maximum charge greater than zero.");
        return;
      }
      if (!expiry || new Date(`${expiry}T23:59:59`) <= new Date()) {
        setError("Choose an expiration date in the future.");
        return;
      }
      if (paymentType === "fixed" && intervalDays <= 0) {
        setError("Choose a billing interval.");
        return;
      }
    }
    setStep((current) => Math.min(5, current + 1));
  };

  const goBack = () => {
    setError("");
    setStep((current) => Math.max(1, current - 1));
  };

  const buildInput = (): CreateMandateInput => ({
    merchantId,
    type: paymentType,
    maxAmount: Number(maxAmount) || 0,
    exactAmount: exactAmount ? Number(maxAmount) || 0 : undefined,
    intervalDays,
    intervalLabel,
    expiresAt: expiry,
    autoRenew,
    requireRenewalApproval,
    billingDay: new Date().getDate(),
    totalCap: paymentType === "agent" ? undefined : Number(totalCap) || undefined,
    maxCharges: paymentType === "agent" ? undefined : Number(maxCharges) || undefined,
    allowPriceIncrease,
    description: `${selectedMerchant.name} — ${PAYMENT_TYPES.find((item) => item.id === paymentType)?.title ?? "payment"}`,
    agentId: paymentType === "agent" ? agentId : undefined,
  });

  const generate = async () => {
    const input = buildInput();
    setError("");
    try {
      const mandate = await createMandate(input);
      setLastInput(input);
      setGenerated(mandate);
      setRevealed(true);
      setShowPermissions(false);
      setCopied(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : "The payment code could not be created.");
    }
  };

  const copyCode = async () => {
    if (!generated) return;
    try {
      await navigator.clipboard.writeText(generated.code);
    } catch {
      // Clipboard can be unavailable in embedded previews.
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const regenerate = async () => {
    if (!generated || !lastInput || generated.status !== "pending_activation") return;
    setError("");
    try {
      await revokeMandate(generated.id);
      const replacement = await createMandate(lastInput);
      setGenerated(replacement);
      setRevealed(true);
      setCopied(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : "The payment code could not be regenerated.");
    }
  };

  const invalidate = async () => {
    if (!generated || generated.status === "revoked") return;
    setError("");
    try {
      await revokeMandate(generated.id);
      setGenerated({ ...generated, status: "revoked" });
    } catch (error) {
      setError(error instanceof Error ? error.message : "The payment code could not be invalidated.");
    }
  };

  const statement =
    paymentType === "one-time"
      ? `${selectedMerchant.name} may collect ${maxAmount.toFixed(2)} USDC once, until ${longDate(expiry)}. You may revoke this authorization before it is charged.`
      : paymentType === "agent"
        ? `${selectedAgent?.name ?? "Your agent"} may spend up to ${maxAmount.toFixed(2)} USDC per purchase at ${selectedMerchant.name} until ${longDate(expiry)}. Every purchase also draws from the agent's shared monthly budget.`
        : `${selectedMerchant.name} may collect up to ${maxAmount.toFixed(2)} USDC ${intervalDays === 30 ? "once every 30 days" : intervalDays === 365 ? "once every year" : intervalDays === 90 ? "once every 90 days" : `once every ${intervalDays} days`} until ${longDate(expiry)}. You may revoke this authorization at any time. Previously confirmed charges remain payable.`;

  const checkoutHref = `/checkout/${selectedMerchant.id}`;

  return (
    <div className="drawer-overlay" role="presentation" onMouseDown={onClose}>
      <section
        className="mandate-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mandate-drawer-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="drawer-grain" aria-hidden="true" />
        {!generated ? (
          <>
            <header className="drawer-header">
              <div>
                <span className="drawer-kicker">New authorization</span>
                <h2 id="mandate-drawer-title">Create a payment code</h2>
              </div>
              <button
                type="button"
                className="drawer-close"
                onClick={onClose}
                aria-label="Close mandate builder"
              >
                <X size={19} />
              </button>
            </header>

            <ol className="drawer-steps" aria-label="Creation stages">
              {STEPS.map((item) => (
                <li
                  key={item.id}
                  data-active={step === item.id}
                  data-complete={step > item.id}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (item.id < step) setStep(item.id);
                    }}
                    disabled={item.id > step}
                  >
                    <span className="step-index">
                      {step > item.id ? <Check size={12} strokeWidth={3} /> : `0${item.id}`}
                    </span>
                    <span>{item.label}</span>
                  </button>
                </li>
              ))}
            </ol>

            <div className="drawer-body">
              {step === 1 && (
                <div className="drawer-panel" key="step-1">
                  <div className="drawer-section-head">
                    <div>
                      <h3>Who are you paying?</h3>
                      <p>Choose a verified merchant. You can inspect its settlement identity before continuing.</p>
                    </div>
                    <span className="soft-chip">
                      <ShieldCheck size={14} /> 3 verified
                    </span>
                  </div>

                  <div className="drawer-search-row">
                    <label className="search-field">
                      <Search size={16} />
                      <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search merchants"
                        aria-label="Search merchants"
                      />
                    </label>
                    <div className="mini-tabs" role="tablist" aria-label="Merchant categories">
                      {categories.map((item) => (
                        <button
                          key={item}
                          type="button"
                          role="tab"
                          aria-selected={category === item}
                          data-active={category === item}
                          onClick={() => setCategory(item)}
                        >
                          {item}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="merchant-choice-grid">
                    {visibleMerchants.map((merchant) => (
                      <button
                        key={merchant.id}
                        type="button"
                        className="merchant-choice"
                        data-selected={merchantId === merchant.id}
                        onClick={() => {
                          setMerchantId(merchant.id);
                          setMaxAmount(merchant.price);
                          setTotalCap(merchant.price * 12);
                        }}
                      >
                        <span className="merchant-choice-top">
                          <MerchantMark merchantId={merchant.id} size="md" />
                          <span className="merchant-choice-name">
                            <strong>{merchant.name}</strong>
                            <small>{merchant.category}</small>
                          </span>
                          <span className="merchant-choice-radio">
                            {merchantId === merchant.id && <Check size={13} strokeWidth={3} />}
                          </span>
                        </span>
                        <span className="merchant-choice-copy">{merchant.description}</span>
                        <span className="merchant-choice-meta">
                          <span>
                            <small>Settlement identity</small>
                            <code>{merchant.payoutAddress}</code>
                          </span>
                          <span>
                            <small>Starts at</small>
                            <strong>{money(merchant.price, 2)} USDC</strong>
                          </span>
                        </span>
                        <span className="merchant-choice-foot">
                          <span>
                            <i className="online-dot" /> Integration live · USDC
                          </span>
                          <ChevronRight size={15} />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="drawer-panel" key="step-2">
                  <div className="drawer-section-head">
                    <div>
                      <h3>What kind of permission?</h3>
                      <p>Start narrow. You can always pause or revoke the mandate later.</p>
                    </div>
                  </div>
                  <div className="payment-type-grid">
                    {PAYMENT_TYPES.map((type) => (
                      <button
                        key={type.id}
                        type="button"
                        className="payment-type-card"
                        data-selected={paymentType === type.id}
                        disabled={!type.available}
                        onClick={() => setPaymentType(type.id)}
                      >
                        <span className="payment-type-icon">{type.icon}</span>
                        <span className="payment-type-copy">
                          <strong>
                            {type.title}
                            {type.tag && <em>{type.tag}</em>}
                          </strong>
                          <small>{type.copy}</small>
                        </span>
                        <span className="merchant-choice-radio">
                          {paymentType === type.id && <Check size={13} strokeWidth={3} />}
                        </span>
                      </button>
                    ))}
                  </div>
                  {paymentType === "agent" && selectedAgent && (
                    <div className="agent-select-card">
                      <span className="agent-select-icon">
                        <Bot size={19} />
                      </span>
                      <div>
                        <strong>{selectedAgent.name} · {selectedAgent.role}</strong>
                        <small>
                          {selectedAgent.monthlyBudget.toFixed(0)} USDC monthly budget ·{" "}
                          {selectedAgent.perTransaction.toFixed(0)} USDC per purchase ·{" "}
                          {selectedAgent.publicKey}
                        </small>
                      </div>
                      <span className="status-pill status-pill--active">
                        <span className="status-dot" /> Connected
                      </span>
                    </div>
                  )}
                </div>
              )}

              {step === 3 && (
                <div className="drawer-panel" key="step-3">
                  <div className="drawer-section-head">
                    <div>
                      <h3>Set the boundaries</h3>
                      <p>The contract checks these rules before every charge.</p>
                    </div>
                  </div>

                  <div className="permission-layout">
                    <div className="permission-form">
                      <div className="field-group">
                        <div className="field-head">
                          <label htmlFor="max-amount">Maximum charge</label>
                          <span className="field-hint">Per collection</span>
                        </div>
                        <div className="amount-input">
                          <span>$</span>
                          <input
                            id="max-amount"
                            type="number"
                            min="0.01"
                            step="0.5"
                            value={maxAmount}
                            onChange={(event) => setMaxAmount(Number(event.target.value))}
                          />
                          <small>USDC</small>
                        </div>
                        <input
                          className="range-input"
                          type="range"
                          min="1"
                          max={paymentType === "agent" ? 50 : 120}
                          step="1"
                          value={Math.min(maxAmount || 0, paymentType === "agent" ? 50 : 120)}
                          onChange={(event) => setMaxAmount(Number(event.target.value))}
                          aria-label="Maximum charge amount"
                        />
                        <div className="range-scale">
                          <span>1 USDC</span>
                          <span>{paymentType === "agent" ? "50" : "120"} USDC</span>
                        </div>
                      </div>

                      <div className="field-row">
                        <div className="field-group">
                          <div className="field-head">
                            <label htmlFor="interval">Billing interval</label>
                          </div>
                          <select
                            id="interval"
                            value={intervalDays}
                            disabled={paymentType !== "fixed"}
                            onChange={(event) => setIntervalDays(Number(event.target.value))}
                          >
                            <option value={14}>Every 14 days</option>
                            <option value={30}>Monthly · every 30 days</option>
                            <option value={90}>Quarterly · every 90 days</option>
                            <option value={365}>Yearly · every 365 days</option>
                          </select>
                        </div>
                        <div className="field-group">
                          <div className="field-head">
                            <label htmlFor="expiry">Expiration date</label>
                          </div>
                          <input
                            id="expiry"
                            type="date"
                            value={expiry}
                            onChange={(event) => setExpiry(event.target.value)}
                          />
                        </div>
                      </div>

                      <div className="field-row">
                        <div className="field-group">
                          <div className="field-head">
                            <label htmlFor="total-cap">Total spending cap</label>
                            <span className="field-hint">Optional</span>
                          </div>
                          <div className="plain-input">
                            <span>$</span>
                            <input
                              id="total-cap"
                              type="number"
                              min="0"
                              value={totalCap}
                              onChange={(event) => setTotalCap(Number(event.target.value))}
                            />
                            <small>USDC</small>
                          </div>
                        </div>
                        <div className="field-group">
                          <div className="field-head">
                            <label htmlFor="max-charges">Maximum charges</label>
                            <span className="field-hint">Optional</span>
                          </div>
                          <div className="plain-input">
                            <input
                              id="max-charges"
                              type="number"
                              min="0"
                              value={maxCharges}
                              onChange={(event) => setMaxCharges(Number(event.target.value))}
                            />
                            <small>charges</small>
                          </div>
                        </div>
                      </div>

                      <div className="toggle-list">
                        <label className="toggle-row">
                          <span>
                            <strong>Exact amount only</strong>
                            <small>Block charges that differ from the maximum.</small>
                          </span>
                          <input
                            type="checkbox"
                            checked={exactAmount}
                            onChange={(event) => setExactAmount(event.target.checked)}
                          />
                          <i className="switch" aria-hidden="true" />
                        </label>
                        <label className="toggle-row">
                          <span>
                            <strong>Allow automatic renewal</strong>
                            <small>Process each period inside these rules.</small>
                          </span>
                          <input
                            type="checkbox"
                            checked={autoRenew}
                            disabled={paymentType !== "fixed"}
                            onChange={(event) => setAutoRenew(event.target.checked)}
                          />
                          <i className="switch" aria-hidden="true" />
                        </label>
                        <label className="toggle-row">
                          <span>
                            <strong>Never allow price increases</strong>
                            <small>Any higher amount requires fresh approval.</small>
                          </span>
                          <input
                            type="checkbox"
                            checked={!allowPriceIncrease}
                            onChange={(event) => setAllowPriceIncrease(!event.target.checked)}
                          />
                          <i className="switch" aria-hidden="true" />
                        </label>
                        <label className="toggle-row">
                          <span>
                            <strong>Ask me before every renewal</strong>
                            <small>Adds a manual approval step to each period.</small>
                          </span>
                          <input
                            type="checkbox"
                            checked={requireRenewalApproval}
                            disabled={paymentType !== "fixed"}
                            onChange={(event) => setRequireRenewalApproval(event.target.checked)}
                          />
                          <i className="switch" aria-hidden="true" />
                        </label>
                      </div>
                    </div>

                    <aside className="permission-summary">
                      <span className="summary-label">Your authorization</span>
                      <strong className="summary-number">
                        {money(maxAmount || 0, 2)}
                        <sup>$</sup>
                      </strong>
                      <p>{intervalLabel} · until {longDate(expiry)}</p>
                      <div className="summary-rule" />
                      <ul>
                        <li>
                          <CheckCircle2 size={15} /> Only {selectedMerchant.name} can charge this code
                        </li>
                        <li>
                          <CheckCircle2 size={15} /> Over-limit requests are rejected onchain
                        </li>
                        <li>
                          <CheckCircle2 size={15} /> Duplicate invoices are blocked
                        </li>
                        <li>
                          <CheckCircle2 size={15} /> You can revoke at any time
                        </li>
                      </ul>
                      {error && <div className="form-error" role="alert">{error}</div>}
                    </aside>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="drawer-panel" key="step-4">
                  <div className="drawer-section-head">
                    <div>
                      <h3>Choose where the money lives</h3>
                      <p>Charges are drawn from your MANDATE vault. Nothing is reserved until a charge is confirmed.</p>
                    </div>
                    <span className="soft-chip">
                      <Wallet size={14} /> Vault connected
                    </span>
                  </div>
                  <div className="funding-layout">
                    <div className="funding-card funding-card--balance">
                      <span className="funding-label">Available vault balance</span>
                      <div className="funding-amount">
                        {money(state.vault.available, 2)}
                        <sup>$</sup>
                        <small>USDC</small>
                      </div>
                      <div className="funding-bar">
                        <span style={{ width: `${Math.min(100, (state.vault.available / 2000) * 100)}%` }} />
                      </div>
                      <div className="funding-foot">
                        <span>Vault address</span>
                        <code>{customerShort}</code>
                      </div>
                    </div>
                    <div className="funding-card">
                      <span className="funding-icon"><Landmark size={19} /></span>
                      <div>
                        <span className="funding-label">Asset</span>
                        <strong>USDC</strong>
                        <small>Stellar testnet asset · issuer verified</small>
                      </div>
                    </div>
                    <div className="funding-card">
                      <span className="funding-icon"><CalendarDays size={19} /></span>
                      <div>
                        <span className="funding-label">Estimated commitment</span>
                        <strong>{money(suggestedCap, 2)} USDC</strong>
                        <small>
                          {paymentType === "one-time"
                            ? "One collection if approved"
                            : `Up to ${intervalLabel.toLowerCase()} for the first ${intervalDays >= 180 ? 3 : 12} periods`}
                        </small>
                      </div>
                    </div>
                    <div className="funding-card funding-card--status">
                      <span className="funding-icon"><ShieldCheck size={19} /></span>
                      <div>
                        <span className="funding-label">Funding sufficiency</span>
                        <strong className="funding-ok">Fully covered</strong>
                        <small>Your available balance covers every scheduled charge inside the cap.</small>
                      </div>
                    </div>
                  </div>
                  <label className="toggle-row funding-toggle">
                    <span>
                      <strong>Low-balance notification</strong>
                      <small>Tell me when the vault falls below one upcoming charge.</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={lowBalance}
                      onChange={(event) => setLowBalance(event.target.checked)}
                    />
                    <i className="switch" aria-hidden="true" />
                  </label>
                </div>
              )}

              {step === 5 && (
                <div className="drawer-panel" key="step-5">
                  <div className="drawer-section-head">
                    <div>
                      <h3>Read it before you sign it</h3>
                      <p>This is the full authorization statement. The payment code is not a bearer instrument.</p>
                    </div>
                  </div>
                  <div className="review-layout">
                    <div className="review-statement">
                      <span className="review-quote-mark">“</span>
                      <p>{statement}</p>
                      <div className="review-merchant-row">
                        <MerchantMark merchantId={selectedMerchant.id} size="md" tone="dark" />
                        <div>
                          <strong>{selectedMerchant.name}</strong>
                          <span>{selectedMerchant.product}</span>
                        </div>
                        <span className="review-verified">
                          <ShieldCheck size={14} /> Verified merchant
                        </span>
                      </div>
                      <div className="review-activation-note">
                        <LockKeyhole size={16} />
                        <span>
                          After the code is generated, {selectedMerchant.name} must request activation. You approve the exact relationship before any money can move.
                        </span>
                      </div>
                    </div>
                    <div className="review-grid">
                      <div><span>Maximum charge</span><strong>{money(maxAmount, 2)} USDC</strong></div>
                      <div><span>Frequency</span><strong>{intervalLabel}</strong></div>
                      <div><span>Total cap</span><strong>{paymentType === "agent" ? "Shared agent budget" : `${money(totalCap, 2)} USDC`}</strong></div>
                      <div><span>Expires</span><strong>{longDate(expiry)}</strong></div>
                      <div><span>Funding source</span><strong>MANDATE vault</strong></div>
                      <div><span>Price increases</span><strong>{allowPriceIncrease ? "Allowed within cap" : "Require approval"}</strong></div>
                      <div><span>Renewal approval</span><strong>{requireRenewalApproval ? "Every period" : autoRenew ? "Automatic" : "Manual"}</strong></div>
                      <div><span>Revocation</span><strong>Available immediately</strong></div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <footer className="drawer-footer">
              <button type="button" className="btn btn-quiet" onClick={onClose}>
                Cancel
              </button>
              <div className="drawer-footer-actions">
                {step > 1 && (
                  <button type="button" className="btn btn-dark-ghost" onClick={goBack}>
                    <ArrowLeft size={16} /> Back
                  </button>
                )}
                {step < 5 ? (
                  <button type="button" className="btn btn-lime" onClick={goNext}>
                    Continue <ArrowRight size={16} />
                  </button>
                ) : (
                  <button type="button" className="btn btn-lime" onClick={generate}>
                    <Sparkles size={16} /> Generate payment code
                  </button>
                )}
              </div>
            </footer>
          </>
        ) : (
          <div className="code-screen">
            <header className="drawer-header">
              <div>
                <span className="drawer-kicker">Payment code generated</span>
                <h2 id="mandate-drawer-title">Your authorization is ready</h2>
              </div>
              <button
                type="button"
                className="drawer-close"
                onClick={onClose}
                aria-label="Close payment code"
              >
                <X size={19} />
              </button>
            </header>

            <div className="code-screen-body">
              <div className="code-credential-wrap">
                <CredentialVisual
                  code={generated.code}
                  merchantName={selectedMerchant.name}
                  category={selectedMerchant.category}
                  amount={generated.maxAmount}
                  intervalLabel={generated.intervalLabel}
                  expiresAt={generated.expiresAt}
                  active={generated.status === "active"}
                  revealed={revealed}
                  tone="cream"
                />
                <div className="credential-underlight" aria-hidden="true" />
              </div>

              <div className="code-controls">
                <div className="code-status-row">
                  <StatusPill status={generated.status} />
                  <span>
                    <LockKeyhole size={14} /> Pending merchant activation
                  </span>
                </div>

                <div className="code-action-grid">
                  <button type="button" className="code-action" onClick={copyCode}>
                    {copied ? <Check size={17} /> : <Copy size={17} />}
                    <span>
                      <strong>{copied ? "Copied" : "Copy code"}</strong>
                      <small>16-digit payment authorization</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="code-action"
                    onClick={() => setRevealed((value) => !value)}
                  >
                    {revealed ? <EyeOff size={17} /> : <Eye size={17} />}
                    <span>
                      <strong>{revealed ? "Hide code" : "Reveal code"}</strong>
                      <small>{revealed ? "Mask digits on screen" : "Show the full code"}</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="code-action"
                    onClick={() => setShowPermissions((value) => !value)}
                  >
                    <ShieldCheck size={17} />
                    <span>
                      <strong>Inspect permissions</strong>
                      <small>Amount, interval, expiry and cap</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="code-action"
                    onClick={regenerate}
                    disabled={generated.status !== "pending_activation"}
                  >
                    <RefreshCw size={17} />
                    <span>
                      <strong>Regenerate code</strong>
                      <small>Replace this unbound code</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="code-action code-action--danger"
                    onClick={invalidate}
                    disabled={generated.status === "revoked"}
                  >
                    <X size={17} />
                    <span>
                      <strong>{generated.status === "revoked" ? "Code invalidated" : "Invalidate code"}</strong>
                      <small>Permanently block this code</small>
                    </span>
                  </button>
                </div>

                {showPermissions && (
                  <div className="code-permission-list">
                    <div><span>Maximum charge</span><strong>{money(generated.maxAmount, 2)} USDC</strong></div>
                    <div><span>Frequency</span><strong>{generated.intervalLabel}</strong></div>
                    <div><span>Expires</span><strong>{longDate(generated.expiresAt)}</strong></div>
                    <div><span>Asset</span><strong>USDC on Stellar</strong></div>
                    <div><span>Funding source</span><strong>Vault · {customerShort}</strong></div>
                    <div><span>Status</span><strong>{generated.status === "revoked" ? "Revoked" : "Awaiting activation"}</strong></div>
                  </div>
                )}

                <div className="qr-panel">
                  <div className="qr-box">
                    <QRCodeSVG
                      value={`https://mandate.finance/activate/${generated.id}?code=${generated.code.replace(/\D/g, "")}`}
                      size={92}
                      bgColor="transparent"
                      fgColor="#0c0d0c"
                      level="M"
                    />
                  </div>
                  <div>
                    <strong>Scan at participating checkout</strong>
                    <small>
                      The code identifies a pending mandate. It can never withdraw funds by itself — you approve the merchant binding first.
                    </small>
                  </div>
                </div>

                <div className="code-footer-actions">
                  <Link
                    href={checkoutHref}
                    className="btn btn-lime"
                    onClick={onClose}
                    aria-disabled={generated.status === "revoked"}
                  >
                    <CreditCard size={16} /> Open {selectedMerchant.name} checkout
                  </Link>
                  <Link href="/app/mandates" className="btn btn-dark-ghost" onClick={onClose}>
                    View all mandates
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

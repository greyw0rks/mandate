"use client";

import { newInvoice } from "@/lib/invoices";
import { useInvoiceCharge } from "@/lib/useInvoiceCharge";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CircleSlash2,
  Copy,
  CreditCard,
  ExternalLink,
  Landmark,
  LockKeyhole,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wallet,
  XCircle,
} from "lucide-react";
import { MandateLogo, MerchantMark } from "./Brand";
import { ChargeResultCard } from "./ChargeResultCard";
import { formatCodeInput, MERCHANTS } from "@/lib/data";
import { useMandate } from "@/lib/store";
import { longDate, money, shortAddress } from "@/lib/format";
import type { ChargeResult, Mandate } from "@/lib/types";

const MERCHANT_CONTENT: Record<
  string,
  {
    eyebrow: string;
    headline: string;
    sub: string;
    features: string[];
    plan: string;
    planNote: string;
  }
> = {
  reel: {
    eyebrow: "Personal picks for movie night",
    headline: "Find your next favorite film.",
    sub: "ReelRank Plus blends critic scores, audience scores and your own ratings into a personal shortlist. One plan, one clear monthly price.",
    features: [
      "Personalized picks shaped by your ratings and watchlist",
      "Critic and audience scores side by side",
      "Cross-device watchlist and favorites",
      "Cancel your billing relationship anytime",
    ],
    plan: "ReelRank Plus",
    planNote: "Personalized picks · 15 USDC per UTC calendar month",
  },
  quill: {
    eyebrow: "A calmer place to write",
    headline: "Your words, with room to think.",
    sub: "Quill is a quiet writing studio for drafts, research notes and long-form work, with an assistant that stays out of the way.",
    features: [
      "Unlimited documents and version history",
      "Research capture and source linking",
      "Focused writing mode with no distractions",
      "Use with your own MANDATE budget",
    ],
    plan: "Quill Studio",
    planNote: "Unlimited writing · Personal workspace",
  },
  stack: {
    eyebrow: "Developer hosting, without the ceremony",
    headline: "Ship the small thing.",
    sub: "Edge-ready hosting for side projects, previews and background workers. A simple plan for builders who would rather be coding.",
    features: [
      "3 production projects and unlimited previews",
      "Global edge routing and automatic TLS",
      "Background workers with usage alerts",
      "Pay through a bounded agent budget",
    ],
    plan: "Stack Starter",
    planNote: "3 projects · 100 GB transfer",
  },
};

function expiryAfterYear() {
  const date = new Date();
  date.setFullYear(date.getFullYear() + 1);
  return date.toISOString().slice(0, 10);
}

export function CheckoutClient({ merchantId }: { merchantId: string }) {
  const {
    state,
    findMandateByCode,
    submitCharge,
    activateMandate,
    createMandate,
    pauseMandate,
    resumeMandate,
    revokeMandate,
    mode,
    chain, liveConfigured, useLiveAccount,
  } = useMandate();
  const live = mode === "live";
  const customerShort =
    live && chain?.customerAddress
        ? shortAddress(chain.customerAddress)
        : "Demo vault";

  const merchant = state.merchants.find((item) => item.id === merchantId) ?? MERCHANTS[0];
  const content = MERCHANT_CONTENT[merchant.id] ?? MERCHANT_CONTENT.reel;
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"code" | "activation" | "ready">("code");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [accountRef, setAccountRef] = useState(`acct_${merchant.id}_0417`);
  const { invoice: invoiceId, result, setResult, busy, pending, checked, send } =
    useInvoiceCharge(merchant.id, "checkout");
  const [lastInvoice, setLastInvoice] = useState<string | null>(null);
  const [lastInvoiceAmount, setLastInvoiceAmount] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCode("");
    setStep("code");
    setSelectedId(null);
    setResult(null);
    setLastInvoice(null);
    setLastInvoiceAmount(null);
    setMessage("");
    setError("");
    setAccountRef(`acct_${merchant.id}_0417`);

  }, [merchant.id, mode]);

  const selectedMandate = useMemo(
    () => (selectedId ? state.mandates.find((mandate) => mandate.id === selectedId) : undefined),
    [selectedId, state.mandates],
  );
  const chargeAmount = selectedMandate?.exactAmount ?? merchant.price;

  const preferredActive = state.mandates.find(
    (mandate) =>
      mandate.id === `mdt_${merchant.id}_01` ||
      (mandate.merchantId === merchant.id &&
        mandate.status === "active" &&
        !mandate.agentId &&
        mandate.intervalDays > 0),
  );
  const pausedCode = state.mandates.find(
    (mandate) => mandate.merchantId === merchant.id && mandate.status === "paused",
  );

  const resetToCode = () => {
    setStep("code");
    setSelectedId(null);
    setResult(null);
    setLastInvoice(null);
    setLastInvoiceAmount(null);
    setError("");
    setMessage("");
  };

  const lookupCode = async (rawCode = code) => {
    setError("");
    setMessage("");
    setResult(null);
    const mandate = findMandateByCode(rawCode);
    if (!mandate) {
      setError(`No payment authorization matches that 16-digit code. Check the digits or use ${live ? "an available code" : "a demo code"} below.`);
      return;
    }
    if (mandate.merchantId !== merchant.id) {
      const decline = await submitCharge({
        mandateId: mandate.id,
        merchantId: merchant.id,
        amount: merchant.price,
        invoiceId: `inv_${merchant.id}_wrong_merchant_${Date.now().toString(36)}`,
        source: "checkout",
        description: `${merchant.name} presented a code bound to another merchant`,
      });
      setResult(decline);
      return;
    }
    setSelectedId(mandate.id);
    if (mandate.status === "pending_activation") {
      setStep("activation");
      return;
    }
    setStep("ready");
  };

  const createDemoPending = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const mandate = await createMandate({
        merchantId: merchant.id,
        type: "fixed",
        maxAmount: merchant.price,
        exactAmount: merchant.price,
        intervalDays: 30,
        intervalLabel: "Monthly",
        expiresAt: expiryAfterYear(),
        autoRenew: true,
        billingDay: new Date().getUTCDate(),
        totalCap: merchant.price * 12,
        maxCharges: 12,
        description: `${merchant.name} — ${content.plan}`,
      });
      setCode(mandate.code);
      setSelectedId(null);
      setStep("code");
      setResult(null);
      setError("");
      setMessage(`Pending code ${mandate.code} created. Press Continue to send the activation request to ${merchant.name}.`);
    } catch (error) {
      setError(error instanceof Error ? error.message : "The pending payment code could not be created.");
    } finally {
      setCreating(false);
    }
  };

  const approveActivation = async () => {
    if (!selectedMandate) return;
    const approved = await activateMandate(selectedMandate.id, merchant.id, accountRef.trim() || `acct_${merchant.id}_0417`);
    if (!approved.ok) {
      setError(approved.error ?? "The activation could not be approved.");
      return;
    }
    setError("");
    setMessage("Billing relationship approved. The merchant can now submit charges inside your mandate.");
    setStep("ready");
  };

  const runCharge = async (amount = chargeAmount, customInvoice?: string) => {
    if (!selectedMandate) return;
    const invoice = customInvoice || invoiceId || newInvoice(merchant.id);
    const next = await send({
      mandateId: selectedMandate.id, merchantId: merchant.id, amount, invoiceId: invoice,
    }, `${merchant.name} checkout — ${content.plan}`);
    setError("");
    setMessage("");
    if (next?.ok) {
      setLastInvoice(invoice);
      setLastInvoiceAmount(amount);
    }
  };

  const copyCode = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Clipboard can be unavailable in sandboxed previews.
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const otherMerchants = state.merchants.filter((item) => item.id !== merchant.id);
  const overLimitAttempt = (selectedMandate?.maxAmount ?? merchant.price) + 25;
  const status = selectedMandate?.status;
  const isActive = status === "active";
  const isPaused = status === "paused";
  const isRevoked = status === "revoked";
  const merchantBalance = state.charges
    .filter(
      (charge) =>
        charge.merchantId === merchant.id &&
        charge.status === "confirmed" &&
        !charge.settled,
    )
    .reduce((sum, charge) => sum + charge.amount, 0);

  return (
    <div className="checkout-page" style={{ "--merchant-accent": merchant.accent } as React.CSSProperties}>
      <div className="forest-orb forest-orb--a" aria-hidden="true" />
      <div className="forest-orb forest-orb--b" aria-hidden="true" />

      <header className="checkout-header">
        <Link href="/" className="checkout-brand-back">
          <ArrowLeft size={15} /> MANDATE
        </Link>
        <div className="checkout-merchant-tabs" aria-label={live ? "Merchants" : "Demonstration merchants"}>
          {state.merchants.map((item) => (
            <Link
              key={item.id}
              href={`/checkout/${item.id}`}
              data-active={item.id === merchant.id}
            >
              <MerchantMark merchantId={item.id} size="sm" />
              {item.name}
            </Link>
          ))}
        </div>
        <span className="checkout-secure-pill">
          <ShieldCheck size={14} /> {live ? "Stellar testnet · Live" : "Browser simulation"}
        </span>
      </header>

      <div className="checkout-mode-note">
        {live ? "Testnet USDC only. The deployment signs transactions for the shared test account." :
          "This checkout runs locally. No Stellar transaction will be submitted."}
        {!live && liveConfigured && <button type="button" onClick={() => void useLiveAccount()}>Switch to live testnet</button>}
        {live && state.vault.available < chargeAmount && (
          <div role="status">
            Shared testnet vault has {money(state.vault.available, 2)} USDC available.
            {" "}<a href="https://horizon-testnet.stellar.org/transactions/646ea47f5a691d4c7067db71f6bfc9a13e7d4213181be97867577ed7a0eb00af/operations"
              target="_blank" rel="noreferrer">Inspect a previous ReelRank charge</a>
            {" "}or <Link href="/app?tour=1">choose the browser demo</Link>.
          </div>
        )}
        {pending && <div role="status">Unconfirmed invoice {pending.invoiceId} · {money(pending.amount, 2)} USDC
          <button type="button" disabled={busy} onClick={() => void send(pending, "Checkout recovery")}>
            {busy ? "Checking…" : checked ? "Retry same invoice" : "Check payment status"}
          </button>
        </div>}
      </div>
      <main className="checkout-layout">
        <section className="checkout-storefront">
          <div className="checkout-store-brand">
            <MerchantMark merchantId={merchant.id} size="lg" />
            <span>{merchant.name}</span>
          </div>
          <span className="checkout-eyebrow">{content.eyebrow}</span>
          <h1>{content.headline}</h1>
          <p className="checkout-sub">{content.sub}</p>

          <div className="checkout-plan-card">
            <div className="checkout-plan-top">
              <div>
                <span>{content.plan}</span>
                <strong>{money(merchant.price, 2)} <small>USDC</small></strong>
              </div>
              <span className="checkout-plan-cadence">{merchant.intervalLabel}</span>
            </div>
            <p>{content.planNote}</p>
            <ul>
              {content.features.map((feature) => (
                <li key={feature}>
                  <Check size={15} strokeWidth={2.8} /> {feature}
                </li>
              ))}
            </ul>
          </div>

          <div className="checkout-store-proof">
            <div>
              <Landmark size={16} />
              <span>
                <strong>Independent merchant identity</strong>
                <small>{merchant.payoutAddress} · USDC settlement</small>
              </span>
            </div>
            <div>
              <LockKeyhole size={16} />
              <span>
                <strong>No wallet credentials shared</strong>
                <small>MANDATE approves the billing relationship, not your keys.</small>
              </span>
            </div>
          </div>
        </section>

        <section className="checkout-widget" aria-label="Pay with MANDATE">
          <div className="checkout-widget-head">
            <div>
              <span>Checkout</span>
              <h2>{content.plan}</h2>
            </div>
            <div className="checkout-total">
              <span>Due today</span>
              <strong>{money(merchant.price, 2)} <small>USDC</small></strong>
            </div>
          </div>

          <div className="checkout-methods" role="group" aria-label="Payment method">
            <button type="button" className="checkout-method" disabled>
              <span className="checkout-radio" />
              <span>
                <strong>Existing payment method</strong>
                <small>Card ending 4242</small>
              </span>
              <em>Not connected</em>
            </button>
            <button type="button" className="checkout-method" data-active="true" aria-pressed="true">
              <span className="checkout-radio is-active"><i /></span>
              <span>
                <strong>Pay with MANDATE</strong>
                <small>Use a 16-digit payment authorization code</small>
              </span>
              <MandateLogo href="" compact />
            </button>
          </div>

          {step === "code" && (
            <div className="checkout-code-step">
              <label className="checkout-code-label" htmlFor="payment-code">
                Enter your payment code
              </label>
              <div className="checkout-code-input">
                <LockKeyhole size={17} />
                <input
                  id="payment-code"
                  value={code}
                  onChange={(event) => setCode(formatCodeInput(event.target.value))}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") lookupCode();
                  }}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="••••  ••••  ••••  ••••"
                  aria-describedby="code-help"
                />
              </div>
              <p id="code-help" className="checkout-code-help">
                A code identifies a pending or active mandate. It never gives {merchant.name} access
                to your wallet or the ability to withdraw funds.
              </p>
              {error && (
                <div className="checkout-alert checkout-alert--danger" role="alert">
                  <XCircle size={17} />
                  <span>{error}</span>
                </div>
              )}
              {message && (
                <div className="checkout-alert checkout-alert--info" role="status">
                  <Sparkles size={17} />
                  <span>{message}</span>
                </div>
              )}
              {result && <ChargeResultCard result={result} merchantName={merchant.name} />}
              <button
                type="button"
                className="btn btn-black checkout-continue"
                onClick={() => lookupCode()}
                disabled={code.replace(/\D/g, "").length !== 16}
              >
                Continue <ArrowRight size={16} />
              </button>

              <div className="checkout-demo-codes">
                <div className="checkout-demo-head">
                  <span>{live ? "Available codes" : "Demo codes"}</span>
                  <small>{live ? "Testnet USDC only" : "No real funds move"}</small>
                </div>
                {preferredActive && (
                  <button
                    type="button"
                    className="checkout-demo-code"
                    onClick={() => {
                      setCode(preferredActive.code);
                      setError("");
                      setResult(null);
                    }}
                  >
                    <span>
                      <strong>Active {merchant.name} code</strong>
                      <small>{money(preferredActive.maxAmount, 2)} USDC cap · {preferredActive.intervalLabel}</small>
                    </span>
                    <code>{preferredActive.code}</code>
                  </button>
                )}
                {pausedCode && (
                  <button
                    type="button"
                    className="checkout-demo-code"
                    onClick={() => {
                      setCode(pausedCode.code);
                      setError("");
                      setResult(null);
                    }}
                  >
                    <span>
                      <strong>Paused {merchant.name} code</strong>
                      <small>Use it to observe a paused-mandate rejection</small>
                    </span>
                    <code>{pausedCode.code}</code>
                  </button>
                )}
                <button type="button" className="checkout-demo-code checkout-demo-code--generate" disabled={creating || busy || !!pending} onClick={createDemoPending}>
                  <span>
                    <strong>{creating ? "Creating code…" : "Generate a pending code"}</strong>
                    <small>Test the full customer-approved activation flow</small>
                  </span>
                  <Sparkles size={17} />
                </button>
              </div>
            </div>
          )}

          {step === "activation" && selectedMandate && (
            <div className="checkout-activation">
              <div className="checkout-activation-head">
                <span className="checkout-activation-icon"><ShieldAlert size={20} /></span>
                <div>
                  <span>Activation request</span>
                  <h3>Approve this billing relationship?</h3>
                </div>
                <span className="status-pill status-pill--pending_activation">
                  <span className="status-dot" /> Your approval
                </span>
              </div>
              <p>
                {merchant.name} submitted payment code <code>{selectedMandate.code}</code> for a
                new subscription. The code alone cannot move money. You are approving the exact
                terms below.
              </p>

              <div className="checkout-activation-merchant">
                <MerchantMark merchantId={merchant.id} size="md" />
                <div>
                  <strong>{merchant.name}</strong>
                  <small>{merchant.product} · Settlement {merchant.payoutAddress}</small>
                </div>
                <span className="checkout-verified"><ShieldCheck size={14} /> Verified</span>
              </div>

              <dl className="checkout-activation-terms">
                <div>
                  <dt>Merchant</dt>
                  <dd>{merchant.name} <small>{merchant.payoutAddress}</small></dd>
                </div>
                <div>
                  <dt>Billing account reference</dt>
                  <dd>
                    <input
                      value={accountRef}
                      onChange={(event) => setAccountRef(event.target.value)}
                      aria-label="Billing account reference"
                    />
                  </dd>
                </div>
                <div>
                  <dt>Subscription identifier</dt>
                  <dd><code>{content.plan.toLowerCase().replace(/\s+/g, "_")}_{merchant.id}_001</code></dd>
                </div>
                <div>
                  <dt>Amount per charge</dt>
                  <dd><strong>{money(chargeAmount, 2)} USDC</strong></dd>
                </div>
                <div>
                  <dt>Frequency</dt>
                  <dd>{selectedMandate.intervalLabel}</dd>
                </div>
                <div>
                  <dt>Authorized duration</dt>
                  <dd>Until {longDate(selectedMandate.expiresAt)}</dd>
                </div>
                <div>
                  <dt>Funding source</dt>
                  <dd>MANDATE vault · {customerShort} <small>{money(state.vault.available, 2)} USDC available</small></dd>
                </div>
                <div>
                  <dt>Revocation</dt>
                  <dd>You can stop future charges at any time</dd>
                </div>
              </dl>

              <div className="checkout-activation-note">
                <ShieldCheck size={16} />
                <span>
                  Previously confirmed charges remain payable after revocation. Revoking a mandate
                  stops future collection but does not cancel the merchant&apos;s service automatically.
                </span>
              </div>

              <div className="checkout-activation-actions">
                <button type="button" className="btn btn-dark-ghost" disabled={busy} onClick={resetToCode}>
                  Decline request
                </button>
                <button type="button" className="btn btn-lime" onClick={approveActivation}>
                  <Check size={16} strokeWidth={2.8} /> Approve billing relationship
                </button>
              </div>
            </div>
          )}

          {step === "ready" && selectedMandate && (
            <div className="checkout-ready">
              <div className={`checkout-mandate-banner checkout-mandate-banner--${status ?? "active"}`}>
                <span className="checkout-mandate-icon">
                  {isActive ? <CheckCircle2 size={20} /> : isPaused ? <Pause size={19} /> : <CircleSlash2 size={19} />}
                </span>
                <div>
                  <span>Payment authorization</span>
                  <strong>
                    {merchant.name} · {selectedMandate.intervalLabel} · {money(selectedMandate.maxAmount, 2)} USDC cap
                  </strong>
                  <small>
                    {isActive
                      ? `Active · expires ${longDate(selectedMandate.expiresAt)}`
                      : isPaused
                        ? "Paused by the customer"
                        : status === "revoked"
                          ? "Revoked permanently"
                          : "No longer active"}
                  </small>
                </div>
                <StatusTag status={selectedMandate.status} />
              </div>

              {message && (
                <div className="checkout-alert checkout-alert--ok" role="status">
                  <CheckCircle2 size={17} />
                  <span>{message}</span>
                </div>
              )}

              <div className="checkout-mandate-code-row">
                <span>Payment code</span>
                <code>{selectedMandate.code}</code>
                <button type="button" className="circle-button circle-button--ghost" onClick={() => copyCode(selectedMandate.code)} aria-label="Copy payment code">
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                </button>
              </div>

              <div className="checkout-charge-box">
                <div>
                  <span>Charge request</span>
                  <strong>{money(chargeAmount, 2)} USDC</strong>
                  <small>{merchant.name} · {content.plan} · invoice {invoiceId}</small>
                </div>
                <button
                  type="button"
                  className="btn btn-black"
                  disabled={busy || !!pending} onClick={() => runCharge(chargeAmount)}
                >
                  <CreditCard size={16} /> Submit charge
                </button>
              </div>

              {result && <ChargeResultCard result={result} merchantName={merchant.name} />}

              <div className="checkout-test-grid">
                <div className="checkout-test-head">
                  <span>Try to break the mandate</span>
                  <small>Each attempt is recorded and can be verified in Activity</small>
                </div>
                <button
                  type="button"
                  className="checkout-test checkout-test--danger"
                  disabled={busy || !!pending} onClick={() => runCharge(overLimitAttempt)}
                >
                  <ShieldAlert size={17} />
                  <span>
                    <strong>Attempt {money(overLimitAttempt, 2)} USDC</strong>
                    <small>Above the {money(selectedMandate.maxAmount, 2)} USDC spending limit</small>
                  </span>
                </button>
                <button
                  type="button"
                  className="checkout-test"
                  disabled={busy || !!pending} onClick={() => runCharge(chargeAmount)}
                >
                  <RefreshCw size={17} />
                  <span>
                    <strong>Charge {money(chargeAmount, 2)} USDC again</strong>
                    <small>New invoice, same billing period — the contract should reject it</small>
                  </span>
                </button>
                {lastInvoice && (
                  <button
                    type="button"
                    className="checkout-test"
                    disabled={busy || !!pending} onClick={() => runCharge(lastInvoiceAmount ?? chargeAmount, lastInvoice)}
                  >
                    <RefreshCw size={17} />
                    <span>
                      <strong>Replay the last invoice</strong>
                      <small>{lastInvoice} was already paid</small>
                    </span>
                  </button>
                )}
              </div>

              <div className="checkout-lifecycle">
                <span>Customer controls</span>
                <div>
                  {isActive && (
                    <button
                      type="button"
                      className="btn btn-quiet btn-small"
                      onClick={async () => {
                        try {
                          await pauseMandate(selectedMandate.id);
                          setMessage("Future charges paused. Try submitting a charge to observe the rejection.");
                          setResult(null);
                        } catch (error) {
                          setError(error instanceof Error ? error.message : "Could not pause this mandate.");
                        }
                      }}
                    >
                      <Pause size={14} /> Pause
                    </button>
                  )}
                  {isPaused && (
                    <button
                      type="button"
                      className="btn btn-quiet btn-small"
                      onClick={async () => {
                        try {
                          await resumeMandate(selectedMandate.id);
                          setMessage("Mandate resumed.");
                          setResult(null);
                        } catch (error) {
                          setError(error instanceof Error ? error.message : "Could not resume this mandate.");
                        }
                      }}
                    >
                      <Play size={14} /> Resume
                    </button>
                  )}
                  {!isRevoked && (
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-small"
                      onClick={async () => {
                        try {
                          await revokeMandate(selectedMandate.id);
                          setMessage("Authorization revoked. Future charges are permanently blocked.");
                          setResult(null);
                        } catch (error) {
                          setError(error instanceof Error ? error.message : "Could not revoke this mandate.");
                        }
                      }}
                    >
                      <CircleSlash2 size={14} /> Revoke
                    </button>
                  )}
                </div>
              </div>

              <button type="button" className="checkout-use-another" disabled={busy} onClick={resetToCode}>
                <ArrowLeft size={14} /> Use a different payment code
              </button>
            </div>
          )}

          <footer className="checkout-widget-foot">
            <span><ShieldCheck size={14} /> Protected by MANDATE</span>
            <Link href="/app/activity" target="_blank">
              Inspect activity <ExternalLink size={12} />
            </Link>
          </footer>
        </section>
      </main>

      <div className="checkout-bottom-note">
        <span><LockKeyhole size={14} /> {merchant.name} never receives your private wallet credentials.</span>
        <span>
          Merchant balance after settled obligations: <strong>{money(merchantBalance, 2)} USDC outstanding</strong>
        </span>
        <Link href="/">{live ? "Explore MANDATE merchants" : "Explore other MANDATE demos"} <ArrowRight size={14} /></Link>
      </div>

      <div className="checkout-other-merchants">
        <span>{live ? "Visit another merchant" : "Visit another demonstration merchant"}</span>
        {otherMerchants.map((item) => (
          <Link key={item.id} href={`/checkout/${item.id}`}>
            <MerchantMark merchantId={item.id} size="sm" /> {item.name} · {item.price} USDC
          </Link>
        ))}
      </div>
    </div>
  );
}

function StatusTag({ status }: { status: Mandate["status"] }) {
  const label =
    status === "active"
      ? "Active"
      : status === "paused"
        ? "Paused"
        : status === "pending_activation"
          ? "Pending"
          : status === "revoked"
            ? "Revoked"
            : status === "expired"
              ? "Expired"
              : "Completed";
  return (
    <span className={`status-pill status-pill--${status.replace(/_/g, "-")}`}>
      <span className="status-dot" /> {label}
    </span>
  );
}


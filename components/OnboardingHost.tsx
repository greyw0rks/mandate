"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CircleDollarSign,
  CreditCard,
  ExternalLink,
  Loader2,
  LockKeyhole,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { MandateMark } from "./Brand";
import { OPEN_CREATE_EVENT, OPEN_WALKTHROUGH_EVENT } from "@/lib/events";
import {
  readOnboardingRecord,
  writeOnboardingRecord,
  type AccountChoice,
} from "@/lib/onboarding";
import { DEMO_STARTING_BALANCE } from "@/lib/data";
import { shortAddress, usd } from "@/lib/format";
import { useMandate } from "@/lib/store";
import { useWallet } from "@/lib/wallet";

const STEP_COUNT = 4;

export function OnboardingHost() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    hydrated: ledgerHydrated,
    mode,
    accountChoice,
    liveConfigured,
    chainReady,
    enterDemoAccount,
    useLiveAccount,
  } = useMandate();
  const {
    wallet,
    hydrated: walletHydrated,
    connecting,
    error: walletError,
    connect,
    disconnect,
    clearError,
  } = useWallet();

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [choice, setChoice] = useState<AccountChoice | null>(null);
  const [liveNotice, setLiveNotice] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const choiceRef = useRef<AccountChoice | null>(null);
  const launchedRef = useRef(false);
  const hydrated = ledgerHydrated && walletHydrated;

  useEffect(() => {
    choiceRef.current = choice;
  }, [choice]);

  const openTour = useCallback(() => {
    setChoice(accountChoice === "demo" ? "demo" : wallet ? "wallet" : null);
    setStep(0);
    setLiveNotice("");
    clearError();
    setOpen(true);
  }, [accountChoice, wallet, clearError]);

  const closeTour = useCallback((status: "completed" | "dismissed") => {
    const existing = readOnboardingRecord();
    const now = new Date().toISOString();
    writeOnboardingRecord({
      version: 1,
      choice: choiceRef.current ?? existing?.choice,
      completedAt:
        status === "completed" ? now : existing?.completedAt,
      dismissedAt:
        status === "dismissed" ? now : existing?.dismissedAt,
    });
    setOpen(false);
  }, []);

  useEffect(() => {
    const onOpen = () => openTour();
    window.addEventListener(OPEN_WALKTHROUGH_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_WALKTHROUGH_EVENT, onOpen);
  }, [openTour]);

  useEffect(() => {
    if (!hydrated || !chainReady || launchedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const forceTour = params.get("tour") === "1";
    const record = readOnboardingRecord();
    const firstRun =
      pathname === "/app" && !record?.completedAt && !record?.dismissedAt;
    if (!firstRun && !forceTour) return;
    launchedRef.current = true;
    if (forceTour) {
      params.delete("tour");
      const query = params.toString();
      window.history.replaceState(
        {},
        "",
        `${pathname}${query ? `?${query}` : ""}`,
      );
    }
    openTour();
  }, [hydrated, chainReady, pathname, openTour]);

  useEffect(() => {
    if (!open) return;
    if (accountChoice === "demo") setChoice("demo");
  }, [accountChoice, open]);

  useEffect(() => {
    if (!open) return;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    returnFocusRef.current = previous;
    document.body.classList.add("onboarding-open");
    const focusTimer = window.setTimeout(() => dialogRef.current?.focus(), 0);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeTour("dismissed");
        return;
      }
      if (event.key !== "Tab") return;
      const root = dialogRef.current;
      if (!root) return;
      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === root)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.classList.remove("onboarding-open");
      window.removeEventListener("keydown", onKey);
      returnFocusRef.current?.focus?.();
    };
  }, [open, closeTour]);

  const handleDemo = () => {
    clearError();
    setLiveNotice("");
    enterDemoAccount();
    setChoice("demo");
  };

  const handleWallet = async () => {
    clearError();
    setLiveNotice("");
    let connection = wallet;
    if (!connection) {
      connection = await connect();
    }
    if (!connection) return;
    setChoice("wallet");
    const result = await useLiveAccount();
    if (!result.ok) {
      setLiveNotice(
        liveConfigured
          ? result.error ??
              "Live Stellar testnet could not be reached. Retry the sync, or continue with the demo account."
          : "Wallet linked. Live Stellar testnet is not configured on this deployment, so the demo ledger stays active.",
      );
    }
  };

  const completeAndRun = (action: () => void) => {
    closeTour("completed");
    window.setTimeout(action, 0);
  };

  const openBuilder = () =>
    completeAndRun(() => {
      if (pathname === "/app") {
        window.dispatchEvent(new Event(OPEN_CREATE_EVENT));
      } else {
        router.push("/app?create=1");
      }
    });

  const openCheckout = () =>
    completeAndRun(() => router.push("/checkout/reel"));

  const openSettlement = () =>
    completeAndRun(() => router.push("/settlement"));

  if (!open) return null;

  const walletMessage = walletError ?? "";
  const walletButtonDisabled =
    connecting || (Boolean(wallet) && choice === "wallet");

  return (
    <div
      className="onboarding-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeTour("dismissed");
      }}
    >
      <div
        className="onboarding-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        tabIndex={-1}
        ref={dialogRef}
      >
        <div className="onboarding-grain" aria-hidden="true" />

        <header className="onboarding-head">
          <div className="onboarding-brand">
            <span className="onboarding-brand-mark">
              <MandateMark size={21} />
            </span>
            <div>
              <span>MANDATE</span>
              <small>First-time walkthrough</small>
            </div>
          </div>
          <div
            className="onboarding-progress"
            aria-label={`Step ${step + 1} of ${STEP_COUNT}`}
          >
            {Array.from({ length: STEP_COUNT }, (_, index) => (
              <span key={index} data-active={index <= step} />
            ))}
          </div>
          <button
            type="button"
            className="onboarding-close"
            aria-label="Close walkthrough"
            onClick={() => closeTour("dismissed")}
          >
            <X size={18} />
          </button>
        </header>

        <div className="onboarding-body" key={step}>
          <span className="onboarding-eyebrow">
            Step {step + 1} of {STEP_COUNT}
          </span>

          {step === 0 && (
            <>
              <h2 id="onboarding-title">Try MANDATE your way.</h2>
              <p className="onboarding-lead">
                Connect a Stellar testnet wallet, or explore the complete flow with
                the seeded demo account. You can switch later from your profile
                menu.
              </p>

              <div className="onboarding-account-status">
                <span>
                  <i className="online-dot" />{" "}
                  {mode === "live"
                    ? "Live Stellar testnet ledger"
                    : "Demo ledger · no real funds"}
                </span>
                {wallet ? <code>{shortAddress(wallet.address)}</code> : null}
                {!wallet && walletMessage ? (
                  <code>Wallet not connected</code>
                ) : null}
              </div>

              {walletMessage && (
                <div
                  className="onboarding-alert onboarding-alert--danger"
                  role="alert"
                >
                  <XCircle size={17} />
                  <span>{walletMessage}</span>
                </div>
              )}

              {liveNotice && (
                <div
                  className="onboarding-alert onboarding-alert--info"
                  role="status"
                >
                  <Sparkles size={17} />
                  <span>{liveNotice}</span>
                </div>
              )}

              <div className="onboarding-choice-grid">
                <div
                  className="onboarding-choice"
                  data-active={choice === "wallet"}
                >
                  <span className="onboarding-choice-icon">
                    <Wallet size={21} />
                  </span>
                  <div className="onboarding-choice-copy">
                    <span className="onboarding-choice-kicker">
                      Stellar testnet
                    </span>
                    <strong>Connect Freighter</strong>
                    <p>
                      Link your wallet, verify you are on testnet and use that
                      identity while you try the live ledger.
                    </p>
                    {wallet ? (
                      <span className="onboarding-wallet-chip">
                        <Check size={13} />
                        {shortAddress(wallet.address)} · {wallet.network || "TESTNET"}
                      </span>
                    ) : (
                      <span className="onboarding-choice-note">
                        No extension? Use the demo account instead.
                      </span>
                    )}
                  </div>
                  <div className="onboarding-choice-actions">
                    <button
                      type="button"
                      className={
                        wallet && choice === "wallet"
                          ? "btn btn-lime btn-small"
                          : "btn btn-glass btn-small"
                      }
                      onClick={() => void handleWallet()}
                      disabled={walletButtonDisabled}
                    >
                      {connecting ? (
                        <>
                          <Loader2 size={14} className="spin" /> Waiting for
                          Freighter…
                        </>
                      ) : wallet && choice === "wallet" ? (
                        <>
                          <Check size={14} /> Wallet selected
                        </>
                      ) : wallet ? (
                        <>
                          <Wallet size={14} /> Use linked wallet
                        </>
                      ) : (
                        <>
                          <Wallet size={14} /> Connect Freighter
                        </>
                      )}
                    </button>
                    {wallet ? (
                      <button
                        type="button"
                        className="onboarding-text-link"
                        onClick={() => {
                          disconnect();
                          if (choice === "wallet") setChoice(null);
                          setLiveNotice("");
                        }}
                      >
                        Disconnect
                      </button>
                    ) : (
                      <a
                        className="onboarding-text-link"
                        href="https://www.freighter.app/"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Install Freighter <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                </div>

                <div
                  className="onboarding-choice"
                  data-active={choice === "demo"}
                >
                  <span className="onboarding-choice-icon onboarding-choice-icon--demo">
                    <Sparkles size={21} />
                  </span>
                  <div className="onboarding-choice-copy">
                    <span className="onboarding-choice-kicker">
                      No extension needed
                    </span>
                    <strong>Use the demo account</strong>
                    <p>
                      Start with a funded vault and ReelRank, Quill and Stack
                      already seeded. Perfect for trying every rule immediately.
                    </p>
                    <span className="onboarding-choice-note">
                      Stored in this browser · nothing moves onchain in demo mode.
                    </span>
                  </div>
                  <div className="onboarding-choice-actions">
                    <button
                      type="button"
                      className={
                        choice === "demo"
                          ? "btn btn-lime btn-small"
                          : "btn btn-glass btn-small"
                      }
                      onClick={handleDemo}
                    >
                      {choice === "demo" ? (
                        <>
                          <Check size={14} /> Demo account selected
                        </>
                      ) : (
                        <>
                          <Sparkles size={14} /> Use demo account
                        </>
                      )}
                    </button>
                    <span className="onboarding-choice-footnote">
                      {usd(DEMO_STARTING_BALANCE, 0)} starting balance
                    </span>
                  </div>
                </div>
              </div>

              <p className="onboarding-fineprint">
                Wallet connection links your Freighter testnet address for this
                demo. Testnet transactions are signed by the deployment&apos;s
                configured testnet service.
              </p>
            </>
          )}

          {step === 1 && (
            <>
              <h2 id="onboarding-title">
                Set the rules before the money moves.
              </h2>
              <p className="onboarding-lead">
                A payment code is not a blank cheque. Choose the merchant, the
                maximum charge, the billing period and how long the permission
                lasts. Every later charge is checked against these terms.
              </p>

              <div className="onboarding-preview">
                <div className="onboarding-preview-head">
                  <span className="onboarding-preview-icon">
                    <LockKeyhole size={18} />
                  </span>
                  <div>
                    <strong>ReelRank Plus</strong>
                    <small>Example payment mandate</small>
                  </div>
                  <span className="onboarding-preview-tag">15.00 USDC</span>
                </div>
                <dl className="onboarding-preview-grid">
                  <div>
                    <dt>Merchant</dt>
                    <dd>ReelRank</dd>
                  </div>
                  <div>
                    <dt>Maximum per charge</dt>
                    <dd>15.00 USDC</dd>
                  </div>
                  <div>
                    <dt>Billing period</dt>
                    <dd>Once per UTC calendar month</dd>
                  </div>
                  <div>
                    <dt>Expires</dt>
                    <dd>12 months from today</dd>
                  </div>
                </dl>
                <div className="onboarding-preview-code">
                  <span>Generated payment code</span>
                  <code>8392 7192 4821 9302</code>
                </div>
              </div>

              <div className="onboarding-step-action">
                <button
                  type="button"
                  className="btn btn-lime btn-large"
                  onClick={openBuilder}
                >
                  <CreditCard size={17} /> Open the payment code builder
                </button>
                <span>
                  Creates a fresh code in the {mode === "live" ? "live testnet" : "demo"} ledger.
                </span>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h2 id="onboarding-title">
                Watch $15 pass. Watch $40 fail.
              </h2>
              <p className="onboarding-lead">
                At ReelRank checkout, enter the payment code and approve the
                billing relationship. MANDATE validates each charge against the
                mandate — and the Soroban contract refuses anything outside it.
              </p>

              <div className="onboarding-rule-demo">
                <div className="onboarding-rule-row" data-result="ok">
                  <span className="onboarding-rule-icon">
                    <CheckCircle2 size={18} />
                  </span>
                  <div>
                    <strong>15.00 USDC · ReelRank Plus</strong>
                    <small>Within the cap and billing period</small>
                  </div>
                  <span className="onboarding-result-pill">Approved</span>
                </div>
                <div className="onboarding-rule-row" data-result="blocked">
                  <span className="onboarding-rule-icon">
                    <ShieldCheck size={18} />
                  </span>
                  <div>
                    <strong>40.00 USDC · ReelRank Plus</strong>
                    <small>Exceeds the 15.00 USDC per-charge limit</small>
                  </div>
                  <span className="onboarding-result-pill">
                    Declined · over_limit
                  </span>
                </div>
              </div>

              <div className="onboarding-step-action">
                <button
                  type="button"
                  className="btn btn-lime btn-large"
                  onClick={openCheckout}
                >
                  <CreditCard size={17} /> Open ReelRank checkout
                </button>
                <span>
                  ReelRank is a demonstration merchant. No real funds move.
                </span>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h2 id="onboarding-title">
                Follow the money to settlement.
              </h2>
              <p className="onboarding-lead">
                Each confirmed charge credits that merchant&apos;s entitlement.
                Settlement Explorer aggregates the balances and settles multiple
                merchants in a single Stellar payout transaction.
              </p>

              <div className="onboarding-settlement-flow">
                <div className="onboarding-flow-node">
                  <ReceiptText size={18} />
                  <div>
                    <strong>Charge receipts</strong>
                    <small>15.00 USDC · confirmed</small>
                  </div>
                </div>
                <ArrowRight size={16} className="onboarding-flow-arrow" />
                <div className="onboarding-flow-node">
                  <CircleDollarSign size={18} />
                  <div>
                    <strong>Merchant balances</strong>
                    <small>Aggregated entitlements</small>
                  </div>
                </div>
                <ArrowRight size={16} className="onboarding-flow-arrow" />
                <div className="onboarding-flow-node onboarding-flow-node--accent">
                  <ShieldCheck size={18} />
                  <div>
                    <strong>One payout batch</strong>
                    <small>Stellar testnet settlement</small>
                  </div>
                </div>
              </div>

              <div className="onboarding-step-action">
                <button
                  type="button"
                  className="btn btn-lime btn-large"
                  onClick={openSettlement}
                >
                  <CircleDollarSign size={17} /> Open Settlement Explorer
                </button>
                <span>
                  Inspect receipts, merchant balances and consolidated payouts.
                </span>
              </div>
            </>
          )}
        </div>

        <footer className="onboarding-foot">
          <button
            type="button"
            className="onboarding-skip"
            onClick={() => closeTour("dismissed")}
          >
            Skip walkthrough
          </button>
          <div className="onboarding-foot-actions">
            {step > 0 && (
              <button
                type="button"
                className="btn btn-glass"
                onClick={() => setStep((value) => Math.max(0, value - 1))}
              >
                <ArrowLeft size={15} /> Back
              </button>
            )}
            {step === 0 && (
              <button
                type="button"
                className="btn btn-lime"
                disabled={!choice}
                onClick={() => setStep(1)}
              >
                {choice ? "Continue" : "Choose an account"} <ArrowRight size={15} />
              </button>
            )}
            {step > 0 && step < STEP_COUNT - 1 && (
              <button
                type="button"
                className="btn btn-lime"
                onClick={() => setStep((value) => Math.min(STEP_COUNT - 1, value + 1))}
              >
                Next <ArrowRight size={15} />
              </button>
            )}
            {step === STEP_COUNT - 1 && (
              <button
                type="button"
                className="btn btn-glass"
                onClick={() => closeTour("completed")}
              >
                <Check size={15} /> Finish
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}

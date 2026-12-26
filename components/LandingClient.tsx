"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Ban,
  Bot,
  Check,
  CheckCircle2,
  CircleSlash2,
  CreditCard,
  ExternalLink,
  FileCheck2,
  FolderLock,
  KeyRound,
  Landmark,
  Layers3,
  LockKeyhole,
  Menu,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";
import { MandateLogo } from "./Brand";
import { HeroCredential } from "./PaymentCredential";
import { PaymentSimulator } from "./PaymentSimulator";
import { SubscriptionPreview } from "./SubscriptionPreview";
import { AgentDemo } from "./AgentDemo";
import { SettlementDemo } from "./SettlementDemo";
import { DeveloperCode } from "./DeveloperCode";

const NAV_LINKS = [
  { label: "Product", href: "#product" },
  { label: "How it works", href: "#how" },
  { label: "Merchants", href: "#merchants" },
  { label: "Agents", href: "#agents" },
  { label: "Developers", href: "#developers" },
];

const HOW_STEPS = [
  {
    number: "01",
    title: "Fund",
    copy: "Deposit supported assets into your payment vault.",
    icon: <Wallet size={20} />,
    detail: "1,250.00 USDC available",
  },
  {
    number: "02",
    title: "Define",
    copy: "Choose the merchant, spending limit, frequency and expiration.",
    icon: <SlidersHorizontal size={20} />,
    detail: "15 USDC · Monthly · 2036",
  },
  {
    number: "03",
    title: "Connect",
    copy: "Enter your payment code at a participating checkout and approve the billing relationship.",
    icon: <CreditCard size={20} />,
    detail: "8392 7192 4821 9302",
  },
  {
    number: "04",
    title: "Pay",
    copy: "Future authorized payments are processed automatically within your rules.",
    icon: <CheckCircle2 size={20} />,
    detail: "Confirmed inside the mandate",
  },
];

const SECURITY_POINTS = [
  {
    title: "Onchain spending enforcement",
    copy: "Limits are checked by the contract before funds move, not by the merchant's frontend.",
    icon: <ShieldCheck size={17} />,
  },
  {
    title: "Merchant-specific authorization",
    copy: "A code bound to ReelRank cannot be presented by a different settlement address.",
    icon: <Landmark size={17} />,
  },
  {
    title: "Payment code protection",
    copy: "The numerical code identifies a pending mandate. It is never sufficient on its own to withdraw funds.",
    icon: <KeyRound size={17} />,
  },
  {
    title: "Independent withdrawal",
    copy: "Available vault funds remain yours. Upcoming commitments are forecasts, not hidden locks.",
    icon: <FolderLock size={17} />,
  },
  {
    title: "Duplicate payment prevention",
    copy: "An invoice and billing period can be recorded once. Retries return the original result.",
    icon: <RefreshCw size={17} />,
  },
  {
    title: "Revocation",
    copy: "Revoking a mandate blocks every future charge immediately. Confirmed charges stay payable.",
    icon: <CircleSlash2 size={17} />,
  },
  {
    title: "Merchant-specific settlement",
    copy: "Confirmed charges credit the intended merchant entitlement and settle to its registered address.",
    icon: <Layers3 size={17} />,
  },
  {
    title: "Contract verification",
    copy: "Every state transition emits an event so balances can be reconciled independently.",
    icon: <FileCheck2 size={17} />,
  },
  {
    title: "Testnet limitations",
    copy: "This demo runs against Stellar testnet when live mode is configured, with a browser fallback otherwise. No real funds are at risk.",
    icon: <ShieldAlert size={17} />,
  },
];

export function LandingClient() {
  const [activeNav, setActiveNav] = useState("Product");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeStep, setActiveStep] = useState(0);

  return (
    <div className="landing-page">
      <div className="forest-orb forest-orb--landing-a" aria-hidden="true" />
      <div className="forest-orb forest-orb--landing-b" aria-hidden="true" />

      <header className="landing-nav-wrap">
        <nav className="landing-nav" aria-label="Primary">
          <MandateLogo href="/" tone="light" />

          <div className="landing-nav-links">
            {NAV_LINKS.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="landing-nav-link"
                data-active={activeNav === link.label}
                onClick={() => setActiveNav(link.label)}
              >
                {link.label}
              </a>
            ))}
          </div>

          <div className="landing-nav-actions">
            <Link href="/docs" className="landing-nav-docs">
              Documentation
            </Link>
            <Link href="/app" className="landing-launch">
              Launch app <ArrowUpRight size={15} />
            </Link>
          </div>

          <button
            type="button"
            className="landing-mobile-toggle"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((value) => !value)}
          >
            {mobileOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </nav>

        {mobileOpen && (
          <div className="landing-mobile-menu">
            {NAV_LINKS.map((link) => (
              <a
                key={link.label}
                href={link.href}
                onClick={() => {
                  setActiveNav(link.label);
                  setMobileOpen(false);
                }}
              >
                {link.label}
              </a>
            ))}
            <Link href="/docs" onClick={() => setMobileOpen(false)}>
              Documentation
            </Link>
            <Link href="/app" className="mobile-launch" onClick={() => setMobileOpen(false)}>
              Launch app <ArrowUpRight size={15} />
            </Link>
          </div>
        )}
      </header>

      <main>
        <section className="hero-shell" id="product">
          <div className="hero-shell-tex" aria-hidden="true" />
          <div className="hero-grid">
            <div className="hero-copy">
              <h1>
                Let them charge you.
                <span>On your terms.</span>
              </h1>
              <p className="hero-sub">
                Create a payment code, choose who can use it and decide exactly how much they can
                charge. For subscriptions, businesses and AI agents.
              </p>
              <div className="hero-actions">
                <Link href="/app?tour=1" className="btn btn-black btn-large">
                  Take the guided tour <ArrowRight size={17} />
                </Link>
                <Link href="/checkout/reel" className="btn btn-glass btn-large">
                  Verify on Stellar testnet <ArrowUpRight size={17} />
                </Link>
              </div>
              <div className="hero-support">
                <span className="hero-network">
                  <i className="online-dot" /> Built on Stellar · Testnet available
                </span>
                <span className="hero-support-note">
                  Connect Freighter on testnet or use the seeded demo account
                </span>
              </div>
              <div className="hero-trust-row">
                <span><Check size={14} /> Merchant-specific codes</span>
                <span><Check size={14} /> Onchain spending limits</span>
                <span><Check size={14} /> Revoke anytime</span>
              </div>
            </div>
            <div className="hero-visual">
              <HeroCredential />
            </div>
          </div>
        </section>

        <section className="landing-section simulator-section">
          <div className="section-head section-head--split">
            <h2>You set the rules.</h2>
            <p>
              Select a merchant, set a limit and try to charge the code. Watch an authorized
              payment pass, then watch an over-limit request stop with the balance unchanged.
            </p>
          </div>
          <PaymentSimulator />
        </section>

        <section className="landing-section how-section" id="how">
          <div className="section-head section-head--split">
            <h2>One approval. A relationship that lasts.</h2>
            <p>
              A payment code is not a blank cheque. It is a small, readable agreement that travels
              with every charge.
            </p>
          </div>

          <div className="how-track" aria-hidden="true">
            <span className="how-track-line" />
            <span
              className="how-track-credential"
              style={{ left: `${(activeStep + 0.5) * 25}%` }}
            >
              <span className="how-track-mark">
                <LockKeyhole size={13} />
              </span>
              MANDATE
            </span>
          </div>

          <div className="how-grid">
            {HOW_STEPS.map((step, index) => (
              <button
                key={step.number}
                type="button"
                className="how-card"
                data-active={activeStep === index}
                onClick={() => setActiveStep(index)}
                aria-pressed={activeStep === index}
              >
                <span className="how-card-top">
                  <span className="how-number">{step.number}</span>
                  <span className="how-icon">{step.icon}</span>
                </span>
                <strong>{step.title}</strong>
                <p>{step.copy}</p>
                <span className="how-detail">
                  <ShieldCheck size={13} /> {step.detail}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="landing-section subscription-section">
          <div className="section-head section-head--split">
            <h2>Every subscription answers to you.</h2>
            <p>
              Select a subscription to see exactly what it can charge, when, and against which
              rules. Pause it, edit the limit or revoke it without leaving the page.
            </p>
          </div>
          <SubscriptionPreview />
        </section>

        <section className="landing-section agents-section" id="agents">
          <div className="agents-band">
            <div className="section-head section-head--split agents-head">
              <h2>Give your agent a budget. Keep control of your money.</h2>
              <p>
                Agents can buy what they need inside a permission you define. They never receive
                unrestricted access to your vault.
              </p>
            </div>
            <AgentDemo />
          </div>
        </section>

        <section className="landing-section settlement-section" id="merchants">
          <div className="section-head section-head--split">
            <h2>Hundreds of payments. One clear statement.</h2>
            <p>
              Individual charges credit merchant entitlements. A settlement batch turns those
              obligations into registered payouts without losing the thread back to each payment.
            </p>
          </div>
          <SettlementDemo />
        </section>

        <section className="landing-section developers-section" id="developers">
          <div className="section-head section-head--split">
            <h2>Add MANDATE to your checkout.</h2>
            <p>
              A small SDK and a handful of endpoints. Accept a payment code, request activation and
              submit charges that the contract validates before any money moves.
            </p>
          </div>
          <div className="developers-layout">
            <DeveloperCode />
            <aside className="dev-side">
              <div className="dev-side-head">
                <span className="soft-chip">
                  <ShieldCheck size={14} /> Sandbox ready
                </span>
                <h3>One integration, three surfaces.</h3>
                <p>
                  Checkout for customers, recurring billing for merchants, and bounded purchasing
                  for agents all share the same authorization model.
                </p>
              </div>
              <div className="dev-api-list">
                <div>
                  <span className="dev-method">POST</span>
                  <code>/v1/mandates</code>
                  <small>Create authorization</small>
                </div>
                <div>
                  <span className="dev-method">POST</span>
                  <code>/v1/charges</code>
                  <small>Submit a payment</small>
                </div>
                <div>
                  <span className="dev-method">POST</span>
                  <code>/v1/agents</code>
                  <small>Register an agent</small>
                </div>
                <div>
                  <span className="dev-method">POST</span>
                  <code>/v1/settlements/claim</code>
                  <small>Collect merchant funds</small>
                </div>
              </div>
              <div className="dev-packages">
                {["@mandate/sdk", "@mandate/checkout", "@mandate/react", "@mandate/agent", "@mandate/mcp"].map(
                  (item) => (
                    <span key={item}>{item}</span>
                  ),
                )}
              </div>
              <div className="dev-side-actions">
                <Link href="/docs" className="btn btn-lime">
                  Read documentation <ArrowRight size={15} />
                </Link>
                <Link href="/checkout/reel" className="btn btn-dark-ghost">
                  Open sandbox
                </Link>
                <a
                  href="https://github.com/stellar"
                  target="_blank"
                  rel="noreferrer"
                  className="dev-github-link"
                >
                  Explore GitHub <ExternalLink size={14} />
                </a>
              </div>
            </aside>
          </div>
        </section>

        <section className="landing-section security-section" id="security">
          <div className="section-head section-head--split">
            <h2>See what your approval actually allows.</h2>
            <p>
              Every rule is legible before you approve it and visible again at the moment a charge is
              attempted. The contract is the final authority, not the checkout page.
            </p>
          </div>
          <div className="security-layout">
            <div className="security-points">
              {SECURITY_POINTS.map((point) => (
                <div key={point.title} className="security-point">
                  <span className="security-point-icon">{point.icon}</span>
                  <div>
                    <strong>{point.title}</strong>
                    <p>{point.copy}</p>
                  </div>
                </div>
              ))}
            </div>
            <aside className="security-invariant">
              <div className="invariant-head">
                <span className="invariant-icon">
                  <ShieldCheck size={19} />
                </span>
                <div>
                  <span>Accounting invariant</span>
                  <strong>Every asset belongs to one bucket.</strong>
                </div>
              </div>
              <div className="invariant-formula">
                <span><i>V</i></span>
                <em>=</em>
                <span><b>C</b><small>available</small></span>
                <em>+</em>
                <span><b>M</b><small>merchant</small></span>
                <em>+</em>
                <span><b>F</b><small>fees</small></span>
                <em>+</em>
                <span><b>R</b><small>reserved</small></span>
              </div>
              <p>
                Vault assets equal customer balances, outstanding merchant entitlements, accrued
                platform fees and separately reserved funds. A successful charge updates all
                affected buckets atomically.
              </p>
              <div className="invariant-status">
                <span>
                  <i className="online-dot" /> Reconciled · 0 drift
                </span>
                <span>USDC · Stellar</span>
              </div>
              <div className="invariant-links">
                <Link href="/settlement">
                  <ScrollText size={15} /> Settlement Explorer
                </Link>
                <Link href="/developers">
                  <KeyRound size={15} /> Developer platform
                </Link>
                <Link href="/docs">
                  <FileCheck2 size={15} /> Security notes
                </Link>
              </div>
            </aside>
          </div>
        </section>

        <section className="final-cta">
          <div className="final-cta-ring" aria-hidden="true" />
          <div className="final-cta-copy">
            <h2>Your money already has an owner.</h2>
            <p>Give businesses and agents permission to spend it under rules you control.</p>
            <div className="final-cta-actions">
              <Link href="/app?create=1" className="btn btn-black btn-large">
                Create your first mandate <ArrowRight size={17} />
              </Link>
              <Link href="/settlement" className="btn btn-glass btn-large">
                <Layers3 size={17} /> Open Settlement Explorer
              </Link>
            </div>
          </div>
          <div className="final-cta-seal" aria-hidden="true">
            <span className="final-seal-ring final-seal-ring--one" />
            <span className="final-seal-ring final-seal-ring--two" />
            <Sparkles size={32} />
            <small>Payments<br />on your terms.</small>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="footer-main">
          <div className="footer-brand">
            <MandateLogo href="/" tone="light" />
            <p>
              Programmable payment permissions and consolidated merchant settlement on Stellar.
            </p>
          </div>
          <div className="footer-columns">
            <div>
              <span>Product</span>
              <Link href="/app">Consumer app</Link>
              <Link href="/merchant">Merchant dashboard</Link>
              <Link href="/agents">Agent console</Link>
              <Link href="/settlement">Settlement Explorer</Link>
            </div>
            <div>
              <span>Build</span>
              <Link href="/developers">Developer platform</Link>
              <Link href="/docs">Documentation</Link>
              <Link href="/checkout/reel">Checkout sandbox</Link>
              <Link href="/docs#contracts">Contract notes</Link>
            </div>
            <div>
              <span>Network</span>
              <span className="footer-static">Stellar testnet</span>
              <span className="footer-static">USDC settlement</span>
              <span className="footer-static">Soroban enforcement</span>
              <a href="https://github.com/stellar" target="_blank" rel="noreferrer">
                GitHub <ExternalLink size={12} />
              </a>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>Built for Stellar Hacks: Full Orbit · Demonstration environment</span>
          <span>MANDATE · Payments on your terms.</span>
        </div>
      </footer>
    </div>
  );
}

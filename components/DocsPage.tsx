import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bot,
  Check,
  Code2,
  FileCheck2,
  Globe2,
  KeyRound,
  Landmark,
  Layers3,
  LockKeyhole,
  ShieldCheck,
  Terminal,
  Webhook,
} from "lucide-react";
import { MandateLogo } from "./Brand";
import deployment from "@/deployment.json";

const DOC_NAV = [
  { label: "Quickstart", href: "#quickstart" },
  { label: "Payment codes", href: "#payment-codes" },
  { label: "API reference", href: "#api" },
  { label: "Webhooks", href: "#webhooks" },
  { label: "Agent budgets", href: "#agents" },
  { label: "Contracts", href: "#contracts" },
  { label: "Security", href: "#security" },
];

const API_ROWS = [
  ["GET", "/api/v1/me", "Resolve the calling key, merchant and scopes"],
  ["GET, POST", "/api/v1/mandates", "List or create payment mandates"],
  ["GET, PATCH", "/api/v1/mandates/:id", "Retrieve or update permissions and status"],
  ["POST", "/api/v1/mandates/:id/renewal", "Customer approves a renewal charge"],
  ["POST", "/api/v1/activations", "Request merchant binding for a payment code"],
  ["POST", "/api/v1/activations/:id/approve", "Customer approves binding"],
  ["GET, POST", "/api/v1/charges", "List charges or submit a payment request (idempotent by invoiceId)"],
  ["GET", "/api/v1/charges/:id", "Retrieve payment result"],
  ["POST", "/api/v1/mandates/:id/pause", "Pause future charges"],
  ["POST", "/api/v1/mandates/:id/resume", "Resume paused collection"],
  ["POST", "/api/v1/mandates/:id/revoke", "Permanently revoke"],
  ["GET", "/api/v1/settlements", "List settlement batches"],
  ["POST", "/api/v1/settlements/claim", "Claim merchant funds independently"],
  ["POST", "/api/v1/settlements/batch", "Settle multiple merchants (operator only)"],
  ["GET", "/api/v1/settlements/automation", "Read scheduled settlement status and last run"],
  ["GET, POST", "/api/v1/agents", "List or register a capped agent"],
  ["GET", "/api/v1/agents/:id/budget", "Retrieve remaining agent budget"],
  ["POST", "/api/v1/agents/:id/purchase", "Submit an agent purchase request"],
  ["POST", "/api/v1/agents/:id/approve", "Owner approves a queued purchase (operator)"],
  ["POST", "/api/v1/agents/:id/decline", "Owner declines a queued purchase (operator)"],
  ["POST", "/api/v1/agents/:id/revoke", "Revoke an agent and its child mandates (operator)"],
  ["GET", "/api/v1/webhooks", "List registered webhook endpoints"],
  ["POST", "/api/v1/webhooks", "Register a signed webhook endpoint"],
  ["DELETE", "/api/v1/webhooks/:id", "Remove a webhook endpoint"],
  ["POST", "/api/v1/webhooks/:id/test", "Deliver a signed test event"],
  ["GET", "/api/v1/webhooks/deliveries", "Inspect recent webhook deliveries"],
  ["POST", "/api/v1/webhooks/deliveries/:id/retry", "Re-queue a failed delivery (operator key or same-origin)"],
  ["GET, POST", "/api/v1/keys", "List or create hashed managed API keys (operator only)"],
  ["DELETE", "/api/v1/keys/:id", "Revoke a managed API key (operator only)"],
  ["GET, POST", "/api/v1/vault", "Read the vault or deposit/withdraw customer funds (write is operator only)"],
  ["GET", "/api/v1/chain/status", "Read live chain status and the accounting invariant"],
  ["GET", "/api/v1/chain/snapshot", "Read the full contract snapshot"],
];

const EVENTS = [
  "mandate.created",
  "mandate.activation_requested",
  "mandate.activated",
  "mandate.updated",
  "mandate.paused",
  "mandate.resumed",
  "mandate.revoked",
  "charge.confirmed",
  "charge.declined",
  "settlement.completed",
  "agent.budget_exceeded",
  "webhook.test",
];

const CONTRACT_FUNCTIONS = [
  ["deposit()", "Move supported assets into the customer vault."],
  ["withdraw()", "Withdraw only accounted available customer funds."],
  ["register_merchant()", "Bind a merchant identity to a settlement address."],
  ["create_mandate()", "Store merchant, limit, interval, cap and expiry."],
  ["activate_mandate()", "Record customer approval for a merchant binding."],
  ["charge()", "Validate the rule set atomically and move funds."],
  ["pause_mandate() / resume_mandate()", "Temporarily suspend and restore collection."],
  ["revoke_mandate()", "Permanently block future charges."],
  ["create_agent_budget()", "Create delegated allowance and child constraints."],
  ["revoke_agent()", "Disable the agent and all child mandates."],
  ["settle_batch()", "Pay multiple merchant entitlements in one batch."],
  ["claim()", "Let one merchant collect its own entitlement."],
  ["get_balance() / get_mandate() / get_merchant_balance()", "Read-only inspection methods."],
];

const CHARGE_FLOW = [
  ["01", "Authenticate caller", "Confirm the merchant identity and settlement address."],
  ["02", "Load mandate", "Read status, expiry, cap, interval and agent delegation."],
  ["03", "Check invoice & period", "Reject an already-recorded invoice or billing period."],
  ["04", "Check amount & budget", "Enforce per-charge limit, lifetime cap and parent agent budget."],
  ["05", "Check vault funds", "Confirm accounted customer balance covers the request."],
  ["06", "Move funds atomically", "Debit C, credit M, record invoice and period, emit event."],
];

export function DocsPage() {
  const live = process.env.MANDATE_CHAIN_MODE === "live";
  const contractId = process.env.MANDATE_CONTRACT_ID || deployment.contractId;
  const shortContract = `${contractId.slice(0, 6)}…${contractId.slice(-4)}`;
  return (
    <div className="docs-page">
      <div className="forest-orb forest-orb--landing-a" aria-hidden="true" />
      <div className="forest-orb forest-orb--landing-b" aria-hidden="true" />

      <header className="docs-topbar">
        <MandateLogo href="/" tone="light" />
        <nav className="docs-topnav" aria-label="Documentation top navigation">
          <Link href="/developers">Developer platform</Link>
          <Link href="/checkout/reel">Checkout sandbox</Link>
          <Link href="/settlement">Settlement Explorer</Link>
        </nav>
        <Link href="/app" className="landing-launch">
          Launch app <ArrowUpRight size={15} />
        </Link>
      </header>

      <div className="docs-shell">
        <aside className="docs-sidebar">
          <span className="docs-sidebar-label">Documentation</span>
          <nav aria-label="Documentation sections">
            {DOC_NAV.map((item) => (
              <a key={item.href} href={item.href}>{item.label}</a>
            ))}
          </nav>
          <div className="docs-sidebar-card">
            <span>Build status</span>
            <strong>{live ? "Live on Stellar testnet" : "Demo fallback active"}</strong>
            <p>
              {live
                ? `Soroban contract ${shortContract} is enforcing mandates, charges, agent budgets and settlement on ${deployment.network}.`
                : "Set MANDATE_CHAIN_MODE=live and the contract variables to broadcast. The browser ledger remains a local fallback."}
            </p>
            <Link href="/developers">Open developer platform <ArrowRight size={14} /></Link>
          </div>
        </aside>

        <main className="docs-content">
          <section className="docs-hero">
            <span className="page-kicker"><BookOpen size={14} /> MANDATE documentation · v1.0</span>
            <h1>Payments on your terms.</h1>
            <p>
              MANDATE turns a payment code into a bounded, reusable authorization. This guide covers
              payment codes, customer-approved activation, merchant charging, agent delegation,
              consolidated settlement and the accounting invariants behind the contract model.
            </p>
            <div className="docs-hero-actions">
              <Link href="/checkout/reel" className="btn btn-lime">Try checkout sandbox <ArrowUpRight size={15} /></Link>
              <Link href="/developers" className="btn btn-glass">Open developer platform</Link>
            </div>
            <div className="docs-status-row">
              <span><i className="online-dot" /> {live ? `Live ${deployment.network} · ${shortContract}` : "Local demonstration ledger"}</span>
              <span><ShieldCheck size={14} /> {live ? "Testnet USDC only" : "No real funds at risk"}</span>
              <span><Globe2 size={14} /> {live ? contractId : "Stellar testnet target"}</span>
            </div>
          </section>

          <section id="quickstart" className="docs-section">
            <span className="docs-section-number">01</span>
            <h2>Quickstart</h2>
            <p>
              The MANDATE checkout flow has four steps: create an authorization, let the customer
              approve the merchant binding, submit a charge with a unique invoice and observe the
              contract decision.
            </p>
            <div className="docs-steps">
              <div className="docs-step">
                <span>1</span>
                <div>
                  <h3>Configure a scoped key</h3>
                  <p>
                    Create a hashed key from the <Link href="/developers">developer console</Link>{" "}
                    (operator session), or provision one server-side. Managed keys are stored as
                    SHA-256 hashes in Convex and shown once; secrets never ship to the browser.
                  </p>
                  <pre><code>{`# Option A — managed key from the developer console
MANDATE_API_KEY=mdt_live_…   # shown once on creation

# Option B — server-side environment key
MANDATE_API_KEYS='[{"key":"mdt_live_…","merchantId":"reel","label":"ReelRank integration"}]'`}</code></pre>
                </div>
              </div>
              <div className="docs-step">
                <span>2</span>
                <div>
                  <h3>Create a mandate</h3>
                  <pre><code>{`// Or use @mandate/sdk + @mandate/checkout from packages/*
const response = await fetch("/api/v1/mandates", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.MANDATE_API_KEY}\`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    merchantId: "reel",
    type: "fixed",
    maxAmount: 20,
    exactAmount: 15,
    intervalDays: 30,
    intervalLabel: "Monthly",
    expiresAt: "2027-12-22",
    autoRenew: true
  })
});`}</code></pre>
                </div>
              </div>
              <div className="docs-step">
                <span>3</span>
                <div>
                  <h3>Request activation</h3>
                  <pre><code>{`const activation = await fetch("/api/v1/activations", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.MANDATE_API_KEY}\`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({ code: "8392 7192 4821 9302" })
});`}</code></pre>
                </div>
              </div>
              <div className="docs-step">
                <span>4</span>
                <div>
                  <h3>Submit a charge</h3>
                  <pre><code>{`const charge = await fetch("/api/v1/charges", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.MANDATE_API_KEY}\`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    mandateId: "mdt_278193",
    merchantId: "reel",
    invoiceId: "inv_2026_001",
    amount: 20
  })
});

// { ok: true, status: "confirmed", charge: { … } }`}</code></pre>
                </div>
              </div>
            </div>
          </section>

          <section id="payment-codes" className="docs-section">
            <span className="docs-section-number">02</span>
            <h2>Payment codes &amp; activation security</h2>
            <p>
              A payment code is a readable identifier for a pending or active authorization. It is
              not a bearer instrument. Possessing the code never gives a merchant permission to
              debit a vault.
            </p>
            <div className="docs-callout docs-callout--lime">
              <LockKeyhole size={20} />
              <div>
                <strong>The activation boundary</strong>
                <p>
                  When a merchant submits a pending code, the customer receives a specific activation
                  request. It shows verified merchant identity, billing reference, subscription ID,
                  amount, frequency, duration and funding source. Only explicit customer approval
                  turns the pending code into an active mandate.
                </p>
              </div>
            </div>
            <div className="docs-two-col">
              <div className="docs-info-card">
                <h3>Code lifecycle</h3>
                <ol>
                  <li>Customer creates rules; code is generated for a pending mandate.</li>
                  <li>Merchant submits the code at checkout.</li>
                  <li>Customer approves the exact billing relationship.</li>
                  <li>Subsequent charges use the persistent mandate reference.</li>
                </ol>
              </div>
              <div className="docs-info-card">
                <h3>What is enforced before funds move</h3>
                <ul>
                  <li>Merchant identity matches the code&apos;s bound merchant.</li>
                  <li>Mandate is active, unexpired and not revoked.</li>
                  <li>Amount is inside the per-charge and lifetime limits.</li>
                  <li>Invoice ID and billing period are unique.</li>
                  <li>Vault balance and any parent agent budget are sufficient.</li>
                </ul>
              </div>
            </div>
          </section>

          <section id="api" className="docs-section">
            <span className="docs-section-number">03</span>
            <h2>API reference</h2>
            <p>
              All monetary amounts are decimal numbers in USDC. Requests are served by Next.js
              route handlers under <code>/api/v1</code>. In live mode those handlers sign and
              submit Soroban transactions; the browser never receives a signing key.
            </p>
            <h3>Authentication</h3>
            <p>
              Merchant integrations authenticate with a scoped key in the{" "}
              <code>Authorization</code> header. Keys can be created and revoked from the
              same-origin operator console (<code>/api/v1/keys</code>), which stores only SHA-256
              hashes in Convex, or supplied server-side through <code>MANDATE_API_KEYS</code> (or
              the single-key <code>MANDATE_API_KEY</code>). Secrets never ship to the browser. The
              bundled dashboard calls the same routes as a same-origin operator session.
            </p>
            <pre className="docs-code-block"><code>{`curl -s https://your-mandate-host/api/v1/me \
  -H "Authorization: Bearer $MANDATE_API_KEY"

# {
#   "ok": true,
#   "mode": "live",
#   "account": {
#     "type": "api_key",
#     "merchantId": "reel",
#     "scopes": ["charges:write", "charges:read", ...]
#   }
# }`}</code></pre>
            <p>
              Keys are scoped per merchant. A key bound to <code>reel</code> can only charge, read
              and settle ReelRank&apos;s mandates (registered merchant ID <code>reel</code>); cross-merchant requests return{" "}
              <code>403 merchant_mismatch</code>. Missing or unknown keys return{" "}
              <code>401</code>; a valid key without the required scope returns{" "}
              <code>403 insufficient_scope</code>. Customer-side routes —{" "}
              <code>POST /api/v1/vault</code>, <code>POST /api/v1/settlements/batch</code> and agent
              approve/decline/revoke — return <code>403 operator_only</code> for merchant keys.
            </p>
            <div className="docs-table-wrap">
              <table className="explorer-table docs-api-table">
                <thead>
                  <tr><th>Method</th><th>Endpoint</th><th>Purpose</th></tr>
                </thead>
                <tbody>
                  {API_ROWS.map(([method, path, purpose]) => (
                    <tr key={path}>
                      <td><span className={`dev-method-badge dev-method-badge--${method.toLowerCase()}`}>{method}</span></td>
                      <td><code>{path}</code></td>
                      <td>{purpose}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="docs-callout">
              <Code2 size={19} />
              <div>
                <strong>Error shape</strong>
                <p>
                  Declined charges return an explicit rule code such as <code>over_limit</code>,{" "}
                  <code>duplicate</code>, <code>paused</code>, <code>revoked</code>,{" "}
                  <code>unauthorized</code>, <code>insufficient_funds</code> or{" "}
                  <code>agent_budget</code>. A customer&apos;s available balance is unchanged on every
                  decline.
                </p>
              </div>
            </div>
          </section>

          <section id="webhooks" className="docs-section">
            <span className="docs-section-number">04</span>
            <h2>Webhooks</h2>
            <p>
              Subscribe to state changes so your application can activate a subscription, notify a
              customer or reconcile a settlement without polling.
            </p>
            <div className="docs-event-grid">
              {EVENTS.map((event) => (
                <span key={event}><Webhook size={13} /> {event}</span>
              ))}
            </div>
            <h3>Signature verification</h3>
            <p>
              Each delivery carries <code>X-Mandate-Event</code>, <code>X-Mandate-Event-Id</code>,{" "}
              <code>X-Mandate-Timestamp</code> and <code>X-Mandate-Signature</code> of the form{" "}
              <code>t=&lt;unix&gt;,v1=&lt;hex&gt;</code>, where the HMAC-SHA256 is computed over{" "}
              <code>{`\${timestamp}.\${rawBody}`}</code> using the endpoint signing secret returned
              when the endpoint was created.
            </p>
            <pre className="docs-code-block"><code>{`import crypto from "node:crypto";

const [tPart, v1Part] = signature.split(",");
const timestamp = tPart.replace("t=", "");
const digest = v1Part.replace("v1=", "");

if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) {
  throw new Error("Webhook timestamp outside tolerance");
}

const expected = crypto
  .createHmac("sha256", process.env.MANDATE_WEBHOOK_SECRET)
  .update(\`\${timestamp}.\${rawBody}\`)
  .digest("hex");

if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(digest))) {
  throw new Error("Invalid webhook signature");
}`}</code></pre>
            <ul className="docs-checklist">
              <li><Check size={14} /> Verify the signature over the raw request body.</li>
              <li><Check size={14} /> Reject timestamps outside your tolerance window.</li>
              <li><Check size={14} /> Deduplicate by event ID; retries keep the same ID.</li>
              <li><Check size={14} /> Deliveries are queued in Convex: up to 6 attempts on 5xx, 408, 429 or timeout, with exponential backoff and a manual retry endpoint.</li>
              <li><Check size={14} /> Verify with <code>verifyMandateWebhook</code> from <code>@mandate/sdk</code>.</li>
            </ul>
          </section>

          <section id="agents" className="docs-section">
            <span className="docs-section-number">05</span>
            <h2>Agent budgets</h2>
            <p>
              Delegated spending is a bounded tree. The owner funds a vault, the agent receives a
              monthly budget, and each allowed merchant gets a child mandate with its own cap.
              Combined child spending can never exceed the parent budget.
            </p>
            <pre className="docs-code-block"><code>{`const purchase = await fetch("/api/v1/agents/agt_kite_01/purchase", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.MANDATE_API_KEY}\`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    merchantId: "stack",
    amount: 5,
    description: "Developer hosting"
  })
});

// Approved inside the monthly budget.
// Rejected with code "agent_budget" when the request exceeds it.
// Rejected with code "agent_allowlist" for a merchant outside the allowlist.`}</code></pre>
            <div className="docs-agent-rules">
              <div><Bot size={18} /><strong>Individual limit</strong><span>A single purchase cannot exceed the per-transaction amount.</span></div>
              <div><Layers3 size={18} /><strong>Parent budget</strong><span>All children draw from one shared monthly budget.</span></div>
              <div><ShieldCheck size={18} /><strong>Revocation</strong><span>Revoking the parent disables every child mandate immediately.</span></div>
              <div><KeyRound size={18} /><strong>No withdrawals</strong><span>Agents can purchase within policy but can never withdraw vault funds.</span></div>
            </div>
          </section>

          <section id="contracts" className="docs-section">
            <span className="docs-section-number">06</span>
            <h2>Soroban contract architecture</h2>
            <p>
              The Full Orbit design uses one consolidated Soroban contract with internally separated
              modules for vault accounting, mandates, agent delegation, settlement and merchant
              registry. Separating modules inside one contract keeps charge execution atomic.
            </p>
            <div className="docs-callout docs-callout--warning">
              <FileCheck2 size={20} />
              <div>
                <strong>{live ? "Live testnet deployment" : "Demo fallback boundary"}</strong>
                <p>
                  {live
                    ? `Live mode executes against Soroban contract ${contractId} on ${deployment.network}. The server signs with configured testnet actor keys and broadcasts each mutation; the browser never receives secrets. This is a testnet demonstration, not a production custody design.`
                    : "This build is running the browser-persisted fallback ledger. No Stellar transaction is signed or broadcast until MANDATE_CHAIN_MODE=live and the contract variables are configured."}
                </p>
              </div>
            </div>
            <h3>Contract functions</h3>
            <div className="docs-table-wrap">
              <table className="explorer-table docs-contract-table">
                <thead><tr><th>Function</th><th>Responsibility</th></tr></thead>
                <tbody>
                  {CONTRACT_FUNCTIONS.map(([fn, responsibility]) => (
                    <tr key={fn}><td><code>{fn}</code></td><td>{responsibility}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3>Charge execution path</h3>
            <div className="docs-charge-flow">
              {CHARGE_FLOW.map(([number, title, copy]) => (
                <div key={number} className="docs-charge-step">
                  <span>{number}</span>
                  <div><strong>{title}</strong><p>{copy}</p></div>
                </div>
              ))}
            </div>

            <div className="docs-invariant-card">
              <span className="panel-eyebrow"><Landmark size={14} /> Mandatory financial invariant</span>
              <h3><i>V</i> = <b>C</b> + <b>M</b> + <b>F</b> + <b>R</b></h3>
              <p>
                For each supported asset, accounted vault assets equal available customer balances,
                outstanding merchant balances, accrued platform fees and separately reserved funds.
                Each amount belongs to exactly one category, and a successful charge updates all
                affected buckets atomically. Unexpected direct transfers are identified separately
                during reconciliation.
              </p>
              <div>
                <span><b>C</b> available customer balances</span>
                <span><b>M</b> outstanding merchant entitlements</span>
                <span><b>F</b> accrued platform fees</span>
                <span><b>R</b> separately reserved funds</span>
              </div>
            </div>
          </section>

          <section id="security" className="docs-section">
            <span className="docs-section-number">07</span>
            <h2>Security &amp; testnet limitations</h2>
            <div className="docs-two-col">
              <div className="docs-info-card">
                <h3>Security properties</h3>
                <ul>
                  <li>Onchain spending enforcement before funds move.</li>
                  <li>Merchant-specific authorization and settlement addresses.</li>
                  <li>Payment codes never act as bearer withdrawal credentials.</li>
                  <li>Independent withdrawal of available vault funds.</li>
                  <li>Duplicate invoice and billing-period prevention.</li>
                  <li>Permanent revocation plus pause and resume controls.</li>
                  <li>Atomic updates across accounting buckets.</li>
                </ul>
              </div>
              <div className="docs-info-card docs-info-card--warning">
                <h3>Testnet and demo limits</h3>
                <ul>
                  <li>Only Stellar testnet assets are used; no real funds move.</li>
                  <li>Server-held testnet actor keys sign by default. Set <code>MANDATE_SIGNER_URL</code> to sign through an external signing service, or opt into mainnet explicitly with <code>STELLAR_NETWORK=public</code> and <code>MANDATE_ALLOW_MAINNET=true</code>.</li>
                  <li>Contract state lives on testnet; tx hashes, pending approvals, webhook deliveries, managed keys and settlement runs persist in normalized Convex tables.</li>
                  <li>Managed API keys are created in the developer console and stored as hashes; environment keys remain operator-provisioned. Webhooks use a durable Convex retry queue, and act as best-effort delivery with no dead-letter store.</li>
                  <li>Convex schedules settlement every 15 minutes via a secret-protected maintenance endpoint; operator batch and merchant claim controls remain available.</li>
                  <li>If live mode is unconfigured, state persists only in this browser&apos;s localStorage.</li>
                  <li>Revoking a mandate does not cancel a merchant&apos;s service automatically.</li>
                </ul>
              </div>
            </div>
          </section>

          <section className="docs-next">
            <div>
              <span className="panel-eyebrow"><Terminal size={14} /> Continue building</span>
              <h2>Try the full product flow.</h2>
              <p>Create a payment code, activate it at a merchant checkout and verify that an over-limit charge leaves the balance unchanged.</p>
            </div>
            <div>
              <Link href="/app?create=1" className="btn btn-lime">Create a payment code <ArrowRight size={15} /></Link>
              <Link href="/checkout/reel" className="btn btn-glass">Open ReelRank checkout</Link>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

# MANDATE architecture

MANDATE is a programmable payment authorization network on Stellar testnet. A customer
creates a reusable payment code bound to a maximum amount, billing interval, expiry and
funding vault; a merchant presents that code at checkout; the customer approves the specific
billing relationship; and every later charge is validated by a single Soroban contract
before any USDC moves.

## System map

```text
Browser (Next.js App Router, React 19)
  ├── /app, /checkout/:merchant, /merchant, /agents, /settlement, /developers, /docs
  ├── lib/store.tsx  ── dual-mode provider (live snapshot | localStorage fallback)
  └── fetch /api/v1/* (same-origin operator) or Bearer scoped merchant key
        │
Next.js route handlers  app/api/v1/**  (dynamic, Node runtime)
  ├── lib/api-auth.ts         Bearer key + scope + merchant binding, same-origin operator
  ├── lib/stellar/service.ts  validation, contract calls, error decoding, journal records
  ├── lib/stellar/client.ts   @stellar/stellar-sdk: simulate → sign (local or remote) → send → confirm
  ├── lib/stellar/webhooks.ts HMAC-SHA256 signing + Convex queue enqueue
  ├── convex/webhookActions.ts durable delivery, up to 6 attempts with backoff
  ├── convex/crons.ts         15-minute settlement trigger
  └── lib/stellar/journal.ts  normalized Convex tables (primary) or file fallback
        │                                   │
Stellar testnet                          Convex deployment
  ├── Soroban contract (contracts/src/lib.rs)
  └── USDC Stellar Asset Contract (SAC)
```

## Components

| Component | Path | Responsibility |
| --- | --- | --- |
| Soroban contract | `contracts/src/lib.rs` | Vault, mandates, charges, agents, settlements, fees and the `V + C + M + F + R` invariant. Enforces every payment rule atomically (`create_mandate`, `activate_mandate`, `charge`, `create_agent_budget`, `approve_agent_purchase`, `settle_batch`, `claim`, `withdraw`, …). |
| Chain client | `lib/stellar/client.ts`, `lib/stellar/signers.ts` | Builds and simulates Soroban transactions with `@stellar/stellar-sdk`; signs with server-held keys by default or a remote signer via `MANDATE_SIGNER_URL` (verifying the returned transaction hash); submits and polls; retries transient RPC failures; resubmits by transaction hash; batches snapshot reads. |
| Chain service | `lib/stellar/service.ts` | Validates inputs, maps contract error codes (`lib/stellar/contract-errors.ts`) to user-facing declines, records journal metadata, reconciles pending submissions after 210 s and emits webhook events. |
| API routes | `app/api/v1/**` | HTTP surface used by the browser and external merchants: identity, chain status/snapshot, mandates, activations, charges, settlements, agents, vault, webhooks, managed keys and maintenance endpoints. |
| API auth | `lib/api-auth.ts`, `lib/api-keys.ts` | Constant-time environment-key comparison, SHA-256 lookup of console-managed keys in Convex, scope checks, merchant binding, same-origin operator session and `operator_only` guard. |
| Webhooks | `lib/stellar/webhooks.ts`, `convex/webhooks.ts`, `convex/webhookActions.ts` | Endpoint registry in Convex, `X-Mandate-*` headers, `t=<unix>,v1=<hex>` HMAC over `${timestamp}.${rawBody}`. Deliveries are queued in `webhookDeliveries` and retried up to 6 attempts on 5xx/408/429/timeout with exponential backoff, plus a manual retry route; no dead-letter store. |
| Journal | `convex/journal.ts`, `convex/schema.ts`, `lib/stellar/journal.ts` | Supplemental state that does not live on-chain in normalized tables: `kv` (tx hashes), `records` (vault history, declined charges, agent activity, pending approvals, operations, webhook endpoints), `webhookDeliveries`, `apiKeys` and `automationRuns`. The legacy `journal` singleton is migration-only. File fallback `.mandate-live-state.json` when no Convex URL is configured. |
| Automation | `convex/crons.ts`, `convex/settlement.ts`, `app/api/v1/maintenance/settlement/route.ts` | Every 15 minutes Convex calls the maintenance-secret-protected settlement route, which settles due obligations in one batch and records the run in `automationRuns`. |
| Client state | `lib/store.tsx` | Hydrates from `/api/v1/chain/snapshot` in live mode behind a sync gate; uses the seeded `localStorage` ledger (`mandate-ledger-v1`) only when the server reports demo mode; routes mutations to the API in live mode. |
| UI | `components/**`, `app/**` | Dashboard, mandate creation drawer, checkout, merchant console, agent console, settlement explorer, developer console and docs. Custom CSS design system in `app/globals.css`. |

## State transitions

### Mandate (on-chain)

```text
create_mandate → pending_activation
   └── activate_mandate (customer) → active
          ├── pause_mandate → paused ── resume_mandate → active
          ├── charge (merchant, within rules) → active (usage counters advance)
          ├── approve_renewal (when renewal approval is required) → charge
          └── revoke_mandate → revoked
   expired when the expiry timestamp passes
   completed when max_charges or total_cap is reached
```

### Charge (contract + journal)

```text
POST /api/v1/charges
  ├── invoiceId replay (same mandate + merchant + amount) → 200, original charge, no new transfer
  ├── invoiceId reuse with different terms → 409 invoice_conflict
  ├── validation (code, mandate, merchant binding, amount, decimals) → 4xx
  └── contract charge():
        success → ChargeRecord confirmed + vault debit + merchant entitlement credit
        revert  → nothing moves; service records a declined charge with the decoded reason
```

Every confirmed charge has a single Stellar transaction hash stored in the journal
(`txHashes`). Declined attempts never move funds; they are recorded in the journal for the
merchant ledger and `charge.declined` webhook subscribers.

### Settlement

```text
confirmed charge → merchant entitlement (outstanding)
   ├── claim(merchant)            → payout tx to the merchant payout address (entitlement cleared)
   ├── settle_batch()  (operator) → one payout tx paying every participating merchant
   └── Convex cron every 15 min → POST /api/v1/maintenance/settlement (records run)
```

A replayed batch (#28) or a second claim/batch with nothing due (#30) reverts. The contract
keeps `token balance = customer available + merchant entitlements + platform fees`
(`invariant()`).

### Agent budgets

```text
create_agent_budget(owner) → agent + child mandates (allowlisted merchants)
purchase(agent, merchant, amount):
   hard checks: active/unexpired agent, allowlist, category, monthly budget,
                per-transaction limit, active child mandate
   amount ≤ approval_threshold → standard contract charge (agent accounting on the child mandate)
   amount >  approval_threshold → pending approval; no funds move until the owner approves
revoke_agent → agent revoked (child mandates can no longer charge)
```

## Trust and failure boundaries

| Boundary | Trusted party | What the user can verify |
| --- | --- | --- |
| Payment rules | Soroban contract (`contracts/src/lib.rs`) | Contract state (`get_mandate`, `get_charge`, `vault`, `get_merchant_balance`, `invariant`) on Stellar testnet; Stellar Expert/Lab links. |
| Signing | Server-held admin/customer/merchant keys (`MANDATE_*_SECRET`) or an external signer (`MANDATE_SIGNER_URL`) | The browser never receives secrets; the app verifies the returned transaction hash before submitting. This is a demo convenience, **not** production custody. |
| Network | Stellar testnet by default; mainnet requires `STELLAR_NETWORK=public` + `MANDATE_ALLOW_MAINNET=true` | Deployment reports its network and signing mode via `/api/v1/chain/status`. |
| API access | Console-managed hashed keys (`/api/v1/keys`) or environment keys in `MANDATE_API_KEYS` | `GET /api/v1/me` returns the caller's merchant, scopes and key hint; cross-merchant access returns `403 merchant_mismatch`; customer-only operations return `403 operator_only`. |
| Supplemental records | Normalized Convex tables (production) / file fallback (local) | Reads through `/api/v1/chain/snapshot`, `/api/v1/charges`, `/api/v1/webhooks/deliveries`; contract state remains authoritative for balances and permissions. |
| Webhooks | Convex retry queue (6 attempts, backoff, manual retry) or file fallback (1 retry) | `X-Mandate-Signature` HMAC verified over the raw body; attempts stored in the journal. No dead-letter store. |
| Shared state | One deployed contract + one Convex deployment for all visitors | Off-chain reset via `npm run demo:reset`; on-chain reset requires `node scripts/deploy-testnet.mjs --redeploy`. |
| Demo fallback | Browser `localStorage` | The UI labels demo mode; no real funds move; reset via the account menu. |

## Failure handling

- **RPC unreachable on first load:** live mode shows a sync gate ("Stellar testnet
  unreachable…") with **Retry live sync** and never substitutes seed data. If a loaded
  session later loses connectivity, the last live snapshot is retained with `lastError`.
- **Ambiguous submit:** `sendTransaction` resubmits by transaction hash (idempotent) and
  classifies unknown outcomes; the service keeps the operation pending and marks it failed
  after 210 s rather than retrying a charge blindly.
- **Contract revert:** the contract is atomic, so a rejected charge leaves vault and merchant
  balances unchanged. The service decodes the error code (`contract-errors.ts`) and returns
  a structured `{ ok: false, status: "declined", code, reason }`.
- **Amount precision:** `toAtomic` accepts at most 7 decimal places and rejects instead of
  rounding.
- **Rate limiting:** activation-code attempts are limited to 12 per minute per key/IP.
- **Duplicate invoice:** a replay with identical terms returns the original charge; different
  terms return `409 invoice_conflict`.
- **Network guard:** `lib/stellar/config.ts` refuses to sign unless the network passphrase is
  Stellar testnet.
- **Deterministic time display:** all dates and timestamps render in UTC
  (`lib/format.ts`), so server-rendered HTML matches any browser timezone during hydration.

## Live vs demo mode

| | Live testnet (`MANDATE_CHAIN_MODE=live`) | Browser fallback (demo) |
| --- | --- | --- |
| Balances, mandates, charges | Soroban contract on Stellar testnet | `localStorage` ledger seeded from `lib/data.ts` |
| Supplemental records | Normalized Convex tables (or file fallback) | Browser state only |
| Signing | Server-held actor keys or remote signer | None |
| Chain status | `GET /api/v1/chain/status` → `mode: "live"` | `mode: "demo"`, `configured: false` |
| UI | Testnet label + real transaction hashes | "Demo" labels, no real funds |

# MANDATE

Programmable payment authorizations for recurring charges, one-off payments and delegated AI-agent spending.

**Live app:** [mandate-f5uq.onrender.com](https://mandate-f5uq.onrender.com) · **Repository:** [github.com/greyw0rks/mandate](https://github.com/greyw0rks/mandate) · **Demo video:** [youtu.be/j1jv9qqgAuA](https://youtu.be/j1jv9qqgAuA) · **Event:** [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) ([rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules)) · **Network:** Stellar testnet by default; mainnet is gated behind explicit opt-in variables and is not used by the live deployment

> **Stellar testnet demonstration.** [Verify a payment](#verify-it-in-two-minutes) · [Judge guide and receipts](docs/judging.md) · [Historical test results](docs/evidence.md). The hosted testnet uses shared accounts and a server signer. The optional browser simulation runs locally. Independent customer validation and submission confirmation remain open.

MANDATE separates a reusable payment code from the authority to charge. A customer defines who may charge them, the maximum amount, billing interval, expiry and funding source; the merchant presents the code at checkout; and the customer explicitly approves the billing relationship before any money can move. After activation, the customer can pause, resume, edit or revoke the authorization at any time.

This repository ships two runtime modes:

- **Live Stellar testnet mode** (`MANDATE_CHAIN_MODE=live`) — the Next.js API routes simulate, sign and submit Soroban contract transactions through Stellar RPC. The browser hydrates its state from `/api/v1/chain/snapshot` and never receives secret keys.
- **Browser demo fallback** — when live mode is not configured (the server reports demo mode), the same product flows run against a `localStorage` ledger seeded with example merchants (ReelRank, Quill, Stack). If live mode is configured but Stellar RPC cannot be reached, the UI holds on a sync gate with a retry instead of silently showing demo data.

Supporting documents: [architecture](docs/architecture.md) · [decisions and trade-offs](docs/decisions.md) · [demo script and reset](docs/demo.md) · [event rules](docs/event.md) · [submission pack](docs/submission.md) · [evidence register](docs/evidence.md).

## Why build this?

Can a subscription merchant collect 15 USDC without permission to take 40? A merchant can ask for a new transfer each month or arrange recurring billing. MANDATE lets the payer authorize the merchant once with a per-charge limit, a UTC calendar period and an expiry. Soroban checks the terms again at collection. Multiple merchants can then receive a consolidated payout.

MANDATE's observable outcome is narrow and testable: a customer creates a 15.00 USDC authorization, a merchant charges 15.00 successfully, and a later 40.00 charge — or a second charge in the same billing period — is rejected by the Soroban contract with the vault and merchant balances unchanged.

This is a hackathon prototype built from the supplied brief and demo script. **We have not run an external user study yet**; the problem framing above is the product hypothesis, not field evidence. The Definition-of-Done register records the missing independent tester as `JUD-01`–`JUD-03`.

**Who it is for:** consumers who want enforceable limits on recurring charges, merchants who want code-based checkout and consolidated settlement, AI agents that need bounded delegated budgets, and developers integrating through REST and signed webhooks.

## Verify it in two minutes

**Verify on Stellar testnet.** Open [ReelRank checkout](https://mandate-f5uq.onrender.com/checkout/reel). Wait for sync and confirm **Stellar testnet · Live**. If you previously chose the demo, select **Switch to live testnet**. ReelRank is a demonstration merchant. The deployment signs for shared testnet accounts. No personal wallet, API key or real funds are required.

1. Select **Generate a pending code**, then **Continue**. Review the 15 USDC permission and approve the billing relationship.
2. Select **Submit charge** once. Open **View on Stellar** to check the receipt. The customer balance drops by 15 USDC and the merchant earns 15 before settlement.
3. Select **Attempt 40.00 USDC**. Expect an over-limit rejection. Then select **Charge 15.00 USDC again**. A new invoice in the same UTC calendar month should be refused. Neither rejection adds a debit. Contract simulation may reject a request before broadcast.
4. Compare [Activity](https://mandate-f5uq.onrender.com/app/activity) and [Settlement Explorer](https://mandate-f5uq.onrender.com/settlement). Shared state can change as others test or settlement runs. If confirmation is interrupted, check payment status in the same tab and retry only the original invoice.

**Try a browser simulation.** Open the [walkthrough](https://mandate-f5uq.onrender.com/app?tour=1), choose the demo account and try the same controls. This changes local browser data only. Simulation references are not transaction hashes. If the shared vault is low or RPC is unavailable, use the [published charge and payout records](docs/judging.md#read-only-proof).

## Quick start

**How to run (one command):** with Node.js 22+, `npm ci && npm run dev` starts the demo in browser-fallback mode at `http://localhost:3000` with no secrets. For live Stellar testnet mode, follow [Live testnet setup](#live-testnet-setup) or use the hosted app above.

Requires Node.js 22+ (built with Next.js 16.5.1), and the Stellar CLI (`stellar 30.0.1`) for live testnet deployment.

```bash
npm ci
npm run dev        # http://localhost:3000
npm run typecheck
npm run build
npm run start
```

### Live testnet setup

`scripts/deploy-testnet.mjs` prepares a complete public testnet deployment. It:

1. Generates or reuses testnet keypairs for the admin, customer, merchant callers and merchant payout accounts.
2. Funds new accounts through Stellar testnet Friendbot and sets up the testnet USDC trustline and customer funding.
3. Builds `contracts/target/wasm32v1-none/release/mandate_contract.wasm` when needed, uploads and deploys the Soroban contract, and registers ReelRank (merchant ID `reel`), Quill and Stack.
4. Verifies the contract token and admin, then writes `.env.local` (mode `600`, gitignored) and `deployment.json`.

```bash
node scripts/deploy-testnet.mjs --build     # build and deploy, or reuse existing deployment
node scripts/deploy-testnet.mjs --redeploy  # build and deploy a fresh contract
```

Live mode requires these environment variables (generated by the deploy script):

- `MANDATE_CHAIN_MODE=live`
- `MANDATE_CONTRACT_ID` and `MANDATE_TOKEN_ID`
- `MANDATE_ADMIN_SECRET`, `MANDATE_CUSTOMER_SECRET`
- `MANDATE_MERCHANT_REEL_SECRET`, `MANDATE_MERCHANT_QUILL_SECRET`, `MANDATE_MERCHANT_STACK_SECRET`
- Optional merchant payout secrets: `MANDATE_MERCHANT_<ID>_PAYOUT_SECRET`
- `STELLAR_RPC_URL`, `STELLAR_NETWORK`, `STELLAR_NETWORK_PASSPHRASE`, `MANDATE_ISSUER`, `MANDATE_WASM_HASH`
- Matching `*_PUBLIC` values for operator visibility
- Optional external signer: `MANDATE_SIGNER_URL`, `MANDATE_SIGNER_TOKEN`, `MANDATE_ADMIN_PUBLIC`, `MANDATE_CUSTOMER_PUBLIC` (remote signer mode avoids holding secret keys in the web process)
- Optional Convex hardening: `MANDATE_CONVEX_SECRET` (shared with the Convex deployment; all journal/key mutations require it)
- Optional automation: `MANDATE_APP_URL`, `MANDATE_MAINTENANCE_SECRET`, `MANDATE_AUTO_SETTLE_ENABLED=false` to disable the 15-minute Convex settlement cron
- Mainnet is refused unless `STELLAR_NETWORK=public`, `MANDATE_ALLOW_MAINNET=true`, an HTTPS non-localhost RPC is configured and the token ID is the mainnet USDC SAC

Never commit `.env.local`. The deploy script only stores testnet credentials, but the app is still a testnet demo, not a production custody system.

For a remote signer (`MANDATE_SIGNER_URL`), the service receives `{ transactionXdr, networkPassphrase }` and must return `{ signedXdr }` or `{ transactionXdr }`. The app verifies the returned transaction hash before submitting it.

### Current public testnet deployment

The checked-in `deployment.json` records the latest deployment:

| Field | Value |
| --- | --- |
| Network | Stellar testnet |
| Contract | `CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ` |
| USDC SAC | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| Customer | `GC4LPMFY37CLZNCZUMWJNAFLUWNAC4LVMH62ZXNEJ2LFMOTIPTIZRAHZ` |
| RPC | `https://soroban-testnet.stellar.org` |
| WASM hash | `4718b51f8af8e76dee21d6661a1db0a3083642f0c57381f5383b726bfa54fbc3` |

The deployed contract is mutable testnet state shared by the configured demo actors. A fresh `--redeploy` starts with registered merchants and zero balances. To start from a clean ledger again:

1. Clear off-chain state with `MANDATE_APP_URL=https://mandate-f5uq.onrender.com npm run demo:reset` (or `npm run demo:reset -- --local` for the file journal). This clears normalized journal records, webhook deliveries, automation runs and optionally managed keys while preserving API keys by default.
2. Deploy a fresh contract with `node scripts/deploy-testnet.mjs --redeploy`, which rewrites `.env.local` and `deployment.json`.
3. Update the Render and Convex environment variables that reference the new contract, then redeploy the app.

On-chain contract state cannot be wiped in place; step 2 is required for a clean ledger.

### Hosted deployment

| Field | Value |
| --- | --- |
| Application | `https://mandate-f5uq.onrender.com` |
| GitHub | `https://github.com/greyw0rks/mandate` |
| Demo video | `https://youtu.be/j1jv9qqgAuA` (2:55, 1920×1080, 30 fps) |
| Event | [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) · [Official Rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules) |
| Contract explorer | `https://lab.stellar.org/r/testnet/contract/CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ` |

The Render service runs in live testnet mode against the production Convex deployment (`merry-stoat-904`). Free instances spin down after inactivity, so the first request may wait a few seconds while the server, Stellar RPC and Convex warm up.

### Persistent live journal (Convex)

The Soroban contract holds balances, mandates, charges, agents and settlements. Supplemental live state is stored in normalized Convex tables in `convex/schema.ts`: `kv` (transaction hashes), `records` (vault history, agent activity, pending approvals, declined charges, operations, webhook endpoints), `webhookDeliveries`, `apiKeys` and `automationRuns`. The legacy `journal` singleton is retained only for one-shot migration through `migrateLegacy`. **Convex is the primary store in production**; the local file fallback is for offline development only.

- `npx convex dev` creates or uses a dev deployment and writes `CONVEX_URL` / `NEXT_PUBLIC_CONVEX_URL` to `.env.local`.
- `npx convex deploy` pushes the functions and schema to the production deployment.
- `node scripts/migrate-journal-to-convex.mjs` copies a local journal file (or `--legacy` to migrate the in-Convex legacy singleton) into the normalized tables.
- Set `MANDATE_CONVEX_SECRET` in both the web app and the Convex deployment. All journal, key and webhook mutations require it; webhook signing uses an internal action that reads endpoint secrets server-side, and list snapshots redact secrets.
- Without a Convex URL the server falls back to `.mandate-live-state.json` (or `MANDATE_JOURNAL_FILE`). That file uses read-modify-write updates and is suitable for a single server process only, not concurrent or multi-instance production use.
- `npm run demo:reset` clears normalized journal tables, delivery logs and automation runs (preserving managed keys unless `--include-keys` is passed).

## Demo codes

In browser fallback mode, seeded payment codes are listed on each merchant checkout. The main ones are:

| Merchant | Authorization | Status | Demo code |
| --- | --- | --- | --- |
| ReelRank | Fixed, 15 USDC monthly | Active | `8392 7192 4821 9302` |
| Quill | Fixed, 10 USDC monthly | Active | `4451 8930 2274 1098` |
| Stack | Fixed, 5 USDC monthly | Active | `7024 1193 6650 3381` |
| Quill | Annual, 120 USDC yearly | Paused | `9130 5548 2071 6630` |
| Stack | Kite agent child mandate, 5 USDC | Active | `1190 4472 8831 7201` |
| Quill | Kite agent child mandate, 10 USDC | Active | `6628 3051 9440 2197` |

In live mode, the checkout lists codes from the current on-chain snapshot instead. Creating a pending code from the dashboard, account menu or checkout submits a real testnet contract transaction. Activating it and submitting charges also produce real testnet transactions with transaction hashes.

The account menu action is labelled **Refresh live ledger** in live mode (it re-fetches the contract snapshot) and **Reset demo ledger** in fallback mode (it clears `localStorage`). The UI never resets on-chain state.

## Route map

| Route | Purpose |
| --- | --- |
| `/` | Landing page and scripted product demonstrations |
| `/app` | Dashboard: mandates, utilisation, vault snapshot, filters, inspector |
| `/app/mandates` | Mandate management |
| `/app/activity` | Confirmed and declined charge ledger |
| `/app/vault` | Deposit, withdraw and vault transaction history |
| `/checkout/[merchant]` | Merchant checkout for `reel`, `quill` and `stack` |
| `/agents` | Delegated agent console, playground and pending approvals |
| `/merchant` | Merchant outstanding entitlements and claim view |
| `/settlement` | Settlement explorer and batch consolidation |
| `/settlement/[batch]` | Batch detail and payout breakdown |
| `/developers` | Developer console: live caller identity, scoped-key status, signed webhook endpoints, deliveries and test charge |
| `/docs` | Product rules, lifecycle and API documentation (runtime live/demo status) |

## Enforcement rules

In live mode, `contracts/src/lib.rs` enforces the rules atomically on Soroban; `lib/stellar/service.ts` adds request validation, maps contract errors to user-facing declines and records off-chain journal metadata. In browser fallback mode, `lib/store.tsx` (`evaluateCharge`) mirrors the same rules locally before any balance changes.

- Mandate must exist, be bound to the requesting merchant and not be `pending_activation`, `paused`, `revoked`, `expired` or `completed`.
- Requested amount must be positive and within the mandate's per-charge maximum, lifetime cap (`totalCap`) and `maxCharges` count. When `exactAmount` is set, the charge must match it exactly.
- Invoices are unique per merchant. Live retries with identical terms return the existing receipt. A different purchase needs a fresh invoice. Recurring permissions collect at most once per UTC calendar month or year. API intervalDays values 30 and 365 select these calendar periods. They do not guarantee elapsed days between charges. Use 0 for nonrecurring payments. The displayed next charge date is a scheduling estimate.
- When `allowPriceIncrease` is `false`, a charge above the last approved amount requires fresh customer approval.
- Renewals require customer approval when `requireRenewalApproval` is set or `autoRenew` is off; the next charge date advances after each confirmed recurring charge.
- The vault must have sufficient available balance.
- Delegated agent charges additionally require an active, unexpired agent; a merchant and category on the allowlist; remaining monthly budget; the per-transaction limit; the child mandate cap; and owner approval above the approval threshold.
- Contract declines do not debit the vault. Interrupted requests remain unconfirmed until reconciled.

Agent requests above the approval threshold are queued as **Pending approvals** in `/agents`, where the owner can approve or decline them. Hard limits (allowlist, category, budget, per-transaction cap) cannot be overridden by approval.

## Architecture

- **Next.js 16 App Router, React 19, TypeScript**, custom CSS design system in `app/globals.css` (Botanical Glass; see `DESIGN.md` and `PRODUCT.md`).
- `contracts/` — single Soroban contract covering vault accounting, merchant registry, mandates, agent budgets, settlement, fees and the accounting invariant.
- `lib/stellar/` — server-only chain integration: config validation, RPC clients, ScVal encoding, snapshot mapping, contract invocation, error decoding, amounts and the live journal.
- `app/api/v1/` — dynamic route handlers that expose the chain service to the browser and developer surface.
- `lib/store.tsx` — dual-mode client state provider. It hydrates from `/api/v1/chain/snapshot` behind a sync gate in live mode, uses the seeded localStorage ledger only when the server reports demo mode, and routes mutations to the API when live.
- `lib/data.ts` — seeded merchants, mandates, charges, settlements, agents and deterministic demo hashes for fallback mode.
- `components/` — client surfaces for each route (dashboard, checkout, agent console, settlement explorer, developer platform, docs).

### API surface

All chain routes live under `/api/v1` and are dynamic:

| Area | Routes |
| --- | --- |
| Identity | `GET /me` |
| Chain | `GET /chain/status`, `GET /chain/snapshot` |
| Mandates | `GET, POST /mandates`, `GET, PATCH /mandates/:id`, `POST /mandates/:id/pause`, `/resume`, `/revoke`, `/renewal` |
| Activation | `POST /activations`, `POST /activations/:id/approve` |
| Charges | `GET, POST /charges`, `GET /charges/:id` |
| Settlements | `GET /settlements`, `POST /settlements/batch`, `POST /settlements/claim` |
| Agents | `GET, POST /agents`, `GET /agents/:id/budget`, `POST /agents/:id/purchase`, `/approve`, `/decline`, `/revoke` |
| Webhooks | `GET, POST /webhooks`, `DELETE /webhooks/:id`, `POST /webhooks/:id/test`, `GET /webhooks/deliveries` |
| Vault | `GET, POST /vault` |

The bundled `/docs` route documents the contract function surface, lifecycle and charge execution path shown in the product.

## Merchant integration API

The `/api/v1` routes are a real integration surface, not UI mocks. External merchants authenticate with a scoped key; the bundled dashboard calls the same routes as a same-origin operator session (disable that with `MANDATE_REQUIRE_API_KEY=true`).

### Configure keys

Keys can be created and revoked from the operator developer console (`/developers`, calling `GET/POST /api/v1/keys` and `DELETE /api/v1/keys/:id`). Managed keys are generated as `mdt_live_…`, shown once, and stored as SHA-256 hashes in Convex. Environment keys in `.env.local` remain supported for bootstrap and are listed as read-only.

```bash
# JSON array (recommended): one record per merchant
MANDATE_API_KEYS='[{"key":"mdt_live_…","merchantId":"reel","label":"ReelRank integration key"}]'

# Or a single key
MANDATE_API_KEY=mdt_live_…
MANDATE_API_MERCHANT=reel
```

Supported scopes: `charges:write`, `charges:read`, `mandates:read`, `mandates:write`, `activations:write`, `settlements:read`, `settlements:write`, `webhooks:read`, `webhooks:write`, `agents:read`, `agents:write`. A key without an explicit `scopes` array gets the merchant default set, which excludes `mandates:write` and `agents:*`. Environment keys are compared in constant time; managed keys are looked up by SHA-256 hash and checked for `active`.

Customer-side actions stay with the operator: `POST /api/v1/vault`, `POST /api/v1/settlements/batch`, and agent approve/decline/revoke return `403 operator_only` for merchant API keys. Merchant keys can charge within their own merchant scope, submit agent purchases, claim their own settlements and receive signed webhooks, but can never withdraw customer funds or approve their own overspend.

### Authenticate and check identity

```bash
curl -s http://localhost:3000/api/v1/me \
  -H "Authorization: Bearer $MANDATE_API_KEY"
```

```json
{
  "ok": true,
  "mode": "live",
  "account": {
    "type": "api_key",
    "merchantId": "reel",
    "label": "ReelRank integration key",
    "scopes": ["charges:write", "charges:read", "mandates:read", "…"],
    "keyHint": "mdt_live_b2…a1b2"
  }
}
```

Missing or unknown keys return `401` (`unauthorized` / `invalid_api_key`); a valid key missing a required scope returns `403 insufficient_scope`; a key acting on another merchant's mandate, charge, endpoint or settlement returns `403 merchant_mismatch`.

### Submit a charge

```bash
curl -s http://localhost:3000/api/v1/charges \
  -H "Authorization: Bearer $MANDATE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "mandateId": "mdt_…",
    "invoiceId": "inv_2026_001",
    "amount": 15,
    "merchantId": "reel"
  }'
```

`invoiceId` is the idempotency key: replaying the same invoice with the same mandate and amount returns the original confirmed charge without moving funds again; reusing it with different terms returns `409 invoice_conflict`. Contract-level declines return `{ "ok": false, "status": "declined", "code": "over_limit" | "duplicate" | "paused" | … }` and leave vault and merchant balances unchanged. A key bound to a merchant cannot charge a different merchant.

### Webhooks

Register an HTTPS endpoint (`http://localhost` is allowed for local testing). The signing secret is returned once at creation and omitted from subsequent list reads.

```bash
curl -s http://localhost:3000/api/v1/webhooks \
  -H "Authorization: Bearer $MANDATE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://merchant.example/webhooks/mandate"}'
```

Events: `mandate.created`, `mandate.activation_requested`, `mandate.activated`, `mandate.updated`, `mandate.paused`, `mandate.resumed`, `mandate.revoked`, `charge.confirmed`, `charge.declined`, `settlement.completed`, `agent.budget_exceeded`, plus `webhook.test` for `POST /api/v1/webhooks/:id/test`.

An endpoint must subscribe to at least one of the real events listed above (or omit `events` to receive all of them). `webhook.test` is sent only when you call the test endpoint and cannot be the only event filter.

Every delivery carries `X-Mandate-Event`, `X-Mandate-Event-Id`, `X-Mandate-Timestamp` and `X-Mandate-Signature: t=<unix>,v1=<hex>`. The signature is HMAC-SHA256 over `${timestamp}.${rawBody}` using the endpoint secret. Verify over the raw body, reject timestamps outside your tolerance window, and deduplicate by event ID. Delivery attempts are recorded in `/api/v1/webhooks/deliveries`.

With Convex enabled, deliveries are queued in the `webhookDeliveries` table and processed by a Convex action with up to 6 attempts on 5xx/408/429/timeout and exponential backoff (30s, 2m, 10m, 30m, 2h). Operators can re-queue a failed delivery with `POST /api/v1/webhooks/deliveries/:id/retry`. Without Convex, the file fallback keeps the single in-process retry path. There is no dead-letter store.

### SDK packages

Typed packages live in `packages/` and are wired as npm workspaces:

| Package | Purpose |
| --- | --- |
| [`@mandate/sdk`](packages/sdk) | Typed REST client for every `/api/v1` route plus `verifyMandateWebhook` HMAC helper |
| [`@mandate/checkout`](packages/checkout) | Payment-code parsing/formatting and merchant checkout flow |
| [`@mandate/react`](packages/react) | `MandateProvider`, `useMandateClient` and `useMandateMe` |
| [`@mandate/agent`](packages/agent) | Delegated budget checks and agent purchase helpers |
| [`@mandate/mcp`](packages/mcp) | Stdio MCP server exposing MANDATE tools to AI agents |

They are shipped as TypeScript source from this monorepo (`npm pack ./packages/sdk`) and are not yet published to the public npm registry. Import them via the workspace or pack them locally.

## Stellar / Soroban integration

The live path is a real Stellar testnet integration:

| Sponsor surface | Implementation | Deployment / evidence |
| --- | --- | --- |
| Soroban smart contract | `contracts/src/lib.rs` — vault accounting, merchant registry, mandates, agents, settlements, fees and `invariant()` | `CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ` ([Stellar Lab](https://lab.stellar.org/r/testnet/contract/CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ)); WASM hash `4718b51f8af8e76dee21d6661a1db0a3083642f0c57381f5383b726bfa54fbc3` |
| Stellar SDK transaction path | `lib/stellar/client.ts`, `lib/stellar/service.ts`, `lib/stellar/scval.ts`, `lib/stellar/mapper.ts` | Builds, simulates, signs and submits Soroban invocations through `https://soroban-testnet.stellar.org`; real transaction hashes are listed in [docs/evidence.md](docs/evidence.md) |
| Testnet USDC SAC | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` | Stellar testnet asset only; no mainnet or real funds |
| Convex persistent journal | `convex/journal.ts`, `convex/schema.ts`, `lib/stellar/journal.ts` | Primary supplemental-state store in production (`merry-stoat-904`); `.mandate-live-state.json` is the single-process local fallback |
| Hosted application | Next.js 16 App Router on Render | `https://mandate-f5uq.onrender.com` (live testnet mode) |

- **Contract verification:** The server builds transactions with `@stellar/stellar-sdk`, simulates them through Stellar RPC, submits signed Soroban invocations and waits for confirmation. Read methods are batched into a single snapshot.
- **Snapshots:** `GET /api/v1/chain/snapshot` reads merchants, mandates, charges, agents, settlements, vault accounting, fee settings and the `V + C + M + F + R` invariant from the contract, then merges server-side journal metadata for display. Concurrent snapshot requests share one in-flight read, and transient RPC failures are retried twice before the route reports an error.
- **Signing boundary:** The browser never receives secret keys. By default the server signs with the configured testnet admin, customer and merchant accounts; setting `MANDATE_SIGNER_URL` delegates signing to an external service that returns a signed transaction for hash verification. Neither mode is a production custody or key-management design.
- **Off-chain journal:** Convex stores transaction hashes, vault history, declined charges, agent activity, pending approvals, operations, webhook endpoints, webhook deliveries (with attempt logs and retry state), hashed managed API keys and settlement automation runs in normalized tables. Without `CONVEX_URL`, the server falls back to `.mandate-live-state.json` (gitignored, mode `600`, single-process only).
- **Accounting authority:** Contract state is authoritative for balances, mandate status, charges and settlements. Declined requests and pending approvals do not move funds. The journal supplements records that do not live on-chain.
- **Fallback behavior:** If live mode is not configured, `/api/v1/chain/status` reports demo mode and the browser stays on the seeded localStorage ledger with demo labels. If live mode is configured, the app starts behind a sync gate and only renders the contract snapshot; a failed initial read shows an honest error screen with **Retry live sync** rather than falling back to seed data. If an already-loaded live session later loses connectivity, the last live snapshot is retained with a `lastError` indicator.
- **Network and limits:** The live deployment uses Stellar testnet USDC only. Mainnet requires explicit opt-in variables (`STELLAR_NETWORK=public`, `MANDATE_ALLOW_MAINNET=true`) and has not been operated in production. Managed API keys are created in the operator console; webhook deliveries use a Convex retry queue (6 attempts, exponential backoff, manual retry, no dead-letter store); Convex schedules settlement every 15 minutes through a secret-protected maintenance endpoint. Contract state cannot be reset in place; use the redeploy runbook. This repository is not audited and is not a production payment system.

## Tests and verification

Historical release audit reproduced from commit `45b2e55` on 2026-12-26 (full logs in `docs/evidence/`):

```bash
npm ci
npm run typecheck
npm test
STELLAR_CLI_VERSION=30.0.1 cargo test --manifest-path contracts/Cargo.toml
npm run build
```

The [current release checks](docs/judging.md) cover checkout and onboarding. The following results are historical baselines from earlier revisions.

| Check | Result | Evidence |
| --- | --- | --- |
| `npm run typecheck` | exit 0 | `docs/evidence/commands-2026-12-26.log` |
| `npm test` | 24/24 pass, 0 skipped | `docs/evidence/commands-2026-12-26.log` |
| `cargo test --manifest-path contracts/Cargo.toml` | 14/14 pass | `docs/evidence/commands-2026-12-26.log` |
| `npm run build` | exit 0 (Next.js 16.5.1) | `docs/evidence/build-2026-12-26.log` |
| `node scripts/verify-integration-api.mjs` (local live) | 30/30 pass | `docs/evidence/integration-api-local-final.log` |
| Hosted integration suite (see [callback setup](docs/judging.md#integration-callback)) | 28/30 — the two failures use a `127.0.0.1` webhook receiver unreachable from Render; a public receiver separately verified delivery and valid HMAC | `docs/evidence/integration-api-prod-final.log`, `docs/evidence/prod-webhook-check-final.log` |
| `node scripts/verify-mandate.mjs` (fresh isolated testnet contract) | 20/20 pass | `docs/evidence/verify-mandate-fresh-testnet.log` |
| `node docs/evidence/ui-audit.mjs` (production, 11 routes × 360/768/1440) | 33/33 clean, 0 errors | `docs/evidence/ui-audit-prod-final.log` |
| `node docs/evidence/ui-audit.mjs` (UTC server + Africa/Lagos browser) | 33/33 clean | `docs/evidence/ui-audit-local-utc.log` |
| `node docs/evidence/demo-mode-audit.mjs` | 7/7 pass | `docs/evidence/demo-mode-audit.log` |
| Clean checkout of `45b2e55`: `npm ci`, typecheck, tests, build, demo audit | all pass | `docs/evidence/clean-checkout-45b2e55.log` |

Walkthrough release (`a55d5be`, 2026-12-26). The [hosted tour](https://mandate-f5uq.onrender.com/app?tour=1) was verified through all four steps using the demo account. The checkout and settlement pages returned HTTP 200. The Stellar testnet snapshot reported 80 tokens against 80 in liabilities at ledger 6,457,476. This check did not connect Freighter or submit a transaction.

Previous release (`d552d44`, 2026-12-26): `npm run typecheck` exit 0, `npm test` 32/32 pass with 0 skipped, `npm run build` exit 0, `npx convex dev --once` succeeded, and `npx convex deploy` shipped production deployment `merry-stoat-904`. Render clean deploy `dep-dcnr39f40ujc7380bb70` is live at https://mandate-f5uq.onrender.com on Stellar testnet; production smoke verified the managed-key lifecycle, durable webhook queue with 6 migrated deliveries, 15-minute settlement automation with a recorded idle run, and a balanced chain invariant. See `docs/evidence/prod-product-limits-smoke.log`.

The UI/demo audit scripts need Playwright available (`PLAYWRIGHT_PATH=/path/to/playwright/index.mjs`); the demo-mode audit expects a demo server on `:3100` (`MANDATE_CHAIN_MODE=demo npm run start -- -p 3100`). With the server running in live mode, quick smoke checks are:

```bash
curl -sS http://localhost:3000/api/v1/chain/status
curl -sS http://localhost:3000/api/v1/chain/snapshot
curl -sS http://localhost:3000/api/v1/me -H "Authorization: Bearer $MANDATE_API_KEY"
node scripts/verify-integration-api.mjs
```

## Trust assumptions, scope and limitations

- **Testnet deployment, not audited.** The live app runs on Stellar testnet with testnet USDC. Mainnet is blocked unless explicitly enabled and tested; do not use this for real funds or production custody.
- **Signing keys.** The default deployment signs for the configured demo actors server-side so a reviewer can complete the journey without a wallet. Remote signing is supported via `MANDATE_SIGNER_URL`, but neither mode is a production custody or key-management design.
- **Contract is authoritative; Convex is normalized but single-deployment.** Balances, mandates, charges, agents and settlements are read from the Soroban contract. Convex stores supplemental records in normalized tables (`kv`, `records`, `webhookDeliveries`, `apiKeys`, `automationRuns`) within a single deployment — still a demo-grade shared store, not a multi-tenant data model and not a second balance ledger.
- **Scheduled settlement with manual override.** Convex triggers a secret-protected settlement batch every 15 minutes when obligations exist and records each run; operators can still run a batch or let a merchant claim independently. The cron can be disabled with `MANDATE_AUTO_SETTLE_ENABLED=false`.
- **Durable webhook retries, no dead-letter store.** Convex queues deliveries and retries 5xx/408/429/timeout up to 6 attempts with exponential backoff; operators can re-queue failed deliveries. `webhook.test` is delivered only by the test endpoint. There is no dead-letter dashboard or replay tooling beyond manual retry.
- **Managed API keys in an operator console.** Hashed keys with per-merchant binding and scopes can be created and revoked in `/developers`; environment keys in `MANDATE_API_KEYS` remain supported. There is no per-user self-service account system or billing for API access.
- **In-repo SDK packages, not npm-published.** `@mandate/sdk`, `@mandate/checkout`, `@mandate/react`, `@mandate/agent` and `@mandate/mcp` exist under `packages/*` and are wired as workspaces, but are not published to the public npm registry.
- **Shared mutable demo state.** The deployed testnet contract is shared by all reviewers and cannot be reset from the UI. `npm run demo:reset` clears off-chain journal state; a fresh contract requires `node scripts/deploy-testnet.mjs --redeploy`. Judges may still see mandates or charges created by earlier reviewers.
- **Owner submission pending.** Official event rules are captured in [docs/event.md](docs/event.md) and a copy-ready BUIDL pack is in [docs/submission.md](docs/submission.md); the owner is submitting directly, so portal completion and receipt capture remain open (`ENT-05`, `SUB-01`, `SUB-02`).
- **Independent review pending.** An outside tester has not yet run the judge flow (`JUD-01`–`JUD-03`).

Explicit exclusions and stack trade-offs are recorded in [docs/decisions.md](docs/decisions.md). The app uses custom CSS, React context and inline SVG instead of the brief's Tailwind/Radix/Motion/Three.js/D3/Zustand stack, and Next.js routes + Convex instead of Fastify/PostgreSQL/Prisma. The Soroban contract and Stellar SDK path are integrated live.

## Scope, provenance and credits

- **Provenance:** Built for this hackathon; the first commit is dated 2026-12-24 (within the 2026-12-14 → 2026-12-29 submission window). No pre-existing application code or forks were reused. The demo film lives in a separate local project (`mandate-video`, 2:55, 1920×1080, 30 fps) and is hosted at https://youtu.be/j1jv9qqgAuA; see [docs/demo.md](docs/demo.md). The film uses recorded live-app captures and synthesized narration/score. The event makes a demo video optional and sets no duration, format or AI-disclosure rules ([docs/event.md](docs/event.md)).
- **Demo data is labelled.** ReelRank, Quill and Stack are demonstration merchants. Browser fallback mode uses a seeded `localStorage` ledger; live mode reads the Stellar testnet contract. Internal trials and synthetic fixtures are not counted as external usage.
- **Credits:** MANDATE contributors. Third-party open-source dependencies: Next.js (MIT), React/React DOM (MIT), `@stellar/stellar-sdk` (Apache-2.0), Convex (Apache-2.0), `lucide-react` (ISC), `qrcode.react` (ISC), Fontsource packages (OFL-1.1).
- **License:** MIT — see [LICENSE](LICENSE). Official Rules §9 let the project stay under whatever license the entrant chooses, so MIT is compliant.
- **Supporting docs:** [docs/architecture.md](docs/architecture.md), [docs/decisions.md](docs/decisions.md), [docs/demo.md](docs/demo.md), [docs/event.md](docs/event.md), [docs/submission.md](docs/submission.md), [docs/evidence.md](docs/evidence.md).

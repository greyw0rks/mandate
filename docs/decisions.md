# Decisions, trade-offs and scope

This file records the implementation choices that differ from the original hackathon brief,
what was deliberately cut, and the changes made during the build window. It is the companion
to `PRODUCT.md` (product truth) and `docs/evidence.md` (what was actually verified).

## Stack: brief vs delivered

The brief listed Next.js, Tailwind or CSS Modules, Radix, Motion, Three.js, D3/Visx,
Zustand/TanStack Query, Fastify/PostgreSQL/Prisma, Soroban and the Stellar SDK. The delivered
stack is smaller and keeps the parts that carry the product:

| Area | Brief | Delivered | Why |
| --- | --- | --- | --- |
| Framework | Next.js | Next.js 16 App Router, React 19, TypeScript | As requested. |
| Styling | Tailwind / CSS Modules | Custom CSS design system (`app/globals.css`, Botanical Glass) | One coherent visual language and fewer moving parts. |
| UI primitives | Radix | Native elements + `lucide-react` icons | No component library needed for the surfaces built. |
| Motion | Motion / Three.js | CSS transitions and inline SVG (`components/PaymentCredential.tsx`) | The payment credential is an inline SVG; the film (separate repo) used Three.js for its credential shot. |
| Data viz | D3 / Visx | Inline SVG/CSS bars and the utilisation ring | Only two charts are shown; no charting dependency needed. |
| State | Zustand / TanStack Query | React context (`lib/store.tsx`) | Single provider with live/demo hydration; snapshot reads are simple fetches. |
| Backend | Fastify / PostgreSQL / Prisma | Next.js route handlers + Convex normalized tables + `localStorage` fallback | No separate server to deploy; Convex persists supplemental state, webhooks, keys and automation runs; the contract is the authoritative ledger. |
| Chain | Soroban + Stellar SDK | Soroban contract (`contracts/src/lib.rs`) + `@stellar/stellar-sdk` 17.4 on Stellar testnet | As requested, integrated live. |
| SDK packages | `@mandate/sdk`, `@mandate/checkout`, `@mandate/react`, `@mandate/agent`, `@mandate/mcp` | **Implemented in-repo** under `packages/*` as npm workspaces, with tests for the SDK/checkout/agent surfaces and a stdio MCP server. They are not yet published to the public npm registry. | Closes the integration-surface gap without adding a publish pipeline during the hackathon. |

## Persistence: normalized Convex tables

- Soroban contract state is authoritative for balances, mandates, charges, agents,
  settlements and the accounting invariant.
- Supplemental records live in normalized Convex tables (`convex/schema.ts`): `kv`
  (transaction hashes), `records` (vault history, agent activity, pending approvals,
  declined charges, operations, webhook endpoints), `webhookDeliveries`, `apiKeys` and
  `automationRuns`. The legacy `journal` singleton remains only for one-shot migration via
  `migrateLegacy` (or `node scripts/migrate-journal-to-convex.mjs --legacy`).
- Without `CONVEX_URL` (offline development), the same journal is stored in
  `.mandate-live-state.json` (mode `600`, gitignored) or `MANDATE_JOURNAL_FILE`. The file
  fallback is suitable for a single server process only.
- Trade-off: normalized tables avoid a single-document hot spot, but the deployment is
  still a shared single-tenant demo store, not a multi-tenant production data model.
- `MANDATE_CONVEX_SECRET` guards journal, key and webhook mutations server-side. Webhook
  endpoint secrets are read only by the internal delivery action and are redacted from
  list snapshots.
- Off-chain reset: `npm run demo:reset` clears normalized journal tables, deliveries and
  automation runs while preserving managed keys by default (`--include-keys` removes
  them). On-chain contract state still requires `node scripts/deploy-testnet.mjs --redeploy`.

## API keys: managed console plus environment keys

- Operators can create and revoke scoped keys from the same-origin developer console
  (`GET/POST /api/v1/keys`, `DELETE /api/v1/keys/:id`). Managed keys are `mdt_live_…`
  secrets shown once, stored as SHA-256 hashes in Convex, and checked for `active`.
- Environment keys remain supported through `MANDATE_API_KEYS` (JSON array or compact
  `key:merchant:scopes` list) or the single `MANDATE_API_KEY` / `MANDATE_API_MERCHANT` pair.
- A key without an explicit `scopes` array receives the merchant default set
  (`charges:write`, `charges:read`, `mandates:read`, `activations:write`,
  `settlements:read`, `settlements:write`, `webhooks:read`, `webhooks:write`). An explicit
  `scopes` array fails closed: empty or unknown scopes grant nothing.
- The bundled dashboard acts as a same-origin operator session. Setting
  `MANDATE_REQUIRE_API_KEY=true` turns that off for API-only deployments.
- Customer-side actions (`POST /api/v1/vault`, `POST /api/v1/settlements/batch`,
  agent approve/decline/revoke) are operator-only and return `403 operator_only` to merchant
  keys.
- There is no per-user account system or API billing; the console is operator-only.

## Signing model

- By default the server holds actor keys (admin, customer, merchant callers and payout
  accounts) generated by `scripts/deploy-testnet.mjs`. The browser never receives them.
- Setting `MANDATE_SIGNER_URL` switches to remote signing: the app posts the unsigned
  transaction XDR and network passphrase to an external signer and verifies the returned
  transaction hash before submission. `MANDATE_SIGNER_TOKEN` adds bearer auth.
- The network defaults to testnet. Mainnet requires `STELLAR_NETWORK=public`,
  `MANDATE_ALLOW_MAINNET=true`, an HTTPS non-localhost RPC URL and the mainnet USDC SAC;
  it is implemented as a guardrail, not an operated production deployment.
- This is a demo convenience so a judge can run the whole journey without a wallet. It is
  **not** production custody or key management; a production version would move customer
  signing to the user's wallet.

## Settlement and webhooks

- Convex runs a cron every 15 minutes (`convex/crons.ts` -> `convex/settlement.ts`) that
  calls the secret-protected `POST /api/v1/maintenance/settlement` route and records each
  run in `automationRuns`. The Settlement Explorer shows automation status and the last
  run; operators can still trigger a batch manually and merchants can claim independently.
  Automation can be disabled with `MANDATE_AUTO_SETTLE_ENABLED=false`.
- Webhooks deliver events with `X-Mandate-*` headers and an HMAC-SHA256 signature over
  `${timestamp}.${rawBody}`. With Convex enabled, deliveries are queued in
  `webhookDeliveries` and processed by an action with up to 6 attempts on
  5xx/408/429/timeout and exponential backoff (30s, 2m, 10m, 30m, 2h). The manual retry
  endpoint re-queues a failed delivery. There is no dead-letter store, so delivery remains
  best-effort under prolonged receiver outages.

## Failure-handling decisions

- **Amounts:** `toAtomic` rejects more than 7 decimal places instead of rounding.
- **Idempotency:** `invoiceId` is the charge idempotency key. Identical replay returns the
  original charge; different terms return `409 invoice_conflict`. Contract-level replay and
  second-period charges revert (#16, #18).
- **RPC retries:** read retries back off over 350 ms, 900 ms and 2000 ms; a transaction
  submit retries by hash so a retry cannot double-spend.
- **Ambiguous submit:** operations stay pending and are marked failed after 210 s; the UI
  surfaces pending status instead of reporting success.
- **UTC display:** all formatted dates/times use UTC (`lib/format.ts`). This was fixed on
  2026-12-26 after the production audit found React hydration error #418 on six routes
  (Render renders in UTC, the browser in Africa/Lagos).

## Security hardening (2026-12-26)

- API-key scopes fail closed for explicit scope lists.
- Mandate, charge, activation and agent routes enforce merchant ownership
  (`assertMerchantAccess`) and scope checks server-side.
- `GET /api/v1/mandates` and `GET /api/v1/charges` are scoped to the calling merchant.
- Cross-merchant reads, charges, pause/PATCH attempts, vault access, settlement batches and
  agent purchases are rejected; see `docs/evidence/integration-api-local-final.log`.

## Changes during the build window

| Date (2026) | Change | Reason |
| --- | --- | --- |
| Dec 24 | Initial implementation, Soroban contract, live testnet deployment | Core product. |
| Dec 24 | Convex-backed journal + file fallback | Persistent supplemental state across Render restarts. |
| Dec 24 | Rebrand demo merchant from "Reel" to **ReelRank** | Match the demonstration subscription platform used in the film; USDC price stays 15.00. |
| Dec 25 | Demo film delivered (separate `mandate-video` project, 2:55) | Shows ReelRank 15.00 authorization, 40.00 over-limit rejection and same-period rejection. |
| Dec 26 | Scoped-key ownership checks, fail-closed scopes, retry/pending reconciliation, 7-decimal rejection | Close authorization and chain-reliability gaps found in review. |
| Dec 26 | UTC timestamp formatting | Fix SSR hydration mismatch between Render (UTC) and browsers east/west of UTC. |
| Dec 26 | Unit tests (`tests/`), 30-check integration script, UI/demo audits | Definition-of-Done evidence. |
| Dec 26 | Captured official Full Orbit rules, hosted demo video and prepared submission pack | Close the submission-readiness blockers (`docs/event.md`, `docs/submission.md`). |

## Explicit exclusions

- Operated Stellar mainnet deployment, real USDC, real custody or audited production use
  (mainnet exists only behind explicit opt-in guardrails and is untested).
- Per-user self-service accounts, API billing or a hosted key portal for end users.
- Published npm releases of the `@mandate/*` packages (implemented in-repo only).
- A dead-letter queue or automatic replay dashboard for webhooks.
- User accounts, login, emails or notifications.
- Multi-tenant Convex isolation (the deployment is one shared demo store).

## Prior work and provenance

- The repository was created for this event; the first commit (`26dccf6`) is dated
  2026-12-24 and contains the initial MANDATE implementation.
- No pre-existing application code or forks were reused. The demo film lives in a separate
  local project (`/home/greyw0rks/mandate-video`), is not required to run the app, and is
  hosted at https://youtu.be/j1jv9qqgAuA.
- Third-party dependencies are open source: Next.js (MIT), React/React DOM (MIT),
  `@stellar/stellar-sdk` (Apache-2.0), Convex (Apache-2.0), `lucide-react` (ISC),
  `qrcode.react` (ISC), Fontsource packages (OFL-1.1).
- The repository is licensed under MIT (`LICENSE`, copyright 2026 MANDATE contributors).
  Official Rules §9 let the project stay under whatever license the entrant chooses, so MIT
  is compliant (`docs/event.md`).

## Known limitations and next experiments

- Server-held signing keys by default; remote signer support exists, but wallet signing is
  not implemented.
- Single-instance journal semantics for the file fallback; normalized Convex tables behind
  one shared deployment in production.
- Webhook delivery retries are durable in Convex but there is no dead-letter store.
- The deployed contract ledger is shared and mutable; off-chain reset is scripted, on-chain
  reset requires a fresh deploy.
- No independent usability test yet (see `docs/evidence.md` §7).
- No automated colour-contrast audit; keyboard focus, reduced motion and viewport overflow
  are covered by `docs/evidence/ui-audit.mjs`.
- Next experiment: an independent first-time user runs the two-minute verification without
  coaching, recording where they hesitate.

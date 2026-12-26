# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js 16 (App Router), React 19, TypeScript, custom CSS design system, Lucide icons, `@stellar/stellar-sdk` 17.4, Convex for persistent supplemental state, a Soroban contract deployed to Stellar testnet, npm workspaces for the `@mandate/*` SDK packages, and a browser-persisted localStorage fallback ledger.

The brief specifies Next.js, Tailwind or CSS Modules, Radix, Motion, Three.js, D3/Visx, Zustand/TanStack Query, Fastify/PostgreSQL/Prisma, Soroban, and Stellar SDK for the full hackathon build. This implementation deliberately uses a smaller stack: custom CSS instead of Tailwind/Radix, CSS and inline SVG motion instead of Motion/Three.js, React context instead of Zustand/TanStack Query, and Next.js API routes with Convex (normalized tables for journal records, webhook deliveries, hashed API keys and automation runs) plus a localStorage fallback instead of Fastify/PostgreSQL/Prisma. The Soroban contract and Stellar SDK path are integrated live; testnet actor keys are server-held by default and can be delegated to an external signer through `MANDATE_SIGNER_URL`.

## Users and jobs

- Consumers who want to control recurring charges and one-off payments without giving merchants unrestricted access to their balance.
- Merchants who want to accept a payment code at checkout, collect authorized charges, and receive consolidated settlements.
- AI agents that need delegated, bounded spending authority with the ability to prove every purchase.
- Developers who need a small, legible API and checkout integration.

## Product truth

MANDATE is a programmable payment authorization network built on Stellar. A customer creates a reusable payment code and defines who may charge them, the maximum amount, the billing interval, the expiry and the funding source. The code is not sufficient by itself: a merchant presents it at checkout and the customer approves the specific billing relationship. After activation, charges are validated against the mandate and the customer remains able to pause, revoke or change permissions.

Core product surface:

- Consumer dashboard inspired by the supplied reference: Automatic Payments, utilisation ring, balance metrics, filter pills, selected mandate inspector and stacked cream merchant cards.
- First-run guided walkthrough that lets visitors connect a Freighter testnet wallet or continue with the seeded demo account, then walks through creating a payment code, testing ReelRank checkout and inspecting settlement. The walkthrough can be replayed from the profile menu.
- Five-stage mandate creation flow ending in a generated payment code.
- Merchant checkout with payment-code entry, explicit customer activation and a charge attempt flow.
- Contract-enforced charges: over-limit, unauthorized-merchant, duplicate-invoice, paused, revoked and agent-budget failures are declined with precise reasons; balances and merchant entitlements do not change.
- Agent budget and nested permissions with a playground, pending owner approvals and revocation.
- Settlement Explorer that aggregates confirmed charge obligations and consolidates them into a payout batch or independent merchant claim.
- Developer platform covering the REST integration surface, a same-origin operator console for creating and revoking hashed scoped API keys, environment-provisioned keys, signed webhook endpoints and deliveries with a durable Convex retry queue, derived charge-request history and a test charge against an active mandate.
- SDK integration suite in `packages/`: `@mandate/sdk` (typed REST client and webhook verifier), `@mandate/checkout` (payment-code checkout flow), `@mandate/react` (provider and hooks), `@mandate/agent` (delegated budget helpers) and `@mandate/mcp` (stdio MCP server).
- Documentation page that reports live testnet versus browser-fallback status at request time.

## Runtime modes and assumptions

- **Live mode:** when `MANDATE_CHAIN_MODE=live` and the contract variables are present, the Next.js API routes simulate, sign and submit Soroban contract transactions. The default network is Stellar testnet; mainnet is refused unless `STELLAR_NETWORK=public` and `MANDATE_ALLOW_MAINNET=true` are set with an HTTPS non-localhost RPC and mainnet USDC token. The browser fetches snapshots from `/api/v1/chain/snapshot` and never receives secret keys.
- **Browser fallback:** when live mode is not configured, the same flows run against a localStorage ledger seeded from the brief's example merchants (ReelRank, Quill, Stack), and the UI labels the fallback honestly. When live mode is configured, the app gates on the contract snapshot and shows a retry state if Stellar RPC is unreachable instead of presenting seed data as live state.
- **Account choice:** first-time visitors can choose between connecting a Freighter wallet on Stellar testnet and the seeded demo account. The demo account remains available from the walkthrough, the profile menu and the live sync error gate. Wallet connection links the Freighter testnet address as a UI identity; live testnet transactions are still signed by the configured server-held or remote testnet signer.
- The live deployment uses example merchants registered on testnet and server-held testnet actor keys. Those keys are a demo convenience, not a production custody or key-management model. Setting `MANDATE_SIGNER_URL` switches signing to an external service that returns a signed transaction for hash verification.
- The live deployment uses testnet USDC only; no real-world funds are at risk. Contract state is shared, mutable testnet state and cannot be reset in place. A clean ledger requires redeploying the contract (`node scripts/deploy-testnet.mjs --redeploy`) and clearing off-chain state (`npm run demo:reset`, or removing `.mandate-live-state.json` when using the file fallback).
- Supplemental live state — transaction hashes, vault history, declined charges, agent activity, pending approvals, operations, webhook endpoints, webhook deliveries, hashed managed API keys and settlement automation runs — is stored in normalized Convex tables (`convex/schema.ts`, `convex/journal.ts`) so the app works on serverless or multi-instance hosts. Without `CONVEX_URL` it falls back to the `.mandate-live-state.json` file for local development.
- Convex schedules settlement every 15 minutes by calling the secret-protected `/api/v1/maintenance/settlement` route; runs are recorded in `automationRuns` and surfaced in the Settlement Explorer. Manual batch settlement and independent merchant claims remain available, and automation can be disabled with `MANDATE_AUTO_SETTLE_ENABLED=false`.
- Developer API keys can be created and revoked from the operator developer console (`/api/v1/keys`); managed keys are stored as SHA-256 hashes in Convex and shown once. Environment keys through `MANDATE_API_KEYS` / `MANDATE_API_KEY` remain supported and are listed as read-only. There is still no per-user self-service account or billing system.
- Webhook endpoints, signing secrets and delivery attempts persist in Convex. With Convex enabled, deliveries are queued and retried up to 6 times with exponential backoff on 5xx/408/429/timeout, with a manual retry endpoint; there is no dead-letter store.
- The brief supplies the visual direction and reference image directly, so no separate discovery interview was run.

## Success

The visitor can understand MANDATE in one screen, create a payment code, bind it to a merchant, watch an authorized charge succeed on the live or fallback ledger, watch an over-limit or duplicate charge fail with an unchanged balance, and see merchant entitlements consolidate into a settlement. The experience stays usable with motion disabled and on mobile.

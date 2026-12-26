# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js 16 (App Router), React 19, TypeScript, custom CSS design system, Lucide icons, `@stellar/stellar-sdk` 17.4, Convex for persistent supplemental state, a Soroban contract deployed to Stellar testnet, and a browser-persisted localStorage fallback ledger.

The brief specifies Next.js, Tailwind or CSS Modules, Radix, Motion, Three.js, D3/Visx, Zustand/TanStack Query, Fastify/PostgreSQL/Prisma, Soroban, and Stellar SDK for the full hackathon build. This implementation deliberately uses a smaller stack: custom CSS instead of Tailwind/Radix, CSS and inline SVG motion instead of Motion/Three.js, React context instead of Zustand/TanStack Query, and Next.js API routes with a Convex-backed server journal plus localStorage fallback instead of Fastify/PostgreSQL/Prisma. The Soroban contract and Stellar SDK path are integrated live with server-held testnet actor keys.

## Users and jobs

- Consumers who want to control recurring charges and one-off payments without giving merchants unrestricted access to their balance.
- Merchants who want to accept a payment code at checkout, collect authorized charges, and receive consolidated settlements.
- AI agents that need delegated, bounded spending authority with the ability to prove every purchase.
- Developers who need a small, legible API and checkout integration.

## Product truth

MANDATE is a programmable payment authorization network built on Stellar. A customer creates a reusable payment code and defines who may charge them, the maximum amount, the billing interval, the expiry and the funding source. The code is not sufficient by itself: a merchant presents it at checkout and the customer approves the specific billing relationship. After activation, charges are validated against the mandate and the customer remains able to pause, revoke or change permissions.

Core product surface:

- Consumer dashboard inspired by the supplied reference: Automatic Payments, utilisation ring, balance metrics, filter pills, selected mandate inspector and stacked cream merchant cards.
- Five-stage mandate creation flow ending in a generated payment code.
- Merchant checkout with payment-code entry, explicit customer activation and a charge attempt flow.
- Contract-enforced charges: over-limit, unauthorized-merchant, duplicate-invoice, paused, revoked and agent-budget failures are declined with precise reasons; balances and merchant entitlements do not change.
- Agent budget and nested permissions with a playground, pending owner approvals and revocation.
- Settlement Explorer that aggregates confirmed charge obligations and consolidates them into a payout batch or independent merchant claim.
- Developer platform covering the REST integration surface, scoped server-side API keys, signed webhook endpoints and deliveries, derived charge-request history and a test charge against an active mandate.
- Documentation page that reports live testnet versus browser-fallback status at request time.

## Runtime modes and assumptions

- **Live testnet mode:** when `MANDATE_CHAIN_MODE=live` and the contract variables are present, the Next.js API routes simulate, sign and submit Soroban contract transactions on Stellar testnet. The browser fetches snapshots from `/api/v1/chain/snapshot` and never receives secret keys.
- **Browser fallback:** when live mode is not configured, the same flows run against a localStorage ledger seeded from the brief's example merchants (ReelRank, Quill, Stack), and the UI labels the fallback honestly. When live mode is configured, the app gates on the contract snapshot and shows a retry state if Stellar RPC is unreachable instead of presenting seed data as live state.
- The live deployment uses example merchants registered on testnet and server-held testnet actor keys. Those keys are a demo convenience, not a production custody or key-management model.
- Testnet USDC only; no real-world funds are at risk. Contract state is shared, mutable testnet state and cannot be reset from the UI. A clean ledger requires redeploying the contract and clearing the Convex `journal` document (or removing `.mandate-live-state.json` when using the file fallback).
- Supplemental live state — transaction-hash mappings, vault history, declined charges, agent activity, pending approvals, webhook endpoints and delivery attempts — is stored in a Convex document (`convex/journal.ts`) so the app works on serverless or multi-instance hosts. Without `CONVEX_URL` it falls back to the `.mandate-live-state.json` file for local development.
- Developer API keys are provisioned server-side through `MANDATE_API_KEYS` / `MANDATE_API_KEY` with per-key merchant binding and scopes. Webhook endpoints, signing secrets and delivery attempts persist in the Convex-backed server journal. There is no hosted self-service key-management console; keys remain operator-provisioned.
- The brief supplies the visual direction and reference image directly, so no separate discovery interview was run.

## Success

The visitor can understand MANDATE in one screen, create a payment code, bind it to a merchant, watch an authorized charge succeed on the live or fallback ledger, watch an over-limit or duplicate charge fail with an unchanged balance, and see merchant entitlements consolidate into a settlement. The experience stays usable with motion disabled and on mobile.

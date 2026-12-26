# Submission pack — Stellar Hacks: Full Orbit

Prepared 2026-12-26 for the owner to paste into the DoraHacks BUIDL form. The
build agent has **not** submitted the entry; the owner is submitting directly
(see `docs/evidence.md` entries `ENT-05`, `SUB-01`, `SUB-02`).

| Field | Value |
| --- | --- |
| Hackathon | Stellar Hacks: Full Orbit — The 2026 Year in Review Hackathon |
| Event page | https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail |
| Official rules | https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules |
| Deadline | 2026-12-29 20:00 UTC per page structured data; the DoraHacks countdown is the official clock |
| Track | None required (open theme and tech); choose an optional category only if the form asks |

## Copy-ready fields

**Project name:** MANDATE

**Tagline:** Programmable payment authorizations for recurring charges, one-off
payments and delegated AI-agent spending on Stellar.

**One-line pitch:** Can a merchant collect 15 USDC without permission to take 40? Mandate lets a payer approve recurring charges with limits enforced by Stellar Soroban.

**Repository:** https://github.com/greyw0rks/mandate (public, MIT)

**Live demo:** https://mandate-f5uq.onrender.com (Stellar testnet, live mode; the
free instance may take a few seconds to wake)

**Demo video (optional):** https://youtu.be/j1jv9qqgAuA (2:55, 1920×1080, 30 fps)

**Network:** Stellar testnet only

**Contract ID:** `CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ`

- Stellar Lab: https://lab.stellar.org/r/testnet/contract/CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ
- WASM hash: `4718b51f8af8e76dee21d6661a1db0a3083642f0c57381f5383b726bfa54fbc3`
- Testnet USDC SAC: `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`

**Verification transactions** (first three on the shared contract, fourth on a separate deployment)

- ReelRank 15.00 USDC charge: `646ea47f5a691d4c7067db71f6bfc9a13e7d4213181be97867577ed7a0eb00af`
- Agent (Nova → Stack) 5.00 USDC charge: `1d380d41e8b70d6c115cf370b5edb7a3935ed0f87a806b488a0b1426c1b82199`
- Batch settlement payout: `2557878504cc3e81673f2cbc9178b0a888665e50c663e0ba3021691a36f30c1c`
- Fresh isolated-contract verification deploy tx: `5611f57c182ebb265312a3f670f31a59d4d43fc5e1e11ccca7ded189f7e3064b`

**Judge path:** [Open ReelRank](https://mandate-f5uq.onrender.com/checkout/reel), check for live testnet mode and follow the README. [Read-only receipts](https://github.com/greyw0rks/mandate/blob/main/docs/judging.md#read-only-proof) are available if shared funds run low. Browser simulation has no on-chain effects.

**Short description:**

MANDATE is a programmable payment authorization network on Stellar. A customer
creates a reusable payment code that defines who may charge them, the maximum
amount, billing interval, expiry and funding source. A merchant presents the code
at checkout and the customer approves the billing relationship before money can
move. Soroban enforces the limits atomically: a 15.00 USDC authorization accepts
15.00, rejects a 40.00 charge, and rejects a second charge in the same
UTC calendar month, leaving balances unchanged on both rejections. The same model gives AI agents bounded,
revocable budgets, and gives merchants consolidated settlement payouts.

**Full description:**

A subscription merchant accepting USDC can request a transfer each month.
MANDATE lets the customer authorize a recurring amount once, with a limit
that Soroban checks every time the merchant collects. Calendar periods reset
at UTC month or year boundaries. The shared testnet signer executes the
transactions. Connecting a wallet links an identity only.

- **Consumers** create a 16-digit payment code with a per-charge cap, billing
  period and expiry, then explicitly approve the billing relationship. They can
  pause, edit or revoke the authorization at any time.
- **Merchants** accept the code at a hosted checkout and submit charges through
  the dashboard or the REST API. Over-limit, unauthorized-merchant, duplicate
  invoice, paused/revoked and same-period charges are declined by the Soroban
  contract with precise reasons.
- **AI agents** receive delegated budgets with per-transaction limits, allowlists
  and owner-approval thresholds; over-budget or non-allowlisted purchases fail.
- **Settlement** aggregates confirmed merchant entitlements into a batch payout
  transaction or independent merchant claim.
- **Developers** integrate through a scoped Bearer-key REST API and HMAC-SHA256
  signed webhooks, persisted in Convex.

The app runs in live Stellar testnet mode: Next.js API routes build, simulate,
sign and submit Soroban transactions through Stellar RPC; the Soroban contract is
authoritative for balances, mandates, charges, agents and settlements; Convex
stores supplemental journal records (hashes, history, pending approvals, webhook
endpoints and delivery attempts). The browser never receives secret keys.

**How to run:**

Requires Node.js 22+ (built with Next.js 16.5.1); Stellar CLI 30.0.1 is needed
only to deploy a fresh testnet contract.

```bash
git clone https://github.com/greyw0rks/mandate.git
cd mandate
npm ci
npm run dev   # http://localhost:3000 — browser-fallback demo mode with no env
```

For live Stellar testnet mode, copy `.env.example` to `.env.local`, run
`node scripts/deploy-testnet.mjs --build`, then `npm run dev`. Never commit
`.env.local`. See the README sections "How to run", "Live testnet setup" and
"Verify it in two minutes" for the full steps and the hosted testnet deployment.

**Known product limits (required disclosure):**

- The live deployment is Stellar testnet only; no real funds move. Mainnet is
  blocked unless explicitly opted in (`STELLAR_NETWORK=public`,
  `MANDATE_ALLOW_MAINNET=true`) and has not been operated in production.
- Server-held actor keys let a judge run the full journey without a wallet;
  `MANDATE_SIGNER_URL` supports an external signer, but neither mode is
  production custody.
- Convex stores supplemental records in normalized tables (`kv`, `records`,
  `webhookDeliveries`, `apiKeys`, `automationRuns`) within one shared deployment,
  not a multi-tenant data model (the Soroban contract is authoritative for
  balances).
- Convex schedules settlement every 15 minutes through a secret-protected
  maintenance endpoint, with manual batch and merchant-claim controls still
  available. Runs are recorded and shown in the Settlement Explorer.
- Webhooks use a durable Convex retry queue: up to 6 attempts on
  5xx/408/429/timeout with exponential backoff and a manual retry endpoint.
  There is no dead-letter store, so delivery remains best-effort under prolonged
  receiver outages.
- API keys can be created and revoked from the operator developer console and
  are stored as SHA-256 hashes; environment keys in `MANDATE_API_KEYS` remain
  supported. There is no per-user self-service account or billing system.
- `@mandate/sdk`, `@mandate/checkout`, `@mandate/react`, `@mandate/agent` and
  `@mandate/mcp` are implemented in `packages/*` as npm workspaces, but are not
  published to the public npm registry.
- Shared mutable demo state: the testnet contract cannot be reset in place and
  may contain charges from earlier reviewers. `npm run demo:reset` clears
  off-chain journal state; a fresh contract requires `--redeploy`.

**Additional demo disclosures:**

- ReelRank, Quill and Stack are demonstration merchants.
- Browser-fallback mode uses a seeded `localStorage` ledger and is labelled in
  the UI. Live mode never silently falls back to it.
- The demo film uses accelerated billing periods and synthesized narration/score.
- No independent judge test has been run (`JUD-01`–`JUD-03` are UNTESTED).

**Team / payee:** Owner to fill (solo or team). Each winning project names one
payee; the owner must confirm eligibility under Rules §3.

**License:** MIT — the Official Rules let the repository stay under whatever
license the entrant chooses.

## Submission checklist (owner)

1. [ ] Register or log in to DoraHacks and open https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail
2. [ ] Create a BUIDL and paste the fields above.
3. [ ] Confirm the deadline countdown in your session (structured data: 2026-12-29 20:00 UTC).
4. [ ] Confirm the BUIDL form's required fields and any optional category/track; no track is required by the rules.
5. [ ] Confirm personal/team eligibility under Rules §3.
6. [ ] Open the repo, live demo, video, contract and transaction links in a private window (signed out).
7. [ ] Submit before the deadline and save the confirmation ID, receipt or screenshot and timestamp.
8. [ ] Reopen the submitted entry and check every saved answer and link (`SUB-02`).
9. [ ] Record the confirmation details in `docs/evidence.md` (`SUB-01`, `SUB-02`).

## Judging map

| Criterion | Points | Evidence to point judges to |
| --- | ---: | --- |
| Working product | 30 | README two-minute verification; live https://mandate-f5uq.onrender.com; 33/33 UI audit, 30/30 local integration, 20/20 fresh-testnet verification; contract |
| Innovation | 25 | Reusable payment code + customer-approved billing relationship + on-chain per-charge cap, billing period, expiry, agent budgets and consolidated settlement; 40.00 USDC and same-period charges are real contract rejections |
| Market fit | 25 | Consumers, merchants, AI agents and developers; checkout, merchant console, agent console and settlement explorer; REST + HMAC webhooks |
| Code quality | 20 | Contract tests 14/14, unit tests 32/32, typecheck/build clean, scoped API keys, ownership checks, normalized Convex journal, evidence register and MIT license |

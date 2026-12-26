# Historical Definition-of-Done evidence — MANDATE

> Archived results for the revisions below. They exclude later onboarding and checkout changes. See [current checks and open items](judging.md).

Use this register with the official event rules record in `docs/event.md` (SCP-02).
Statuses: **PASS**, **FAIL**, **BLOCKED**, **UNTESTED**, **N/A** (with reason). Evidence
files live in `docs/evidence/`.

| Field | Value |
| --- | --- |
| Project | MANDATE — programmable payment authorizations on Stellar |
| Event | Stellar Hacks: Full Orbit — The 2026 Year in Review Hackathon ([details](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail), [rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules)); captured in `docs/event.md` |
| Track | None required — open theme and technology; optional BUIDL category to be confirmed by the owner at submission (`docs/event.md`) |
| Scope version | v1.0.0 hackathon scope, 2026-12-26 |
| Release commit | `d552d44622f32d63049b20f19933bff231cd62ef` (previous product release; historical audit release `45b2e55fa7528032cb4522786e850b1625321db1`) |
| Deployment | Render `srv-dcmopst6e07s73dg9i00` — https://mandate-f5uq.onrender.com — runtime verified on clean redeploy `dep-dcnr39f40ujc7380bb70` (live 2026-12-26T12:24:17Z at `d552d44`); Convex production `merry-stoat-904`; later docs-only commits redeploy the identical runtime |
| Working tree | Clean at `d552d44` during production verification; sanitized smoke evidence is in `docs/evidence/prod-product-limits-smoke.log`. |
| Environment | Stellar testnet, testnet USDC SAC; no mainnet |
| Contract | `CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ` (wasm `4718b51f8af8e76dee21d6661a1db0a3083642f0c57381f5383b726bfa54fbc3`) |
| Date | 2026-12-26 (Africa/Lagos, UTC+1) |
| Reviewer | Builder self-audit — **not** independent (see §7) |

## How to reproduce

```bash
export PATH="/home/greyw0rks/.nvm/versions/node/v22.23.4/bin:$PATH"
export PATH="/home/greyw0rks/.cargo/bin:$PATH"

npm ci
npm run typecheck
npm test
STELLAR_CLI_VERSION=30.0.1 cargo test --manifest-path contracts/Cargo.toml
npm run build
```

With the app running (`npm run start`, live `.env.local`):

```bash
node scripts/verify-integration-api.mjs
# hosted (the two webhook callback checks need a public receiver — see REL-02):
MANDATE_BASE_URL=https://mandate-f5uq.onrender.com node scripts/verify-integration-api.mjs

# UI / accessibility / recovery audit (Playwright):
PLAYWRIGHT_PATH=/path/to/playwright/index.mjs BASE=https://mandate-f5uq.onrender.com \
  node docs/evidence/ui-audit.mjs

# Demo-mode audit against a demo-mode server on :3100:
PLAYWRIGHT_PATH=/path/to/playwright/index.mjs BASE=http://127.0.0.1:3100 \
  node docs/evidence/demo-mode-audit.mjs
```

## Summary

| Section | Applicable | PASS | FAIL | BLOCKED | UNTESTED |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1. Lock scope and eligibility | 4 | 4 | 0 | 0 | 0 |
| 2. Prove every user journey | 7 | 7 | 0 | 0 | 0 |
| 3. Prove the technology | 5 | 5 | 0 | 0 | 0 |
| 4. Test failure and recovery | 4 | 4 | 0 | 0 | 0 |
| 5. Validate the experience | 4 | 4 | 0 | 0 | 0 |
| 6. Verify a reproducible release | 5 | 5 | 0 | 0 | 0 |
| 7. Independent judge test | 3 | 0 | 0 | 0 | 3 |
| 8. Prepare the entry | 5 | 4 | 0 | 1 | 0 |
| 9. Confirm submission | 2 | 0 | 0 | 2 | 0 |
| **Total** | **39** | **33** | **0** | **3** | **3** |

Highest verified milestone: **ready for owner submission** (sections 1–6 pass on the
builder's evidence: official rules captured, demo video hosted and compliant, license
confirmed, submission pack prepared). It is not yet "fully built" under the Definition of
Done decision rule, and no submission has been made: section 7 is UNTESTED (no independent
tester), `ENT-05` is BLOCKED on the owner's DoraHacks entry, and section 9 awaits the
owner's submission receipt.

## 1. Lock scope and eligibility

| ID | Requirement | Preconditions and action | Expected result | Actual result | Evidence | Status | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SCP-01 | Record target user, workaround, problem evidence and one observable outcome | Read README, PRODUCT.md | Named users, workaround, problem and outcome | Consumers, merchants, AI agents and developers; workaround is card/billing-detail sharing or unbounded authorization; outcome is a contract-enforced 15.00 USDC authorization that rejects 40.00 USDC and same-period repeats with balances unchanged | `README.md`, `PRODUCT.md`, §2 journeys below | PASS | Builder |
| SCP-02 | Capture official rules: eligibility, build window, deadline/timezone, team/entry limits, prior work, required tech, network, repo visibility, licensing, disclosures, judging, video limits, submission fields | Locate rules sheet / portal | Rules recorded with links; unresolved questions listed | Captured 2026-12-26 in `docs/event.md` from the DoraHacks details and Official Rules pages (rules last updated 2026-12-09; direct fetch hit AWS WAF, text and HTML captured via read-only mirrors). Event: Stellar Hacks: Full Orbit — The 2026 Year in Review Hackathon; no required theme or tech; submissions 2026-12-14 → 2026-12-29 20:00 UTC (page JSON-LD; DoraHacks countdown is the official clock); solo or team; 18+ with sanctions/residency/conflict eligibility; original or licensed third-party work done in the window; public repo + README + Stellar testnet/mainnet contract IDs or tx hashes + run instructions/live link; demo video optional with no format/duration/AI-disclosure limits; any license; judging 30/25/25/20; $10,000 prize pool in XLM. **Unresolved:** exact logged-in BUIDL form fields/categories, owner personal eligibility confirmation, countdown display in the owner's session | `docs/event.md`; https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail; https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules | PASS | Builder |
| SCP-03 | Every mandatory rule and promised feature has an ID, owner, acceptance test and evidence location; claims in landing/README/video/form included | Map claims to checks | Register covers claims | This file covers landing, README and film claims (ReelRank 15.00, 40.00 rejection, agent budget, settlement, API keys, webhooks, testnet) and maps the event's submission requirements in `docs/event.md`; copy-ready submission fields are in `docs/submission.md`. Final portal fields are checked by the owner at submission | `docs/evidence.md`; `docs/event.md`; `docs/submission.md` | PASS | Builder |
| SCP-04 | Separate required work from stretch goals and exclusions; record scope changes and update public claims | Read decisions log | Explicit cuts and change log | Stack deviations (no Tailwind/Radix/Motion/Three.js/D3/Zustand/TanStack/Fastify/Postgres/Prisma) recorded. Current release adds operator-managed keys, normalized Convex tables, durable webhook retries, a 15-minute settlement cron and in-repo `@mandate/*` workspaces. Remaining exclusions: mainnet operation, production custody, per-user self-service accounts/billing, npm-published SDKs and a webhook dead-letter store | `docs/decisions.md`, `PRODUCT.md`, `docs/submission.md` | PASS | Builder |

## 2. Prove every user journey

| ID | Requirement | Preconditions and action | Expected result | Actual result | Evidence | Status | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- |
| JRN-01 | Consumer: create code → approve activation → 15.00 charge → 15.01/40.00 reject → duplicate/period reject → withdraw | Fresh testnet contract + live app | Confirmed charge, contract rejections, balances, withdrawal | 20/20 fresh testnet checks, including 15.00 confirmed, 15.01 rejected (#11), replay rejected (#16), same-period rejected (#18), 10.00 Quill charge, withdraw | `docs/evidence/verify-mandate-fresh-testnet.log` | PASS | Builder |
| JRN-02 | Merchant: checkout, charge, over-limit decline, batch settlement and independent claim | Live contract | Charge confirmed, over-limit declined, two-merchant batch payout, claim race blocked | 20/20 fresh testnet run: batch payout paid 15.00 + 10.00 in one tx; replay #28, nothing-due #30; claim/batch race and fee/invariant tests in contract suite | `docs/evidence/verify-mandate-fresh-testnet.log`; `docs/evidence/commands-2026-12-26.log` | PASS | Builder |
| JRN-03 | Agent: 30.00 budget, 5.00 purchase, per-tx/allowlist/budget declines, approval threshold, revoke | Live agents `agt_atlas_28a0`, `agt_nova_f9aa` | Confirmed 5.00 purchase; declines with unchanged balances; revocation enforced | Ledger shows both agents with `spent=5` and confirmed agent charge (in film); live declines returned `agent_limit` (20 > 10), `agent_allowlist` (reel), `agent_budget` (40 > 25), vault 80→80, confirmed 4→4, spent 5→5; contract tests cover agent limits, approval and revocation | `docs/evidence/agent-decline-local-final.log`; `docs/evidence/commands-2026-12-26.log` | PASS | Builder |
| JRN-04 | Developer: scoped key auth, 401/403, charge/idempotency/409, webhooks + HMAC | Local live server and hosted deployment | 30/30 local; hosted auth/charges/scopes pass; webhook delivers with valid HMAC | Local 30/30; hosted 28/30 (two checks need a localhost callback, see REL-02); public-receiver webhook delivered with `eventId`, `timestamp`, `hmacValid=true` | `docs/evidence/integration-api-local-final.log`; `docs/evidence/integration-api-prod-final.log`; `docs/evidence/prod-webhook-check-final.log` | PASS | Builder |
| JRN-05 | Change inputs and repeat; persistence after refresh/restart | Live and demo modes | Different inputs change outcomes; refresh keeps state | 15.00 succeeds, 15.01 and 40.00 decline, 10.00 succeeds; live refresh shows identical visible text; demo localStorage persisted (56→57 charges, 40.00 declined stored) | `docs/evidence/ui-audit-prod-final.json`; `docs/evidence/demo-mode-audit.log`; `docs/evidence/verify-mandate-fresh-testnet.log` | PASS | Builder |
| JRN-06 | Other side of each multi-user action in a separate account; unrelated users blocked | Merchant key `reel` vs other merchants / operator | 403/401, scoped lists | 5 mandates and 9 charges scoped to the key; foreign mandate/charge read, charge, vault, batch, pause, PATCH, agent purchase all rejected (`merchant_mismatch` / `operator_only` / `insufficient_scope`) | `docs/evidence/integration-api-local-final.log` | PASS | Builder |
| JRN-07 | Inventory routes, links, buttons, forms, filters, menus; every visible control works or explains disabled state | 11 routes × 3 viewports + 4 extra routes | No dead routes or unexplained placeholders | 33/33 viewport combos HTTP 200 (525 buttons, 501 links, 36 inputs counted); `/checkout/quill`, `/checkout/stack`, `/app?create=1`, `/settlement/stl_0001` also 200 at 1440/360; disabled states explained (`Continue` needs 16 digits; `Claim now` disabled when nothing due). Note: not every repeated nav link was individually clicked | `docs/evidence/ui-audit-prod-final.json`; `docs/evidence/ui-audit.mjs` | PASS | Builder |

## 3. Prove the technology

| ID | Requirement | Preconditions and action | Expected result | Actual result | Evidence | Status | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TEC-01 | Exact sponsor operation, implementation/config, real execution; repeat with dependency unavailable | Soroban charge via Stellar RPC; abort snapshot request | Real transaction hash; honest error when dependency is down | Contract tests 14/14; fresh testnet run 20/20 with tx hashes; aborting `/api/v1/chain/snapshot` shows “Stellar testnet unreachable” + **Retry live sync**, then recovers; demo mode is labelled and shown only when live mode is not configured | `docs/evidence/verify-mandate-fresh-testnet.log`; `docs/evidence/ui-audit-prod-final.json`; `lib/stellar/client.ts`, `contracts/src/lib.rs` | PASS | Builder |
| TEC-02 | Trace the central action through all layers; displayed result matches a receipt or independent read | Charge 15.00 → API → contract → snapshot read | Displayed result matches contract state | API returns charge id + tx hash; fresh testnet run re-reads vault and merchant balance after each step (vault 85.00, Reel 15.00; invariant holds); UI hydrates from the contract snapshot, not local history | `docs/evidence/verify-mandate-fresh-testnet.log`; `lib/stellar/service.ts` | PASS | Builder |
| TEC-03 | Label fixtures, simulated components, test networks, manual steps and privileged operators | Inspect UI, README, film notes | Labels present and truthful | Demo fallback labelled “Demo”; live checkout says “Testnet USDC only”; landing says “Stellar testnet / demonstration environment”; manual batch settlement disclosed; server-held keys disclosed as demo-only | `docs/evidence/ui-audit-prod-final.json`; `README.md`; `docs/demo.md` | PASS | Builder |
| TEC-04 | Web3: chain ID, addresses, source revision, tx links; signer, asset, units, recipient, event, final state; rejected signatures, wrong network, insufficient balance, pending/reverted | Inspect deployment and run boundary tests | Published identifiers and enforced checks | Network passphrase `Test SDF Network ; September 2015`; contract/token/actor addresses in `deployment.json`; tx hashes below; contract tests cover wrong owner, unauthorized merchant, real signature checks, insufficient funds; config fails closed on non-testnet; reverts #11/#16/#18/#28/#30 observed; ambiguous submits stay pending and are failed after 210 s | `deployment.json`; `README.md`; `docs/evidence/commands-2026-12-26.log`; `docs/evidence/verify-mandate-fresh-testnet.log` | PASS | Builder |
| TEC-05 | Privacy: document what is public/protected, who has access, metadata; test authorized vs unrelated account | Claims review + API boundary + client bundle scan | No unstated privacy claims; secrets server-side | No confidentiality claim is made (testnet ledger is public); API keys and signing keys live only in server env; scan of 65 client files found 0 key hits and 0 secret assignments; unauth 401, scoped 403 | `docs/evidence/secret-scan-final.log`; `docs/evidence/integration-api-local-final.log` | PASS | Builder |

## 4. Test failure and recovery

| ID | Requirement | Preconditions and action | Expected result | Actual result | Evidence | Status | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- |
| FAI-01 | Invalid, empty and boundary inputs just below/at/above limits; rejected requests leave state unchanged | Amounts, codes, JSON boundary tests | Rejected with no state change | 15.00 accepted; 15.01 and 40.00 declined; 0, negative, non-numeric and >7-decimal amounts rejected; short/invalid/unknown codes 400/404; malformed JSON 400; vault 80→80, confirmed 2→2 (local) / 4→4 (agent declines) | `tests/amounts.test.ts`; `docs/evidence/commands-2026-12-26.log`; `docs/evidence/integration-api-local-final.log` | PASS | Builder |
| FAI-02 | Duplicate clicks, retries, stale state, concurrent actions, interrupted connections: one action = one effect | Replay, conflict and race tests | Exactly one effect | Invoice replay returns the original charge; changed terms 409; contract replay #16; second period #18; replayed batch #28; nothing-due #30; claim/batch race test; activation rate limit 12/min (13th → 429); submit retries reuse the transaction hash | `docs/evidence/integration-api-local-final.log`; `docs/evidence/verify-mandate-fresh-testnet.log`; `tests/rate-limit.test.ts` | PASS | Builder |
| FAI-03 | Cancellation, dependency failure, timeout: unknown outcome shows pending and reconciles before retry; recovery without DB edits | Abort RPC; inspect retry/pending path | Honest pending/error state and recovery | Sync gate + Retry recovers; ambiguous submit classified `unknown`; pending operation marked failed after 210 s; RPC retry backoff 350/900/2000 ms | `docs/evidence/ui-audit-prod-final.json`; `lib/stellar/client.ts`; `lib/stellar/service.ts` | PASS | Builder |
| FAI-04 | Permissions at the enforcing service or contract for each role; check for exposed secrets | Cross-merchant/owner tests; bundle scan | 401/403/contract rejection; no secrets | 30/30 local integration; contract tests for wrong owner activation, unauthorized merchant and signature checks; `operator_only` for vault/batch/agent approvals; 65 client files scanned, 0 hits | `docs/evidence/integration-api-local-final.log`; `docs/evidence/secret-scan-final.log`; `docs/evidence/commands-2026-12-26.log` | PASS | Builder |

## 5. Validate the experience

| ID | Requirement | Preconditions and action | Expected result | Actual result | Evidence | Status | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- |
| UX-01 | Responsive at 360, 768 and 1440 CSS px; long addresses, large amounts, scrolling, dialogs, navigation | Playwright audit of 11 routes × 3 viewports + 4 extra routes | No horizontal overflow; usable | 33/33 HTTP 200, max overflow 0; extra 8 checks 200/overflow 0; shortened addresses, 40.00 amounts, mandate drawer and settlement detail render | `docs/evidence/ui-audit-prod-final.json`; `docs/evidence/ui-audit-local-utc.log` | PASS | Builder |
| UX-02 | Loading, empty, success, pending, error, permission-denied states with next action; units, fees, irreversible consequences before confirmation | Inspect live states | Clear states and disclosures | Sync gate + retry; pending activation; confirmed/declined cards with reasons; checkout shows cap, interval, expiry and “Testnet USDC only”; fee settings (0 bps) surfaced; activation requires explicit customer approval before any charge | `docs/evidence/ui-audit-prod-final.json`; `components/CheckoutClient.tsx` | PASS | Builder |
| UX-03 | Keyboard navigation, labels, focus, contrast, readable errors, reduced motion; animations do not block input | Tab through landing, reduced-motion context, unknown-code alert | Visible focus, labels, alerts, reduced motion | 12/12 tab stops visible with solid 2px outline; reduced-motion page renders with 0 errors; unknown code shows a `role="alert"` explanation; inputs are labelled. Contrast inspected visually in screenshots (no automated contrast audit) | `docs/evidence/ui-audit-prod-final.json` | PASS | Builder |
| UX-04 | Investigate console errors, failing network requests, broken assets | Prod audit | Zero errors | **Found:** React #418 hydration error on 6 routes (18 combos) on Render at `0453ac1` because timestamps used local time. **Fixed** in `d8be1af` (UTC formatting). Re-audit at `d8be1af`/`45b2e55`: 33/33, 0 console errors, 0 page errors, 0 failed requests, 0 HTTP errors | `docs/evidence/ui-audit-prod-final.log`; `docs/evidence/ui-audit-local-utc.log` | PASS | Builder |

## 6. Verify a reproducible release

| ID | Requirement | Preconditions and action | Expected result | Actual result | Evidence | Status | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- |
| REL-01 | From a clean checkout of the release commit, follow only the README; locked deps, env, data, run without undocumented files | `git clone` commit `45b2e55` into `/tmp/mandate-clean-45b2e55`; `npm ci`; typecheck; test; build; start (no env → demo) | Installs, tests, builds and runs | `npm ci` exit 0; typecheck exit 0; tests 24/24; build exit 0; server started with no `.env.local` → `/api/v1/chain/status` `mode: demo`; demo audit 7/7. Live mode needs the documented `.env.local` from `deploy-testnet.mjs` | `docs/evidence/clean-checkout-45b2e55.log` | PASS | Builder |
| REL-02 | Formatting, lint, type checks, unit/integration/e2e suites and build with commands, exit codes, counts and skips | Run all available checks | All applicable pass; no skips | Formatter/lint: **N/A** — none configured in `package.json` (written reason). `npm run typecheck` 0; `npm test` 24/24; `cargo test` 14/14; local integration 30/30; prod integration 28/30 (the 2 failing checks register a `127.0.0.1` callback unreachable from Render — prod webhook delivery separately verified 1/1 with valid HMAC); prod UI audit 33/33; local UTC UI audit 33/33; extra routes 8/8; demo audit 7/7; build exit 0. No skipped tests | `docs/evidence/commands-2026-12-26.log`; `build-2026-12-26.log`; `integration-api-local-final.log`; `integration-api-prod-final.log`; `prod-webhook-check-final.log`; `ui-audit-prod-final.log`; `ui-audit-local-utc.log`; `demo-mode-audit.log` | PASS | Builder |
| REL-03 | Regression tests for critical logic and fixed blockers; exercise success and rejection against real integrated components | Inspect `tests/` and live integration | Tests cover fixes and both paths | 24 unit tests: amounts (7-decimal rejection), API auth/scopes (fail-closed), rate limit, contract error mapping, UTC formatting across 5 timezones (hydration blocker); live integration covers confirmed charge and contract declines | `tests/*.test.ts`; `docs/evidence/commands-2026-12-26.log` | PASS | Builder |
| REL-04 | Deploy the tested revision; verify release identity, migrations, callbacks, config and background jobs | Render deploy + prod probes | Deployed commit matches; prod behaves like local | Render clean redeploy `dep-dcnr39f40ujc7380bb70` live 2026-12-26T12:24:17Z at `d552d44`; the initial `dep-dcnqtqi9lscs73c3odeg` promotion served a stale route manifest, and a no-cache redeploy fixed it. Convex production `merry-stoat-904` received the normalized schema and migrated 28 journal records, 18 transaction hashes and 6 webhook deliveries (secrets exposed: false). Matching `MANDATE_CONVEX_SECRET`, `MANDATE_MAINTENANCE_SECRET` and `MANDATE_APP_URL` are configured on Render and Convex by name. Prod smoke: chain `live`/`testnet` with balanced invariant; `/api/v1/keys` 200 (1 environment key); `/api/v1/settlements/automation` 200 (`enabled: true`, 15 minutes, `lastRun.status: idle`); `/api/v1/me` 200 for operator and existing Bearer key (`reel`, 8 scopes); `/api/v1/webhooks` 200 with 1 endpoint and no secret exposed; `/api/v1/webhooks/deliveries` 200 with 6 migrated deliveries; managed key create → Bearer authorize → revoke → 401; maintenance settlement `200 nothing_due`; Convex `settlement:runSettlement` recorded an `idle` run. | `docs/evidence/prod-product-limits-smoke.log`; `docs/evidence/render-deploy-final.log`; `docs/evidence/prod-smoke-45b2e55.log`; `docs/evidence/ui-audit-prod-final.log`; `docs/evidence/prod-webhook-check-final.log`; local `npm run typecheck`, `npm test`, `npm run build` | PASS | Builder |
| REL-05 | No known defect may block a promised outcome, corrupt state, expose protected data, bypass authorization, misrepresent success or break eligibility | Review defects and limitations | No open blocking defect | Blocking defects found during the audit were fixed (see “Defects found and fixed”). Remaining limitations are documented and do not misrepresent the product: testnet-only, server-held or remote signer keys, shared Convex deployment (not multi-tenant), durable best-effort webhooks without a dead-letter store, operator-managed keys without self-service accounts, in-repo-but-unpublished `@mandate/*` workspaces, and shared mutable contract state. | below; `docs/decisions.md`; `docs/submission.md` | PASS | Builder |

## 7. Run the independent judge test

| ID | Requirement | Preconditions and action | Expected result | Actual result | Evidence | Status | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- |
| JUD-01 | Give someone outside the build the same links and instructions judges will receive; fresh browser profile; no coaching or hidden setup | Independent tester + fresh profile | Tester completes the journey | No person outside the build has run the judge flow; only the builder's audits exist | — | UNTESTED | Owner |
| JUD-02 | Tester explains who the product helps, performs the core action with their own input, verifies the result, triggers a rejection; record friction and retest | Same | Recorded feedback and retest | Not run | — | UNTESTED | Owner |
| JUD-03 | Repeat the core flow with fresh state; verify demo funds, quotas, permissions, reset steps and evidence links stay usable through judging | Fresh contract / demo reset | Flow remains usable | Builder verified a fresh contract (`verify-mandate` 20/20) and demo reset, but no independent repeat | `docs/evidence/verify-mandate-fresh-testnet.log`; `docs/demo.md` | UNTESTED | Owner |

## 8. Prepare the entry

| ID | Requirement | Preconditions and action | Expected result | Actual result | Evidence | Status | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ENT-01 | README covers problem, quick verification steps, architecture, sponsor code links, setup, tests, deployments, trust assumptions, prior work, limitations, credits | Inspect README | All sections present | README has status, two-minute verification, problem, architecture map, Stellar/Soroban sponsor integration table, run locally, tests, deployments, trust/limitations, scope/provenance and credits; supporting detail in `docs/` | `README.md`; `docs/architecture.md`; `docs/decisions.md`; `docs/demo.md` | PASS | Builder |
| ENT-02 | Demo opens with a question, shows problem evidence, introduces product, runs the live experiment, shows failure, explains sponsor relevance, closes with result and limits | Review the 2:55 film + `docs/demo.md` | Structure matches the WHY-first outline | 9 scenes: opening 15 vs 40 question, agent problem, product intro, live code creation, ReelRank checkout, two real contract rejections (#11, #18), agent budget, settlement payout tx, closing callback and end card; disclosures included | `docs/demo.md`; `mandate-video/out/mandate-demo-1080p.mp4` (2:55, 1920×1080, 30 fps) | PASS | Builder |
| ENT-03 | Meet the event's demo format and duration rules | Compare film with official rules | Film compliant | The details page and Official Rules state only that "A demo video is optional" and set no duration, resolution, format, voice, editing or AI-disclosure limits. Delivered film: 2:55 / 1920×1080 / 30 fps, H.264 + AAC, hosted at https://youtu.be/j1jv9qqgAuA (oEmbed verified 2026-12-26, title "Mandate"); optional and compliant | `docs/event.md`; `docs/demo.md`; YouTube oEmbed | PASS | Builder |
| ENT-04 | Match all claims to the release; separate real usage, internal trials and synthetic data; verify app/video/repo from a signed-out session or required reviewer role | Compare README/landing/film to release; signed-out probes | Claims accurate; signed-out access works | README updated (REST API plus in-repo `@mandate/*` workspaces, normalized Convex journal, operator-managed hashed keys, durable webhook retry queue, scheduled settlement, server-held or remote signer keys, ReelRank 15.00); film and app agree on 15.00/40.00; demo data is labelled separately from live snapshot; app pages load signed-out; `/api/v1/*` returns 401 without a key; repo is public. Production now serves `d552d44` on clean redeploy `dep-dcnr39f40ujc7380bb70`; managed keys, durable webhook deliveries and settlement automation were verified against that deployment. | `README.md`; `PRODUCT.md`; `docs/submission.md`; `docs/evidence/prod-product-limits-smoke.log`; `docs/evidence/integration-api-prod-final.log`; `docs/evidence/ui-audit-prod-final.json` | PASS | Builder |
| ENT-05 | Complete every required field, track, disclosure, team details, final revision, deadline; confirm authorization before submitting | Submission portal | Entry complete | Official required fields, deadline, eligibility, judging, video-optional and licensing rules are captured in `docs/event.md`; copy-ready BUIDL fields, disclosures, checklist and judging map are in `docs/submission.md`. **Remaining:** the owner is submitting directly through their DoraHacks account, so the portal form itself (exact BUIDL fields/categories, team/payee details and final revision) is not completed by the build agent | `docs/event.md`; `docs/submission.md` | BLOCKED | Owner |

## 9. Confirm submission

| ID | Requirement | Preconditions and action | Expected result | Actual result | Evidence | Status | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SUB-01 | Submit before the official cutoff; save confirmation ID, receipt or screenshot and timestamp | Submission portal | Confirmation saved | Not submitted — the owner is submitting directly through DoraHacks. Deadline: 2026-12-29 20:00 UTC per page structured data; the DoraHacks countdown is the official clock (`docs/event.md`). Checklist in `docs/submission.md` | — | BLOCKED | Owner |
| SUB-02 | Reopen the submitted entry; check saved answers, track, team and links; preserve the submitted revision | Submission portal | Submission verified | Not submitted yet; the reopen/verification step is in the `docs/submission.md` checklist and awaits the owner's submission receipt | — | BLOCKED | Owner |

## Commands and exit codes (2026-12-26)

| Command | Exit | Result | Log |
| --- | ---: | --- | --- |
| `npm run typecheck` | 0 | No errors | `docs/evidence/commands-2026-12-26.log` |
| `npm test` | 0 | 24 tests, 24 pass, 0 fail, 0 skipped | `docs/evidence/commands-2026-12-26.log` |
| `STELLAR_CLI_VERSION=30.0.1 cargo test --manifest-path contracts/Cargo.toml` | 0 | 14 tests, 14 pass, 0 failed | `docs/evidence/commands-2026-12-26.log` |
| `npm run build` | 0 | Next.js 16.5.1 production build | `docs/evidence/build-2026-12-26.log` |
| `node scripts/verify-integration-api.mjs` (local live) | 0 | 30/30 checks | `docs/evidence/integration-api-local-final.log` |
| `MANDATE_BASE_URL=https://mandate-f5uq.onrender.com node scripts/verify-integration-api.mjs` | 1 | 28/30 — the two failing checks require a callback on `127.0.0.1`, unreachable from Render; hosted webhook separately verified | `docs/evidence/integration-api-prod-final.log` |
| Hosted webhook check with public receiver (`webhook.site`) | 0 | Delivered; `X-Mandate-Event-Id`, timestamp, `hmacValid=true` | `docs/evidence/prod-webhook-check-final.log` |
| `node docs/evidence/ui-audit.mjs` (`BASE=https://mandate-f5uq.onrender.com`) | 0 | 33/33 pages; 0 overflow, 0 console/page/request/HTTP errors | `docs/evidence/ui-audit-prod-final.log` |
| `node docs/evidence/ui-audit.mjs` (local `next start`, server `TZ=UTC`, browser Africa/Lagos) | 0 | 33/33 pages; 0 errors | `docs/evidence/ui-audit-local-utc.log` |
| `node docs/evidence/demo-mode-audit.mjs` | 0 | 7/7 demo-mode checks | `docs/evidence/demo-mode-audit.log` |
| Clean checkout: `npm ci`, typecheck, test, build, demo audit | 0 | 24/24, 7/7 demo audit | `docs/evidence/clean-checkout-45b2e55.log` |
| `node scripts/verify-mandate.mjs` (fresh testnet contract) | 0 | 20/20 checks | `docs/evidence/verify-mandate-fresh-testnet.log` |

## Chain evidence

### Shared deployment contract (used by the app and the film)

- Contract: `CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ`
- Explorer: `https://lab.stellar.org/r/testnet/contract/CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ`
- ReelRank charge (film, mandate `mdt_my25g31g_b308a3`): `646ea47f5a691d4c7067db71f6bfc9a13e7d4213181be97867577ed7a0eb00af`
  — `https://stellar.expert/explorer/testnet/tx/646ea47f5a691d4c7067db71f6bfc9a13e7d4213181be97867577ed7a0eb00af`
- Agent charge (film, Nova → Stack): `1d380d41e8b70d6c115cf370b5edb7a3935ed0f87a806b488a0b1426c1b82199`
- Settlement batch #0002 payout (film): `2557878504cc3e81673f2cbc9178b0a888665e50c663e0ba3021691a36f30c1c`

### Fresh isolated testnet verification (`verify-mandate.mjs`)

- Contract: `CA5EMDGEKN52I2M6SLJTJNECEDEEDFLUDHYCC7K2YU5YPJGQJJ6CWKMK` (deploy tx `5611f57c182ebb265312a3f670f31a59d4d43fc5e1e11ccca7ded189f7e3064b`)
- Deposit 100.00 USDC: `522e4863bc726269090ef6329c9a5093631a86b47a2b16accf8856f26d76fc6a`
- Create ReelRank mandate (15.00 cap): `0f126452c801b11759654eb26ee8931974bfa6394282c6b1b4dc8dbff16daebe`
- Activate ReelRank mandate: `2db80857a86cd1f75813a761f16c14f94106808a6bf62254ca2cfccfb998b65e`
- 15.00 charge: `b3b11877a18bb23691d9263c7a93fe7722503891c3ec3083d7abb6dbe261f4c9`
- Quill 10.00 charge: `7880aa32fdd74761252a9d51bbb2acff16cd03b428262e73fc8b91655440dbc5`
- Batch payout (ReelRank + Quill): `911e57a47e70219a16c4abf1362eda7dd9ac9e0302196225deb6f91cb89a2dd2`
- Withdraw 10.00 directly from contract: `c44905a0920a5ff5a099c01cd1ed53ca3f1c976f088d2572017a861a9a40471b`
- Contract rejections observed: #11 (15.01 > 15.00), #16 (invoice replay), #18 (same period), #28 (batch replay), #30 (nothing due)

## Defects found and fixed during this release

| Defect | Impact | Fix | Verification |
| --- | --- | --- | --- |
| React #418 hydration mismatch on 6 routes on Render (18/33 combos) | Console/page errors; SSR text disagreed with browser | UTC formatting for all dates/times (`lib/format.ts`, `MerchantClient`, `MandateInspector`, `PaymentCredential`) — commit `d8be1af` | Prod re-audit 33/33 with 0 errors; cross-TZ regression test (`tests/format.test.ts`) |
| Explicit empty/unknown API scopes fell back to merchant defaults | Over-privileged keys (fail-open) | `uniqueScopes` fails closed — commit `0453ac1` | `tests/api-auth.test.ts`; scope probe |
| Amounts with >7 decimals silently rounded | Wrong charge amount possible | `toAtomic` rejects >7 decimals — commit `0453ac1` | `tests/amounts.test.ts` |
| Missing merchant ownership checks and unscoped `GET` lists | Cross-merchant reads/mutations possible | `getMandateById` + `assertMerchantAccess` on mandate/charge/activation/agent routes; scoped `GET /mandates` and `/charges` — commit `0453ac1` | Integration 30/30; scope probe |
| Transaction submit retry could resend a charge; no pending expiry | Duplicate/unknown charge risk | Hash-based resubmit, `unknown` phase, 210 s pending expiry — commit `0453ac1` | Code review + integration retry checks |
| Dashboard utilisation ring hardcoded `/2500` | Misleading percentage | Derived from vault + monthly commitments — commit `0453ac1` | Visual audit |
| README said ReelRank demo code was 20.00 USDC; docs listed an "Agent SDK" and a duplicate POST /mandates | Public claims disagreed with the app | README/demo data corrected to 15.00; DocsPage API table and label corrected — commits `86bfacf`, `0453ac1` | README vs `lib/data.ts` |

## Known limitations and open items

- **Current production verification (2026-12-26):** `npm run typecheck` exit 0;
  `npm test` 32/32 pass with 0 skipped; `npm run build` exit 0; `npx convex dev --once`
  succeeded; Convex production `merry-stoat-904` deployed; Render clean redeploy
  `dep-dcnr39f40ujc7380bb70` live at `d552d44`; production smoke and settlement
  automation checks passed in `docs/evidence/prod-product-limits-smoke.log`.
- **Owner submission pending (ENT-05, SUB-01, SUB-02)** — official rules, deadline,
  eligibility, required fields, video-optional and licensing rules are captured in
  `docs/event.md`; copy-ready BUIDL fields and the submission checklist are in
  `docs/submission.md`. The owner is submitting directly through DoraHacks; portal-only form
  fields (optional category, team/payee details) and the confirmation receipt remain
  unverified until then.
- **Independent judge test not run (JUD-01–03)** — needs a person outside the build.
- **License:** MIT `LICENSE` is committed and compliant — Official Rules §9 let the project
  stay under whatever license the entrant chooses.
- **Server-held testnet signing keys** — demo convenience, not production custody;
  `MANDATE_SIGNER_URL` delegates signing to an external signer, but neither mode is a
  production key-management design.
- **Operator-managed API keys** — hashed keys with per-merchant binding and scopes can be
  created and revoked in the Developer console and are stored in Convex; environment keys in
  `MANDATE_API_KEYS` remain supported. There is no per-user self-service account or billing
  system.
- **In-repo SDK workspaces, not npm-published** — `@mandate/sdk`, `@mandate/checkout`,
  `@mandate/react`, `@mandate/agent` and `@mandate/mcp` exist under `packages/*` and are
  wired as npm workspaces, but are not published to the public npm registry.
- **Durable best-effort webhooks, no dead-letter store** — Convex queues deliveries and
  retries 5xx/408/429/timeout up to 6 attempts with exponential backoff and a manual retry
  endpoint; prolonged receiver outages still end in failure with no dead-letter replay.
  `webhook.test` is delivered only by the test endpoint.
- **Hosted integration script** cannot validate webhook delivery against `127.0.0.1`; use a
  public receiver (as done in `prod-webhook-check-final.log`) or run the script locally.
- **Scheduled settlement requires configuration** — Convex triggers a secret-protected
  settlement batch every 15 minutes when `MANDATE_APP_URL` and `MANDATE_MAINTENANCE_SECRET`
  are set on the Convex deployment; manual batch settlement and independent merchant claims
  remain available. Automation can be disabled with `MANDATE_AUTO_SETTLE_ENABLED=false`.
- **No automated colour-contrast audit**; keyboard focus, reduced motion and responsive
  overflow are covered by the UI audit.

## Required final report

- **Highest verified milestone:** ready for owner submission — sections 1–6 pass on builder
  evidence (official rules captured, video hosted and compliant, license confirmed,
  submission pack prepared); 33/39 checks PASS, 0 FAIL, 3 BLOCKED, 3 UNTESTED.
- **Release identity:** code commit `d552d44622f32d63049b20f19933bff231cd62ef`; Render service
  `srv-dcmopst6e07s73dg9i00`, verified clean deploy `dep-dcnr39f40ujc7380bb70` live
  2026-12-26T12:24:17Z at `d552d44`; Convex production `merry-stoat-904`; contract
  `CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ`; demo video
  https://youtu.be/j1jv9qqgAuA; event
  https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail.
- **Failed / untested IDs:** ENT-05, SUB-01, SUB-02 (BLOCKED — owner submitting directly via
  DoraHacks); JUD-01, JUD-02, JUD-03 (UNTESTED — no independent tester).
- **Evidence:** this file, `docs/event.md`, `docs/submission.md`, and `docs/evidence/*`.
- **Remaining blockers:** owner DoraHacks submission and receipt capture (`ENT-05`,
  `SUB-01`, `SUB-02`); independent judge test (`JUD-01`–`JUD-03`).
- **Submission receipt:** none — not submitted; the owner is submitting directly.

# Demo: film, starting state, accounts and reset

## Demo film

| Field | Value |
| --- | --- |
| Title | *What if you could program who gets to take your money?* |
| Length | 2:55 (175 s), 1920×1080, 30 fps, H.264 + AAC |
| Files | `/home/greyw0rks/mandate-video/out/mandate-demo-1080p.mp4`; copy in Downloads (`MANDATE-demo-1080p.mp4`) |
| Film project | `mandate-video` (separate project; HTML/CSS/Three.js composition + live app captures) |
| Hosted URL | https://youtu.be/j1jv9qqgAuA (YouTube; title "Mandate"; verified via oEmbed 2026-12-26) |
| Event rule | Optional — the official Full Orbit rules set no duration, format or AI-disclosure limits ([docs/event.md](event.md)) |

The film is a WHY-first interactive mini-documentary. Scene 6 (the $40 over-limit rejection)
is the proof scene. It is 2:55, 1920×1080, 30 fps (H.264 + AAC) and is hosted on YouTube at
https://youtu.be/j1jv9qqgAuA.

### Scene map

| Time | Scene | Real evidence shown |
| --- | --- | --- |
| 0:00–0:21 | Scene 1 — The experiment: 15 USDC ReelRank authorization vs. a 40 USDC charge | ReelRank demonstration merchant |
| 0:21–0:41 | Scene 2 — The bigger problem: AI agents with USDC need bounded permissions | — |
| 0:41–0:54 | Scene 3 — Introducing MANDATE and the payment credential | — |
| 0:54–1:19 | Scene 4 — Creating a payment code on the live dashboard | Payment code `3089 3780 9391 9561`, mandate `mdt_my25g31g_b308a3` |
| 1:19–1:39 | Scene 5 — Paying ReelRank at checkout | ReelRank charge tx `646ea47f5a691d4c7067db71f6bfc9a13e7d4213181be97867577ed7a0eb00af`, invoice `rr_ee16e805670f91d47e0414a2` |
| 1:39–2:06 | Scene 6 — Let's try to break it | Contract rejection #11 `OverPerChargeLimit` for 40.00 USDC; rejection #18 `BillingPeriodAlreadyPaid` for a second 15.00 USDC charge in the same period |
| 2:06–2:24 | Scene 7 — Agent budget and delegated purchase | Agent charge (Nova → Stack) `1d380d41e8b70d6c115cf370b5edb7a3935ed0f87a806b488a0b1426c1b82199` |
| 2:24–2:43 | Scene 8 — Settlement Explorer and batch payout | Batch #0002 payout tx `2557878504cc3e81673f2cbc9178b0a888665e50c663e0ba3021691a36f30c1c` (manual batch, disclosed) |
| 2:43–2:55 | Scene 9 — Closing callback | — |

### Disclosures in the film

- **ReelRank is a demonstration merchant**; Stack and Quill are also demonstration merchants.
- **Stellar testnet USDC only**; no real funds move.
- **Accelerated billing periods** are used so rejections can be shown in one take.
- **Contract rejections are real** (#11 and #18), not frontend-only errors. An identical
  invoice replay is handled idempotently by the API before it reaches the contract, so the
  film shows two actual contract rejections rather than a duplicate-invoice revert.
- **Agent scene is functional** (delegated authorization and budgets are implemented in the
  contract and API).
- **The film shows a manual batch settlement** (operator-triggered). The application also
  schedules a settlement run every 15 minutes through Convex and records each run.

## Accounts and roles (testnet, `deployment.json`)

Signing keys are held by the server (testnet only) and never sent to the browser. Addresses
are public.

| Role | Address | Notes |
| --- | --- | --- |
| Admin / operator | `GBSATHM2NNI3QRTHQARU6UKNDSMB27XXVIGDV22EUKQJWZYU55KU6DD6` | Registers merchants, settles batches, withdraws fees. |
| Customer | `GC4LPMFY37CLZNCZUMWJNAFLUWNAC4LVMH62ZXNEJ2LFMOTIPTIZRAHZ` | Owns the vault, creates and activates mandates. |
| ReelRank caller | `GCNRESNRYQAWDVYVD4KAITNLIJ4RZBWOJDBV7AWIAQTFQEJPBSSCUC2S` | Presents codes and charges. |
| ReelRank payout | `GBQL7OG2732PJ56AYA66PZ43UY6IVUAO6OSEMOMQXU6P7QJ2ZJUIGVQF` | Receives settlement payouts. |
| Quill caller | `GBEOBABER5LUOV56OY7ZO7DN4ANHESR3STMTQPYNPTBO3QASW3GQ6J3T` | 10.00 USDC monthly plan. |
| Quill payout | `GCNJNFP7P6EONRAAHWL2TR32K7BFOZWORLRN5FGV5SWHQYRDOQM7P7UI` | Receives settlement payouts. |
| Stack caller | `GD5C2LU5WVF7EDIUORG5T5WGH4KFDNIHPLXQ5F265U7Z5NEEXUWIRNJO` | 5.00 USDC monthly plan. |
| Stack payout | `GDS63IG6WFVMU2WSYBXWY57M7NPHZE2WH3PZNNG42U63P66UHHQAFGHZ` | Receives settlement payouts. |

Contract: `CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ`
(`https://lab.stellar.org/r/testnet/contract/CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ`).
USDC SAC: `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`.

Developer integration key (server-side, never committed): one merchant key bound to `reel`
with the default merchant scopes — obtained by the operator from `MANDATE_API_KEYS`. See
`GET /api/v1/me` after configuring it.

## Starting state (as of 2026-12-26)

Shared Stellar testnet contract (state can change as judges use it):

- Vault available: **80.00 USDC** (customer deposited 100; 15 ReelRank + 5 Stack agent spent).
- Active merchant mandates: ReelRank (`mdt_my03rrhi_aba900`, `mdt_my25g31g_b308a3`, 15.00 cap),
  plus three pending-activation ReelRank codes created during testing.
- Agents: `agt_atlas_28a0`, `agt_nova_f9aa` — 30.00 monthly budget, 10.00 per transaction,
  10.00 approval threshold, allowlist `stack`, 5.00 spent.
- Settlement batches: `stl_0001`, `stl_0002` (settled).
- Merchant prices: ReelRank 15.00, Quill 10.00, Stack 5.00 USDC.

### Browser fallback demo codes (`MANDATE_CHAIN_MODE` not `live`)

Listed on each merchant checkout page:

| Merchant | Authorization | Status | Code |
| --- | --- | --- | --- |
| ReelRank | Fixed, 15 USDC monthly | Active | `8392 7192 4821 9302` |
| Quill | Fixed, 10 USDC monthly | Active | `4451 8930 2274 1098` |
| Stack | Fixed, 5 USDC monthly | Active | `7024 1193 6650 3381` |
| Quill | Annual, 120 USDC yearly | Paused | `9130 5548 2071 6630` |
| Stack | Kite agent child mandate, 5 USDC | Active | `1190 4472 8831 7201` |
| Quill | Kite agent child mandate, 10 USDC | Active | `6628 3051 9440 2197` |

In live mode the checkout lists codes from the contract snapshot instead
(e.g. "Active ReelRank code", "Paused ReelRank code", and **Generate a pending code**).

## Two-minute verification (live deployment)

1. Open `https://mandate-f5uq.onrender.com/checkout/reel` (first load may take a few seconds
   while the free instance, Stellar RPC and Convex wake up).
2. Click **Generate a pending code** (or create one at `/app` → **Create a payment code**).
   The server submits a real `create_mandate` transaction and shows the 16-digit code.
3. Press **Continue**, then approve the activation request. You are now on the customer-approved
   billing relationship screen for 15.00 USDC.
4. Submit the 15.00 USDC charge. Expect **Confirmed** with a real testnet transaction hash;
   the vault drops by 15.00 and ReelRank's merchant balance rises by 15.00
   (`/app/vault`, `/app/activity`, `/merchant`).
5. Open `/merchant` → ReelRank, enter the same code, and submit 40.00 USDC (or click
   **Attempt 40.00 USDC**). Expect `DECLINED — over_limit`; vault and merchant balances stay
   unchanged.
6. Submit a second 15.00 USDC charge for the same billing period. Expect
   `declined · billing_period_already_paid` (#18).
7. Optional: `/settlement` shows the outstanding entitlement and lets the operator batch
   settle it into one payout transaction; `/agents` shows the delegated-budget console.
8. Recovery: if RPC is slow ("preflight queue full"), retry; the UI shows a sync gate with
   **Retry live sync** instead of seed data.

## Reset and fallback

- **Live contract state cannot be reset from the UI.**
- To start from a clean live ledger:
  1. `node scripts/deploy-testnet.mjs --redeploy` (builds/deploys a fresh contract and rewrites
     `.env.local` and `deployment.json`; needs Stellar CLI + testnet funds).
  2. Run `MANDATE_APP_URL=<app-url> npm run demo:reset` to clear normalized Convex tables
     (or `npm run demo:reset -- --local` for the file fallback) so supplemental records start
     empty. Managed API keys are preserved unless `--include-keys` is passed.
  3. Restart the server. The hosted Render service must be redeployed with the new env vars.
- **Browser fallback mode:** account menu → **Reset demo ledger** clears `localStorage`
  (`mandate-ledger-v1`) and reseeds the demo data.
- **Live mode refresh:** account menu → **Refresh live ledger** re-reads the contract
  snapshot (no reset).
- If a redeploy leaves old Convex journal entries, the contract still enforces balances and
  mandates; only history/journal metadata may look stale until cleared.

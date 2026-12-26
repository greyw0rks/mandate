# Verify Mandate on Stellar

Can a merchant collect a permitted 15 USDC while the payer keeps control over the next charge? Start with [ReelRank](https://mandate-f5uq.onrender.com/checkout/reel) and the [short experiment](../README.md#verify-it-in-two-minutes). No private credentials required. Look for the **Live** badge before relying on a transaction. The deployment signs for the test actors. Freighter links identity only. Demo mode is an independent browser simulation.

## Read-only proof

The shared [testnet contract](https://lab.stellar.org/r/testnet/contract/CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ) recorded these operations in the earlier film. The links open Horizon records. Check the transaction success field and the two transfer amounts in the settlement operation.

| Action | Historical evidence |
|---|---|
| ReelRank charge, 15 USDC | [Ledger 6425837](https://horizon-testnet.stellar.org/transactions/646ea47f5a691d4c7067db71f6bfc9a13e7d4213181be97867577ed7a0eb00af/operations) |
| Delegated Stack charge, 5 USDC | [Ledger 6426023](https://horizon-testnet.stellar.org/transactions/1d380d41e8b70d6c115cf370b5edb7a3935ed0f87a806b488a0b1426c1b82199/operations) |
| Batch 0002, 15 and 5 USDC transfers | [Ledger 6426061](https://horizon-testnet.stellar.org/transactions/2557878504cc3e81673f2cbc9178b0a888665e50c663e0ba3021691a36f30c1c/operations) |

The [separate isolated run](evidence/verify-mandate-fresh-testnet.log) uses another contract and a 15 + 10 batch. It shows the 15.01 limit rejection, accepted 15, replay rejection and second-in-period rejection with balance checks. Rejected simulations do not produce committed transactions. Testnet history can expire.

## Operator preflight

Run `MANDATE_JUDGE_SESSIONS=5 node scripts/check-judging.mjs` before each judging window. It checks the expected testnet contract, balance invariant, capacity and page availability without changing state. Set the count to the number of 15 USDC purchases planned plus a reserve. Capacity is shared and can change immediately.

If low, pause guided live trials. Refer reviewers to the receipts or browser simulation. An authorized operator can check the configured test account's testnet USDC, use the Vault deposit control with the approved test amount, verify the receipt and rerun preflight. Never use mainnet assets. Merchant settlement and journal resets do not refill the customer vault.

## Release checks · 26 December 2026

- Node 22.23.4. Typecheck and production build passed. 37 application tests and 14 Rust tests passed. Rust formatting checked. Contract source changes are formatting only. No new contract deployment is needed.
- Local browser simulation with a fresh code, 15 accepted, 40 refused, second 15 refused and replay refused. The vault moved from 1,250 to 1,235 only once. After reload another new code used a different invoice and moved the balance to 1,220. Both settlement screens reported manual demo payouts. No page-level horizontal overflow on checkout and the opening tour at 360, 390, 430, 768, 1024, 1366, 1440 and 1920 CSS pixels. Browser emulation only.
- Pending invoices are scoped to the current tab, network mode, contract, merchant and checkout surface. After a lost response return to that surface in the same tab, check status and retry the original invoice only if needed. Closing the tab or blocking session storage can lose recovery context. Check Activity before opening a new purchase.
- Still to establish independently: final testnet payment under interruption, wallet rejection and account/network changes with the extension, external SDK adoption, a nonempty scheduled run, hosted callbacks and two uncoached trials. The [old register](evidence.md) describes prior releases. No production custody, market validation or submission claim.

## Integration callback

The local integration suite starts an HTTP listener. For a hosted test, forward a dedicated, operator-controlled HTTPS path to the listener at 127.0.0.1 on a chosen port. Set MANDATE_TEST_HOOK_URL to that external HTTPS URL, MANDATE_TEST_HOOK_PORT to the local port, MANDATE_BASE_URL to the authorized test deployment and supply a scoped test credential outside source control. Run `node scripts/verify-integration-api.mjs` on the listener machine. This suite changes test data. Use an isolated deployment and a dedicated receiver. Check HMAC validation and cleanup before removing the forwarder. The historical 28/30 run cannot establish hosted success for this revision.

## Independent trial record

Give a subscription merchant and a payer only the public links. Ask them to explain the task, attempt their own payment, try an overcharge and find proof. Repeat with a new code. Record role, current workaround, elapsed time, errors, evidence found and willingness to try again. Obtain consent before quoting feedback. Keep identities and billing details out of the public report. Distinguish simulation, builder testing and independent users.

## Submission handoff

Use the [submission pack](submission.md) with the current repo, [hosted app](https://mandate-f5uq.onrender.com) and [film](https://youtu.be/j1jv9qqgAuA). Verify the saved website and description, eligibility, team details, rights, contact and final links. Save the portal receipt, UTC timestamp and exact commit privately. Do not count a draft as a submission.

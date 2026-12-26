// Public read-only preflight. No credentials or ledger writes.
const base = process.env.MANDATE_BASE_URL || "https://mandate-f5uq.onrender.com";
const expected = "CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ";
const sessions = Number(process.env.MANDATE_JUDGE_SESSIONS ?? 2);
if (!Number.isSafeInteger(sessions) || sessions < 1) throw new Error("Choose a positive number of sessions.");
const get = async path => {
  const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw new Error(path + " returned " + response.status);
  return response;
};
const status = await (await get("/api/v1/chain/status")).json();
if (status.mode !== "live" || status.network !== "testnet" || status.contractId !== expected ||
    status.invariant?.balanced !== true) throw new Error("Unexpected contract, network or ledger imbalance.");
const available = status.invariant.customerAvailable;
if (!Number.isFinite(available)) throw new Error("Missing available balance.");
console.log("Balanced testnet ledger.", available, "USDC available.", Math.floor(available / 15), "full ReelRank charges remaining at this snapshot.");
for (const path of ["/checkout/reel", "/app", "/merchant", "/settlement"]) {
  const response = await get(path);
  if (!(await response.text()).includes("MANDATE")) throw new Error("Unexpected page at " + path);
  console.log(response.status, path);
}
if (available < 15 * sessions) throw new Error("Low shared capacity. Use the read-only proof until replenished.");

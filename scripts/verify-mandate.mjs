#!/usr/bin/env node

/**
 * Fresh isolated testnet verification of the MANDATE release test.
 *
 * This script creates new synthetic actors, deploys a fresh contract from the
 * compiled WASM, and exercises the contract directly over Stellar RPC. It does
 * not read or write .env.local, deployment.json or the demo journal, and it
 * does not touch the live demo contract.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  Address,
  Asset,
  Contract,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WASM = path.join(
  ROOT,
  "contracts/target/wasm32v1-none/release/mandate_contract.wasm",
);
const RPC_URL = "https://soroban-testnet.stellar.org";
const HORIZON_URL = "https://horizon-testnet.stellar.org";
const NETWORK_PASSPHRASE = Networks.TESTNET;
const ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const USDC = new Asset("USDC", ISSUER);
const TOKEN_ID = USDC.contractId(Networks.TESTNET);
const STELLAR_BIN =
  process.env.STELLAR_BIN ||
  (fs.existsSync("/home/greyw0rks/.local/bin/stellar")
    ? "/home/greyw0rks/.local/bin/stellar"
    : "stellar");
const USDC_UNIT = 10_000_000n;
const DAY = 86_400n;

const server = new rpc.Server(RPC_URL);
const failures = [];
const checks = [];

function check(label, ok, detail = "") {
  checks.push({ label, ok, detail });
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures.push(label);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const RPC_RETRY_DELAYS_MS = [500, 1200, 2500];

async function withRpcRetry(operation, label = "Stellar RPC") {
  let lastError;
  for (let attempt = 0; attempt <= RPC_RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const delay = RPC_RETRY_DELAYS_MS[attempt];
      if (delay === undefined) break;
      console.warn(`  retrying ${label} after transient error: ${error?.message ?? error}`);
      await sleep(delay);
    }
  }
  throw lastError;
}

function contractErrorCode(message) {
  const raw = String(message ?? "");
  const match = raw.match(/Error\(Contract,\s*#(\d+)\)/i) || raw.match(/Contract,\s*#(\d+)/i);
  return match ? Number(match[1]) : undefined;
}

function toNumber(value) {
  return typeof value === "bigint" ? Number(value) : Number(value ?? 0);
}

async function fundAccount(keypair) {
  try {
    await server.getAccount(keypair.publicKey());
  } catch {
    await withRpcRetry(() => server.requestAirdrop(keypair.publicKey()), "Friendbot");
  }
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      await server.getAccount(keypair.publicKey());
      return;
    } catch {
      await sleep(750);
    }
  }
  throw new Error(`Account ${keypair.publicKey()} was not funded by Friendbot.`);
}

async function horizonAccount(address) {
  const response = await fetch(`${HORIZON_URL}/accounts/${address}`);
  if (!response.ok) return null;
  return response.json();
}

async function submitClassic(keypair, operations) {
  const account = await withRpcRetry(() => server.getAccount(keypair.publicKey()), "getAccount");
  const tx = new TransactionBuilder(account, {
    fee: "10000",
    networkPassphrase: NETWORK_PASSPHRASE,
  });
  for (const operation of operations) tx.addOperation(operation);
  const built = tx.setTimeout(180).build();
  built.sign(keypair);
  const sent = await withRpcRetry(() => server.sendTransaction(built), "sendTransaction");
  if (sent.status === "ERROR") throw new Error("Funding transaction rejected.");
  for (let attempt = 0; attempt < 45; attempt += 1) {
    await sleep(1000);
    let confirmed;
    try {
      confirmed = await withRpcRetry(() => server.getTransaction(sent.hash), "getTransaction");
    } catch {
      continue;
    }
    if (confirmed.status === "SUCCESS") return sent.hash;
    if (confirmed.status === "FAILED") throw new Error(`Transaction failed: ${sent.hash}`);
  }
  throw new Error(`Transaction still pending: ${sent.hash}`);
}

async function ensureUsdcTrustline(keypair) {
  const account = await horizonAccount(keypair.publicKey());
  const hasTrustline = Boolean(
    account?.balances?.some(
      (balance) =>
        balance.asset_type !== "native" &&
        balance.asset_code === "USDC" &&
        balance.asset_issuer === ISSUER,
    ),
  );
  if (!hasTrustline) {
    await submitClassic(keypair, [
      Operation.changeTrust({ asset: USDC, limit: "1000000000" }),
    ]);
  }
}

async function ensureUsdcBalance(keypair, minimum) {
  const account = await horizonAccount(keypair.publicKey());
  const current = Number(
    account?.balances?.find(
      (item) =>
        item.asset_type !== "native" &&
        item.asset_code === "USDC" &&
        item.asset_issuer === ISSUER,
    )?.balance ?? 0,
  );
  if (current >= minimum) return;
  const operations = [];
  if (!account?.balances?.some((item) => item.asset_code === "USDC")) {
    operations.push(Operation.changeTrust({ asset: USDC, limit: "1000000000" }));
  }
  operations.push(
    Operation.pathPaymentStrictReceive({
      sendAsset: Asset.native(),
      sendMax: "900",
      destination: keypair.publicKey(),
      destAsset: USDC,
      destAmount: String(minimum),
      path: [],
    }),
  );
  await submitClassic(keypair, operations);
}

async function invoke(keypair, contractId, method, args = []) {
  const account = await withRpcRetry(() => server.getAccount(keypair.publicKey()), "getAccount");
  const tx = new TransactionBuilder(account, {
    fee: "100000",
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(180)
    .build();
  const simulation = await withRpcRetry(() => server.simulateTransaction(tx), "simulateTransaction");
  if (rpc.Api.isSimulationError(simulation)) {
    return {
      ok: false,
      stage: "simulation",
      error: simulation.error,
      contractCode: contractErrorCode(simulation.error),
    };
  }
  const ready = rpc.assembleTransaction(tx, simulation).build();
  ready.sign(keypair);
  const submitted = await withRpcRetry(() => server.sendTransaction(ready), "sendTransaction");
  if (submitted.status === "ERROR") {
    return { ok: false, stage: "submit", error: "Stellar rejected the transaction." };
  }
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await sleep(1000);
    let result;
    try {
      result = await withRpcRetry(() => server.getTransaction(submitted.hash), "getTransaction");
    } catch {
      continue;
    }
    if (result.status === "SUCCESS") {
      return {
        ok: true,
        hash: submitted.hash,
        value: result.returnValue ? scValToNative(result.returnValue) : null,
      };
    }
    if (result.status === "FAILED") {
      return { ok: false, stage: "ledger", hash: submitted.hash, error: "FAILED" };
    }
  }
  return { ok: false, stage: "unknown", hash: submitted.hash, error: "Still pending." };
}

async function read(contractId, sourceAddress, method, args = []) {
  const account = await withRpcRetry(() => server.getAccount(sourceAddress), "getAccount");
  const tx = new TransactionBuilder(account, {
    fee: "100000",
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(90)
    .build();
  const simulation = await withRpcRetry(() => server.simulateTransaction(tx), "simulateTransaction");
  if (rpc.Api.isSimulationError(simulation) || !simulation.result) {
    throw new Error(`${method} read failed: ${simulation.error ?? "no result"}`);
  }
  return scValToNative(simulation.result.retval);
}

async function readUsdcBalance(tokenId, sourceAddress, address) {
  return toNumber(
    await read(tokenId, sourceAddress, "balance", [
      new Address(address).toScVal(),
    ]),
  );
}

function parseCliValue(output, pattern, label) {
  const matches = [...output.matchAll(pattern)];
  const value = matches.at(-1)?.[0];
  if (!value) throw new Error(`${label} did not return a valid value:\n${output}`);
  return value;
}

function addressVal(address) {
  return new Address(address).toScVal();
}

function stringVal(value) {
  return nativeToScVal(value);
}

function i128Val(value) {
  return nativeToScVal(value, { type: "i128" });
}

function u32Val(value) {
  return nativeToScVal(value, { type: "u32" });
}

function u64Val(value) {
  return nativeToScVal(value, { type: "u64" });
}

function boolVal(value) {
  return nativeToScVal(value);
}

function structVal(fields) {
  return xdr.ScVal.scvMap(
    Object.keys(fields)
      .sort()
      .map(
        (key) =>
          new xdr.ScMapEntry({
            key: xdr.ScVal.scvSymbol(key),
            val: fields[key],
          }),
      ),
  );
}

function mandateArgs({ id, code, merchantId, maxAmount, expiresAt, now }) {
  return structVal({
    id: stringVal(id),
    code: stringVal(code),
    merchant_id: stringVal(merchantId),
    payment_type: u32Val(1),
    max_amount: i128Val(maxAmount),
    exact_amount: xdr.ScVal.scvVoid(),
    interval_days: u32Val(30),
    next_charge_at: u64Val(now),
    expires_at: u64Val(expiresAt),
    auto_renew: boolVal(true),
    require_renewal_approval: boolVal(false),
    billing_day: u32Val(1),
    total_cap: i128Val(100n * USDC_UNIT),
    max_charges: u32Val(10),
    allow_price_increase: boolVal(true),
    agent_id: xdr.ScVal.scvVoid(),
    description: stringVal(`${merchantId} verification mandate`),
  });
}

async function expectSimulationRejection(label, keypair, contractId, method, args, expectedCode) {
  const result = await invoke(keypair, contractId, method, args);
  check(
    label,
    !result.ok && result.stage === "simulation" && result.contractCode === expectedCode,
    result.ok
      ? "unexpectedly confirmed"
      : `stage=${result.stage} contractCode=${result.contractCode ?? "none"} expected=#${expectedCode}`,
  );
  return result;
}

async function main() {
  console.log("MANDATE fresh testnet verification\n");
  if (!fs.existsSync(WASM)) {
    console.log("Building contract WASM…");
    execFileSync(STELLAR_BIN, ["contract", "build"], {
      cwd: path.join(ROOT, "contracts"),
      env: { ...process.env, STELLAR_CLI_VERSION: "30.0.1" },
      stdio: "inherit",
    });
  }

  const admin = Keypair.random();
  const customer = Keypair.random();
  const reelCaller = Keypair.random();
  const reelPayout = Keypair.random();
  const quillCaller = Keypair.random();
  const quillPayout = Keypair.random();
  const actors = [admin, customer, reelCaller, reelPayout, quillCaller, quillPayout];

  console.log("Actors (fresh synthetic testnet keys)");
  console.log("  admin       ", admin.publicKey());
  console.log("  customer    ", customer.publicKey());
  console.log("  reel caller ", reelCaller.publicKey());
  console.log("  reel payout ", reelPayout.publicKey());
  console.log("  quill caller", quillCaller.publicKey());
  console.log("  quill payout", quillPayout.publicKey());

  for (const actor of actors) {
    await fundAccount(actor);
    await sleep(200);
  }
  console.log("✓ fresh actors funded with testnet XLM\n");

  for (const payout of [reelPayout, quillPayout]) {
    await ensureUsdcTrustline(payout);
  }
  await ensureUsdcBalance(customer, 150);
  console.log("✓ payout USDC trustlines and customer USDC ready\n");

  const uploadOutput = execFileSync(
    STELLAR_BIN,
    [
      "contract",
      "upload",
      "--network",
      "testnet",
      "--source-account",
      admin.secret(),
      "--wasm",
      WASM,
      "--ignore-checks",
    ],
    { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  const wasmHash = parseCliValue(uploadOutput, /[0-9a-f]{64}/gi, "contract upload");
  const deployOutput = execFileSync(
    STELLAR_BIN,
    [
      "contract",
      "deploy",
      "--network",
      "testnet",
      "--source-account",
      admin.secret(),
      "--wasm-hash",
      wasmHash,
      "--ignore-checks",
      "--",
      "--admin",
      admin.publicKey(),
      "--token",
      TOKEN_ID,
    ],
    { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  const contractId = parseCliValue(deployOutput, /C[A-Z2-7]{55}/g, "contract deploy");
  console.log(`Fresh contract: ${contractId}`);
  console.log(`Token:          ${TOKEN_ID}\n`);

  for (const merchant of [
    { caller: reelCaller, payout: reelPayout, id: "reel", name: "Reel", category: "Entertainment" },
    { caller: quillCaller, payout: quillPayout, id: "quill", name: "Quill", category: "Software" },
  ]) {
    const registered = await invoke(merchant.caller, contractId, "register_merchant", [
      addressVal(merchant.caller.publicKey()),
      stringVal(merchant.id),
      stringVal(merchant.name),
      stringVal(merchant.category),
      addressVal(merchant.payout.publicKey()),
    ]);
    if (!registered.ok) throw new Error(`register_merchant failed for ${merchant.id}: ${registered.error}`);
  }
  console.log("✓ Reel and Quill registered\n");

  const deposit = await invoke(customer, contractId, "deposit", [
    addressVal(customer.publicKey()),
    i128Val(100n * USDC_UNIT),
  ]);
  check("customer deposits 100.00 USDC", deposit.ok, deposit.hash ?? deposit.error ?? "");

  const now = BigInt(Math.floor(Date.now() / 1000));
  const expiresAt = now + 400n * DAY;
  const reelMandate = "mdt_verify_reel";
  const reelCode = "3100150015001500";
  const createReel = await invoke(customer, contractId, "create_mandate", [
    addressVal(customer.publicKey()),
    mandateArgs({
      id: reelMandate,
      code: reelCode,
      merchantId: "reel",
      maxAmount: 15n * USDC_UNIT,
      expiresAt,
      now,
    }),
  ]);
  check("create Reel mandate (15.00 cap)", createReel.ok, createReel.hash ?? createReel.error ?? "");
  const activateReel = await invoke(customer, contractId, "activate_mandate", [
    addressVal(customer.publicKey()),
    stringVal(reelMandate),
    stringVal("acct_verify_reel_0417"),
    u64Val(now),
  ]);
  check("customer approves Reel mandate", activateReel.ok, activateReel.hash ?? activateReel.error ?? "");

  const chargeArgs = (chargeId, invoiceId, amount) => [
    addressVal(reelCaller.publicKey()),
    stringVal(chargeId),
    stringVal(reelMandate),
    i128Val(amount),
    stringVal(invoiceId),
    u32Val(0),
    stringVal("release test charge"),
  ];

  await expectSimulationRejection(
    "15.01 against 15.00 limit is rejected (#11)",
    reelCaller,
    contractId,
    "charge",
    chargeArgs("chg_verify_over", "inv_verify_over", 15n * USDC_UNIT + USDC_UNIT / 100n),
    11,
  );
  check(
    "rejected attempt leaves vault at 100.00 and Reel credit at 0.00",
    toNumber(await read(contractId, admin.publicKey(), "get_balance", [addressVal(customer.publicKey())])) === 100 * 1e7 &&
      toNumber(await read(contractId, admin.publicKey(), "get_merchant_balance", [stringVal("reel")])) === 0,
  );

  const charge15 = await invoke(
    reelCaller,
    contractId,
    "charge",
    chargeArgs("chg_verify_15", "inv_verify_001", 15n * USDC_UNIT),
  );
  check("15.00 charge is confirmed", charge15.ok, charge15.hash ?? charge15.error ?? "");
  check(
    "vault 85.00 · Reel credit 15.00 · token holdings 100.00",
    toNumber(await read(contractId, admin.publicKey(), "get_balance", [addressVal(customer.publicKey())])) === 85 * 1e7 &&
      toNumber(await read(contractId, admin.publicKey(), "get_merchant_balance", [stringVal("reel")])) === 15 * 1e7 &&
      toNumber((await read(contractId, admin.publicKey(), "invariant")).token_balance) === 100 * 1e7,
  );

  await expectSimulationRejection(
    "replayed invoice is rejected (#16)",
    reelCaller,
    contractId,
    "charge",
    chargeArgs("chg_verify_replay", "inv_verify_001", 15n * USDC_UNIT),
    16,
  );
  await expectSimulationRejection(
    "second 15.00 invoice in the same period is rejected (#18)",
    reelCaller,
    contractId,
    "charge",
    chargeArgs("chg_verify_second", "inv_verify_002", 15n * USDC_UNIT),
    18,
  );
  check(
    "declines leave vault at 85.00 and Reel credit at 15.00",
    toNumber(await read(contractId, admin.publicKey(), "get_balance", [addressVal(customer.publicKey())])) === 85 * 1e7 &&
      toNumber(await read(contractId, admin.publicKey(), "get_merchant_balance", [stringVal("reel")])) === 15 * 1e7,
  );

  const quillMandate = "mdt_verify_quill";
  const createQuill = await invoke(customer, contractId, "create_mandate", [
    addressVal(customer.publicKey()),
    mandateArgs({
      id: quillMandate,
      code: "1000100010001000",
      merchantId: "quill",
      maxAmount: 10n * USDC_UNIT,
      expiresAt,
      now,
    }),
  ]);
  check("create Quill mandate (10.00 cap)", createQuill.ok, createQuill.hash ?? createQuill.error ?? "");
  const activateQuill = await invoke(customer, contractId, "activate_mandate", [
    addressVal(customer.publicKey()),
    stringVal(quillMandate),
    stringVal("acct_verify_quill_0417"),
    u64Val(now),
  ]);
  check("customer approves Quill mandate", activateQuill.ok, activateQuill.hash ?? activateQuill.error ?? "");
  const charge10 = await invoke(quillCaller, contractId, "charge", [
    addressVal(quillCaller.publicKey()),
    stringVal("chg_verify_quill"),
    stringVal(quillMandate),
    i128Val(10n * USDC_UNIT),
    stringVal("inv_verify_quill_001"),
    u32Val(0),
    stringVal("quill verification charge"),
  ]);
  check("Quill 10.00 charge is confirmed", charge10.ok, charge10.hash ?? charge10.error ?? "");
  check(
    "vault 75.00 · Reel 15.00 · Quill 10.00",
    toNumber(await read(contractId, admin.publicKey(), "get_balance", [addressVal(customer.publicKey())])) === 75 * 1e7 &&
      toNumber(await read(contractId, admin.publicKey(), "get_merchant_balance", [stringVal("quill")])) === 10 * 1e7,
  );

  const reelPayoutBefore = await readUsdcBalance(TOKEN_ID, admin.publicKey(), reelPayout.publicKey());
  const quillPayoutBefore = await readUsdcBalance(TOKEN_ID, admin.publicKey(), quillPayout.publicKey());
  const batch = await invoke(admin, contractId, "settle_batch", [
    addressVal(admin.publicKey()),
    stringVal("stl_verify_batch"),
    stringVal("0001"),
  ]);
  check("admin settles both merchants in one batch", batch.ok, batch.hash ?? batch.error ?? "");
  const reelPayoutAfter = await readUsdcBalance(TOKEN_ID, admin.publicKey(), reelPayout.publicKey());
  const quillPayoutAfter = await readUsdcBalance(TOKEN_ID, admin.publicKey(), quillPayout.publicKey());
  check(
    "one payout transaction moves 15.00 to Reel and 10.00 to Quill",
    reelPayoutAfter - reelPayoutBefore === 15 * 1e7 &&
      quillPayoutAfter - quillPayoutBefore === 10 * 1e7,
    `deltas ${(reelPayoutAfter - reelPayoutBefore) / 1e7} + ${(quillPayoutAfter - quillPayoutBefore) / 1e7} USDC`,
  );
  const invariant = await read(contractId, admin.publicKey(), "invariant");
  check(
    "vault holdings 75.00 reconcile with customer available 75.00 and zero merchant credits",
    toNumber(invariant.token_balance) === 75 * 1e7 &&
      toNumber(invariant.customer_available) === 75 * 1e7 &&
      toNumber(invariant.merchant_entitlements) === 0 &&
      invariant.balanced === true,
  );

  await expectSimulationRejection(
    "replayed batch settlement is rejected (#28)",
    admin,
    contractId,
    "settle_batch",
    [addressVal(admin.publicKey()), stringVal("stl_verify_batch"), stringVal("0001")],
    28,
  );
  await expectSimulationRejection(
    "second batch with nothing due is rejected (#30)",
    admin,
    contractId,
    "settle_batch",
    [addressVal(admin.publicKey()), stringVal("stl_verify_batch_2"), stringVal("0002")],
    30,
  );

  const walletBefore = await readUsdcBalance(TOKEN_ID, admin.publicKey(), customer.publicKey());
  const withdraw = await invoke(customer, contractId, "withdraw", [
    addressVal(customer.publicKey()),
    i128Val(10n * USDC_UNIT),
  ]);
  const walletAfter = await readUsdcBalance(TOKEN_ID, admin.publicKey(), customer.publicKey());
  check(
    "customer withdraws 10.00 directly from the contract (no API)",
    withdraw.ok && walletAfter - walletBefore === 10 * 1e7,
    withdraw.hash ?? withdraw.error ?? "",
  );

  console.log("\nResult summary");
  console.log(`  contract        ${contractId}`);
  console.log(`  token           ${TOKEN_ID}`);
  console.log(`  deposit tx      ${deposit.hash ?? "—"}`);
  console.log(`  charge 15.00 tx ${charge15.hash ?? "—"}`);
  console.log(`  charge 10.00 tx ${charge10.hash ?? "—"}`);
  console.log(`  payout tx       ${batch.hash ?? "—"}`);
  console.log(`  withdraw tx     ${withdraw.hash ?? "—"}`);
  console.log(`  checks passed   ${checks.filter((item) => item.ok).length}/${checks.length}`);

  if (failures.length > 0) {
    console.error(`\nFailed checks: ${failures.join(", ")}`);
    process.exitCode = 1;
  } else {
    console.log(`\n✓ Release test verified on Stellar testnet.`);
    console.log(
      `  Explorer: https://lab.stellar.org/r/testnet/contract/${contractId}`,
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

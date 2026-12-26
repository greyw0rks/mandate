import {
  Account,
  Contract,
  TransactionBuilder,
  rpc,
  scValToNative,
  type Transaction,
} from "@stellar/stellar-sdk";
import type { ChainConfig } from "./config";
import type { ChainSigner } from "./signers";
import { contractErrorCode } from "./contract-errors";
import type { ScVal } from "./scval";

export class ChainCallError extends Error {
  contractCode?: number;
  phase: "simulation" | "submitted" | "failed" | "unknown";
  txHash?: string;

  constructor(
    message: string,
    contractCode?: number,
    phase: "simulation" | "submitted" | "failed" | "unknown" = "simulation",
    txHash?: string,
  ) {
    super(message);
    this.name = "ChainCallError";
    this.contractCode = contractCode ?? contractErrorCode(message);
    this.phase = phase;
    this.txHash = txHash;
  }
}

const servers = new Map<string, rpc.Server>();

const RPC_RETRY_DELAYS_MS = [350, 900, 2000];

async function withRpcRetry<T>(operation: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RPC_RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (error instanceof ChainCallError) throw error;
      const delay = RPC_RETRY_DELAYS_MS[attempt];
      if (delay === undefined) break;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

export function rpcServer(config: ChainConfig) {
  let server = servers.get(config.rpcUrl);
  if (!server) {
    server = new rpc.Server(config.rpcUrl, {
      allowHttp: config.rpcUrl.startsWith("http://"),
    });
    servers.set(config.rpcUrl, server);
  }
  return server;
}

function simulationError(simulation: unknown) {
  if (typeof simulation === "object" && simulation !== null && "error" in simulation) {
    const error = (simulation as { error?: unknown }).error;
    return error ? String(error) : "Stellar simulation failed.";
  }
  return "Stellar simulation failed.";
}

export interface ReadCall {
  method: string;
  args?: ScVal[];
}

export async function readBatch<T = unknown>(
  config: ChainConfig,
  calls: ReadCall[],
): Promise<T[]> {
  const server = rpcServer(config);
  const readAccount = new Account(config.readAddress, "0");
  const transactions = calls.map((call) =>
    new TransactionBuilder(readAccount, {
      fee: "100000",
      networkPassphrase: config.networkPassphrase,
    })
      .addOperation(new Contract(config.contractId).call(call.method, ...(call.args ?? [])))
      .setTimeout(90)
      .build(),
  );
  const simulations = await withRpcRetry(() =>
    Promise.all(
      transactions.map((transaction) => server.simulateTransaction(transaction)),
    ),
  );
  return simulations.map((simulation, index) => {
    if (rpc.Api.isSimulationError(simulation)) {
      const message = simulationError(simulation);
      throw new ChainCallError(`${calls[index].method}: ${message}`);
    }
    if (!simulation.result) {
      throw new ChainCallError(`${calls[index].method}: Stellar returned no result.`);
    }
    return scValToNative(simulation.result.retval) as T;
  });
}

export async function readContract<T = unknown>(
  config: ChainConfig,
  method: string,
  args: ScVal[] = [],
): Promise<T> {
  const [value] = await readBatch<T>(config, [{ method, args }]);
  return value;
}

export interface InvokeResult<T = unknown> {
  hash: string;
  value: T;
}

export async function invokeContract<T = unknown>(
  config: ChainConfig,
  signer: ChainSigner,
  method: string,
  args: ScVal[] = [],
  onSubmitted?: (hash: string) => void | Promise<void>,
): Promise<InvokeResult<T>> {
  const server = rpcServer(config);
  const account = await withRpcRetry(() => server.getAccount(signer.publicKey()));
  const transaction: Transaction = new TransactionBuilder(account, {
    fee: "100000",
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(new Contract(config.contractId).call(method, ...args))
    .setTimeout(180)
    .build();

  const simulation = await withRpcRetry(() => server.simulateTransaction(transaction));
  if (rpc.Api.isSimulationError(simulation)) {
    const message = simulationError(simulation);
    throw new ChainCallError(`${method}: ${message}`, contractErrorCode(message));
  }
  if (!simulation.result) {
    throw new ChainCallError(`${method}: Stellar returned no simulation result.`);
  }

  const ready = rpc.assembleTransaction(transaction, simulation).build();
  const signed = await signer.signTransaction(ready, config.networkPassphrase);
  const txHash = Buffer.from(signed.hash()).toString("hex");
  let submitted: Awaited<ReturnType<typeof submitSignedTransaction>>;
  try {
    submitted = await submitSignedTransaction(server, signed, txHash);
  } catch (error) {
    throw new ChainCallError(
      `${method}: submission outcome is unknown (${txHash}): ${
        error instanceof Error ? error.message : String(error)
      }`,
      undefined,
      "unknown",
      txHash,
    );
  }
  if (submitted.status === "ERROR") {
    throw new ChainCallError(`${method}: Stellar rejected the transaction.`, undefined, "simulation");
  }
  await onSubmitted?.(submitted.hash);

  for (let attempt = 0; attempt < 90; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 900));
    let confirmed;
    try {
      confirmed = await server.getTransaction(submitted.hash);
    } catch {
      continue;
    }
    if (confirmed.status === "SUCCESS") {
      const value = confirmed.returnValue
        ? (scValToNative(confirmed.returnValue) as T)
        : (null as T);
      return { hash: submitted.hash, value };
    }
    if (confirmed.status === "FAILED") {
      throw new ChainCallError(
        `${method}: transaction failed on Stellar (${submitted.hash}).`,
        undefined,
        "failed",
        submitted.hash,
      );
    }
  }
  throw new ChainCallError(
    `${method}: transaction is still confirming on Stellar (${submitted.hash}).`,
    undefined,
    "unknown",
    submitted.hash,
  );
}

async function submitSignedTransaction(
  server: rpc.Server,
  transaction: Transaction,
  hash: string,
) {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RPC_RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      const submitted = await server.sendTransaction(transaction);
      if (submitted.status !== "TRY_AGAIN_LATER") return submitted;
      lastError = new Error("Stellar RPC asked to retry submission.");
    } catch (error) {
      lastError = error;
      const existing = await server.getTransaction(hash).catch(() => null);
      if (existing && (existing.status === "SUCCESS" || existing.status === "FAILED")) {
        return { status: "PENDING" as const, hash };
      }
    }
    const delay = RPC_RETRY_DELAYS_MS[attempt];
    if (delay === undefined) break;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  throw lastError ?? new Error("Stellar RPC did not accept the transaction.");
}

export async function ledgerTimestamp(config: ChainConfig): Promise<number> {
  const latest = await latestLedger(config);
  return Math.max(Math.floor(Date.now() / 1000), Number(latest.closeTime ?? 0));
}

export async function latestLedger(config: ChainConfig) {
  const server = rpcServer(config);
  return withRpcRetry(() => server.getLatestLedger());
}

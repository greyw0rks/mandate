import { Asset, Keypair, Networks } from "@stellar/stellar-sdk";
import type { ChainPresence } from "@/lib/types";
import {
  LocalSigner,
  RemoteSigner,
  type ChainSigner,
} from "./signers";

export type StellarNetworkName = "testnet" | "public";

const TESTNET_RPC_URL = "https://soroban-testnet.stellar.org";
const TESTNET_USDC_ISSUER =
  "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const PUBLIC_RPC_URL = "https://mainnet.sorobanrpc.com";
const PUBLIC_USDC_ISSUER =
  "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const MERCHANT_IDS = ["reel", "quill", "stack"] as const;

export interface ChainConfig {
  mode: "live";
  network: StellarNetworkName;
  signing: "local" | "remote";
  networkPassphrase: string;
  rpcUrl: string;
  contractId: string;
  tokenId: string;
  issuer: string;
  admin: ChainSigner;
  customer: ChainSigner;
  merchantSigners: Record<string, ChainSigner>;
  merchantAddresses: Record<string, string>;
  readAddress: string;
}

function envValue(name: string) {
  return process.env[name]?.trim() ?? "";
}

function merchantKey(merchantId: string) {
  return merchantId.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
}

function keypairFromSecret(secret: string, name: string) {
  try {
    return Keypair.fromSecret(secret);
  } catch {
    throw new Error(`${name} is not a valid Stellar secret key.`);
  }
}

function validPublicKey(value: string) {
  return /^G[A-Z2-7]{55}$/.test(value);
}

function resolveNetwork(rawNetwork: string) {
  const normalized = rawNetwork.toLowerCase();
  if (normalized === "testnet") {
    return {
      network: "testnet" as const,
      passphrase: Networks.TESTNET,
      defaultRpcUrl: TESTNET_RPC_URL,
      defaultIssuer: TESTNET_USDC_ISSUER,
    };
  }
  if (normalized === "public" || normalized === "mainnet") {
    return {
      network: "public" as const,
      passphrase: Networks.PUBLIC,
      defaultRpcUrl: PUBLIC_RPC_URL,
      defaultIssuer: PUBLIC_USDC_ISSUER,
    };
  }
  throw new Error('STELLAR_NETWORK must be "testnet" or "public".');
}

export function getChainMode(): "demo" | "live" {
  return envValue("MANDATE_CHAIN_MODE") === "live" ? "live" : "demo";
}

export function getChainConfig(): ChainConfig | null {
  if (getChainMode() !== "live") return null;

  const contractId = envValue("MANDATE_CONTRACT_ID");
  const tokenId = envValue("MANDATE_TOKEN_ID");
  const resolved = resolveNetwork(envValue("STELLAR_NETWORK") || "testnet");
  if (resolved.network === "public" && envValue("MANDATE_ALLOW_MAINNET") !== "true") {
    throw new Error(
      "Refusing to sign mainnet transactions. Set MANDATE_ALLOW_MAINNET=true to opt in.",
    );
  }
  const rpcUrl = envValue("STELLAR_RPC_URL") || resolved.defaultRpcUrl;
  const networkPassphrase =
    envValue("STELLAR_NETWORK_PASSPHRASE") || resolved.passphrase;
  const issuer = envValue("MANDATE_ISSUER") || resolved.defaultIssuer;
  const signerUrl = envValue("MANDATE_SIGNER_URL");
  const signerToken = envValue("MANDATE_SIGNER_TOKEN");
  const signing: "local" | "remote" = signerUrl ? "remote" : "local";
  const adminSecret = envValue("MANDATE_ADMIN_SECRET");
  const customerSecret = envValue("MANDATE_CUSTOMER_SECRET");
  const adminPublic = envValue("MANDATE_ADMIN_PUBLIC");
  const customerPublic = envValue("MANDATE_CUSTOMER_PUBLIC");

  const missing = [
    !contractId && "MANDATE_CONTRACT_ID",
    !tokenId && "MANDATE_TOKEN_ID",
    signing === "remote"
      ? !adminPublic && "MANDATE_ADMIN_PUBLIC"
      : !adminSecret && "MANDATE_ADMIN_SECRET",
    signing === "remote"
      ? !customerPublic && "MANDATE_CUSTOMER_PUBLIC"
      : !customerSecret && "MANDATE_CUSTOMER_SECRET",
  ].filter(Boolean);
  if (missing.length > 0) {
    throw new Error(`Live chain mode is missing: ${missing.join(", ")}`);
  }

  if (networkPassphrase !== resolved.passphrase) {
    throw new Error(
      `Refusing to sign: STELLAR_NETWORK_PASSPHRASE must be the ${resolved.network} passphrase.`,
    );
  }
  if (!/^C[A-Z2-7]{55}$/.test(contractId)) {
    throw new Error("MANDATE_CONTRACT_ID is not a valid Stellar contract address.");
  }
  let rpcHost = "";
  try {
    rpcHost = new URL(rpcUrl).hostname;
  } catch {
    throw new Error("STELLAR_RPC_URL is not a valid URL.");
  }
  if (resolved.network === "testnet") {
    const isStellarTestnetHost =
      /(^|\.)testnet\.stellar\.org$/.test(rpcHost) ||
      rpcHost === "soroban-testnet.stellar.org";
    if (!isStellarTestnetHost && !["localhost", "127.0.0.1"].includes(rpcHost)) {
      throw new Error(
        "Refusing to connect: STELLAR_RPC_URL must be a Stellar testnet endpoint.",
      );
    }
  } else {
    if (!rpcUrl.startsWith("https://")) {
      throw new Error("STELLAR_RPC_URL must use https:// for Stellar mainnet.");
    }
    if (["localhost", "127.0.0.1", "::1"].includes(rpcHost)) {
      throw new Error("STELLAR_RPC_URL cannot point to localhost for Stellar mainnet.");
    }
  }
  let expectedTokenId = "";
  try {
    expectedTokenId = new Asset("USDC", issuer).contractId(resolved.passphrase);
  } catch {
    throw new Error("MANDATE_ISSUER is not a valid Stellar issuer address.");
  }
  if (tokenId !== expectedTokenId) {
    throw new Error(
      `MANDATE_TOKEN_ID does not match the ${resolved.network} USDC asset for the configured issuer.`,
    );
  }

  const resolveActor = (
    actor: string,
    secretEnv: string,
    publicEnv: string,
  ): ChainSigner => {
    if (signing === "remote") {
      const publicKey = envValue(publicEnv);
      if (!validPublicKey(publicKey)) {
        throw new Error(`${publicEnv} is not a valid Stellar public key.`);
      }
      const secret = envValue(secretEnv);
      if (secret && keypairFromSecret(secret, secretEnv).publicKey() !== publicKey) {
        throw new Error(`${publicEnv} does not match ${secretEnv}.`);
      }
      return new RemoteSigner({
        actor,
        publicKey,
        url: signerUrl,
        ...(signerToken ? { token: signerToken } : {}),
      });
    }
    const secret = envValue(secretEnv);
    const keypair = keypairFromSecret(secret, secretEnv);
    const publicKey = envValue(publicEnv);
    if (publicKey && publicKey !== keypair.publicKey()) {
      throw new Error(`${publicEnv} does not match ${secretEnv}.`);
    }
    return new LocalSigner(actor, keypair);
  };

  const admin = resolveActor(
    "admin",
    "MANDATE_ADMIN_SECRET",
    "MANDATE_ADMIN_PUBLIC",
  );
  const customer = resolveActor(
    "customer",
    "MANDATE_CUSTOMER_SECRET",
    "MANDATE_CUSTOMER_PUBLIC",
  );
  const merchantSigners: Record<string, ChainSigner> = {};
  const merchantAddresses: Record<string, string> = {};
  for (const merchantId of MERCHANT_IDS) {
    const key = merchantKey(merchantId);
    const secret = envValue(`MANDATE_MERCHANT_${key}_SECRET`);
    const publicKey = envValue(`MANDATE_MERCHANT_${key}_PUBLIC`);
    if (signing === "remote") {
      if (!publicKey) continue;
      if (!validPublicKey(publicKey)) {
        throw new Error(`MANDATE_MERCHANT_${key}_PUBLIC is not a valid Stellar public key.`);
      }
      if (
        secret &&
        keypairFromSecret(secret, `MANDATE_MERCHANT_${key}_SECRET`).publicKey() !== publicKey
      ) {
        throw new Error(`MANDATE_MERCHANT_${key}_PUBLIC does not match its secret.`);
      }
      merchantSigners[merchantId] = new RemoteSigner({
        actor: `merchant:${merchantId}`,
        publicKey,
        url: signerUrl,
        ...(signerToken ? { token: signerToken } : {}),
      });
      merchantAddresses[merchantId] = publicKey;
      continue;
    }
    if (!secret) continue;
    const keypair = keypairFromSecret(secret, `MANDATE_MERCHANT_${key}_SECRET`);
    if (publicKey && publicKey !== keypair.publicKey()) {
      throw new Error(`MANDATE_MERCHANT_${key}_PUBLIC does not match its secret.`);
    }
    merchantSigners[merchantId] = new LocalSigner(`merchant:${merchantId}`, keypair);
    merchantAddresses[merchantId] = keypair.publicKey();
  }

  return {
    mode: "live",
    network: resolved.network,
    signing,
    networkPassphrase,
    rpcUrl,
    contractId,
    tokenId,
    issuer,
    admin,
    customer,
    merchantSigners,
    merchantAddresses,
    readAddress: admin.publicKey(),
  };
}

export function merchantSigner(config: ChainConfig, merchantId: string) {
  return config.merchantSigners[merchantId] ?? null;
}

export function getChainPresence(): ChainPresence {
  try {
    const config = getChainConfig();
    if (!config) {
      return { mode: "demo", configured: false, network: "none" };
    }
    return {
      mode: "live",
      configured: true,
      network: config.network,
      signingMode: config.signing,
      networkPassphrase: config.networkPassphrase,
      rpcUrl: config.rpcUrl,
      contractId: config.contractId,
      tokenId: config.tokenId,
      customerAddress: config.customer.publicKey(),
    };
  } catch {
    return { mode: "live", configured: false, network: "none" };
  }
}

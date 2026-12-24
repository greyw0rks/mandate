import { Asset, Keypair, Networks } from "@stellar/stellar-sdk";
import type { ChainPresence } from "@/lib/types";

const TESTNET_PASSPHRASE = Networks.TESTNET;
const TESTNET_USDC_ISSUER =
  "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const TESTNET_USDC_ID = new Asset("USDC", TESTNET_USDC_ISSUER).contractId(
  Networks.TESTNET,
);

export interface ChainConfig {
  mode: "live";
  network: "testnet";
  networkPassphrase: string;
  rpcUrl: string;
  contractId: string;
  tokenId: string;
  issuer: string;
  admin: Keypair;
  customer: Keypair;
  merchantSecrets: Record<string, string>;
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

export function getChainMode(): "demo" | "live" {
  return envValue("MANDATE_CHAIN_MODE") === "live" ? "live" : "demo";
}

export function getChainConfig(): ChainConfig | null {
  if (getChainMode() !== "live") return null;

  const contractId = envValue("MANDATE_CONTRACT_ID");
  const tokenId = envValue("MANDATE_TOKEN_ID");
  const rpcUrl = envValue("STELLAR_RPC_URL") || "https://soroban-testnet.stellar.org";
  const network = envValue("STELLAR_NETWORK") || "testnet";
  const networkPassphrase =
    envValue("STELLAR_NETWORK_PASSPHRASE") || TESTNET_PASSPHRASE;
  const issuer = envValue("MANDATE_ISSUER") || TESTNET_USDC_ISSUER;
  const adminSecret = envValue("MANDATE_ADMIN_SECRET");
  const customerSecret = envValue("MANDATE_CUSTOMER_SECRET");

  const missing = [
    !contractId && "MANDATE_CONTRACT_ID",
    !tokenId && "MANDATE_TOKEN_ID",
    !adminSecret && "MANDATE_ADMIN_SECRET",
    !customerSecret && "MANDATE_CUSTOMER_SECRET",
  ].filter(Boolean);
  if (missing.length > 0) {
    throw new Error(`Live chain mode is missing: ${missing.join(", ")}`);
  }

  if (network !== "testnet") {
    throw new Error("This build only operates on Stellar testnet (STELLAR_NETWORK=testnet).");
  }
  if (networkPassphrase !== TESTNET_PASSPHRASE) {
    throw new Error("Refusing to sign: STELLAR_NETWORK_PASSPHRASE must be the testnet passphrase.");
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
  const isStellarTestnetHost =
    /(^|\.)testnet\.stellar\.org$/.test(rpcHost) ||
    rpcHost === "soroban-testnet.stellar.org";
  if (!isStellarTestnetHost && !["localhost", "127.0.0.1"].includes(rpcHost)) {
    throw new Error("Refusing to connect: STELLAR_RPC_URL must be a Stellar testnet endpoint.");
  }
  let expectedTokenId = TESTNET_USDC_ID;
  try {
    expectedTokenId = new Asset("USDC", issuer).contractId(Networks.TESTNET);
  } catch {
    throw new Error("MANDATE_ISSUER is not a valid Stellar issuer address.");
  }
  if (tokenId !== expectedTokenId) {
    throw new Error(
      "MANDATE_TOKEN_ID does not match the testnet USDC asset for the configured issuer.",
    );
  }

  const admin = keypairFromSecret(adminSecret, "MANDATE_ADMIN_SECRET");
  const customer = keypairFromSecret(customerSecret, "MANDATE_CUSTOMER_SECRET");
  const merchantSecrets: Record<string, string> = {};
  const merchantAddresses: Record<string, string> = {};

  for (const merchantId of ["reel", "quill", "stack"]) {
    const secret = envValue(`MANDATE_MERCHANT_${merchantKey(merchantId)}_SECRET`);
    if (secret) {
      const keypair = keypairFromSecret(
        secret,
        `MANDATE_MERCHANT_${merchantKey(merchantId)}_SECRET`,
      );
      merchantSecrets[merchantId] = secret;
      merchantAddresses[merchantId] = keypair.publicKey();
    }
  }

  return {
    mode: "live",
    network: "testnet",
    networkPassphrase,
    rpcUrl,
    contractId,
    tokenId,
    issuer,
    admin,
    customer,
    merchantSecrets,
    merchantAddresses,
    readAddress: admin.publicKey(),
  };
}

export function merchantSigner(config: ChainConfig, merchantId: string) {
  const secret = config.merchantSecrets[merchantId];
  if (!secret) return null;
  return Keypair.fromSecret(secret);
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

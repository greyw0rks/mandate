import { Keypair, Transaction, TransactionBuilder } from "@stellar/stellar-sdk";

export interface ChainSigner {
  readonly actor: string;
  readonly mode: "local" | "remote";
  publicKey(): string;
  signTransaction(
    transaction: Transaction,
    networkPassphrase: string,
  ): Promise<Transaction>;
}

export class LocalSigner implements ChainSigner {
  readonly mode = "local" as const;

  constructor(
    readonly actor: string,
    private readonly keypair: Keypair,
  ) {}

  publicKey() {
    return this.keypair.publicKey();
  }

  async signTransaction(transaction: Transaction) {
    transaction.sign(this.keypair);
    return transaction;
  }
}

export interface RemoteSignerOptions {
  actor: string;
  publicKey: string;
  url: string;
  token?: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
}

export class RemoteSigner implements ChainSigner {
  readonly mode = "remote" as const;
  private readonly fetcher: typeof fetch;
  private readonly timeoutMs: number;

  constructor(private readonly options: RemoteSignerOptions) {
    this.fetcher = options.fetcher ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 10_000;
  }

  get actor() {
    return this.options.actor;
  }

  publicKey() {
    return this.options.publicKey;
  }

  async signTransaction(transaction: Transaction, networkPassphrase: string) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: Response;
    try {
      response = await this.fetcher(this.options.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "user-agent": "MANDATE-Signer/1.0",
          ...(this.options.token
            ? { authorization: `Bearer ${this.options.token}` }
            : {}),
        },
        body: JSON.stringify({
          actor: this.options.actor,
          publicKey: this.options.publicKey,
          networkPassphrase,
          transactionXdr: transaction.toXDR(),
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    const payload = (await response.json().catch(() => null)) as
      | { signedXdr?: string; error?: string }
      | null;
    if (!response.ok) {
      throw new Error(
        payload?.error ?? `Remote signer responded with HTTP ${response.status}.`,
      );
    }
    if (!payload?.signedXdr) {
      throw new Error("Remote signer did not return a signedXdr value.");
    }
    const signed = TransactionBuilder.fromXDR(
      payload.signedXdr,
      networkPassphrase,
    );
    if (!(signed instanceof Transaction)) {
      throw new Error("Remote signer returned an unexpected transaction envelope.");
    }
    const signedHash = Buffer.from(signed.hash()).toString("hex");
    const originalHash = Buffer.from(transaction.hash()).toString("hex");
    if (signedHash !== originalHash) {
      throw new Error("Remote signer returned a transaction with a different hash.");
    }
    return signed;
  }
}

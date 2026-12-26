import {
  MandateClient,
  type ChargeInput,
  type ChargeResult,
  type CreateMandateInput,
} from "@mandate/sdk";

export const PAYMENT_CODE_LENGTH = 16;

export class MandateCheckoutError extends Error {
  readonly code: "invalid_code" | "invalid_merchant";

  constructor(code: "invalid_code" | "invalid_merchant", message: string) {
    super(message);
    this.name = "MandateCheckoutError";
    this.code = code;
  }
}

export function normalizePaymentCode(code: string): string {
  return (code ?? "").replace(/\D/g, "");
}

export function formatPaymentCode(code: string): string {
  const digits = normalizePaymentCode(code);
  if (digits.length !== PAYMENT_CODE_LENGTH) return code;
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}

export function isValidPaymentCode(code: string): boolean {
  return normalizePaymentCode(code).length === PAYMENT_CODE_LENGTH;
}

export function assertPaymentCode(code: string): string {
  const digits = normalizePaymentCode(code);
  if (digits.length !== PAYMENT_CODE_LENGTH) {
    throw new MandateCheckoutError(
      "invalid_code",
      `Enter the full ${PAYMENT_CODE_LENGTH}-digit payment code.`,
    );
  }
  return digits;
}

export interface CheckoutUrlOptions {
  baseUrl: string;
  merchantId: string;
  code?: string;
}

export function buildMandateCheckoutUrl(options: CheckoutUrlOptions): string {
  if (!options.merchantId?.trim()) {
    throw new MandateCheckoutError("invalid_merchant", "merchantId is required.");
  }
  const base = options.baseUrl.replace(/\/+$/, "");
  const url = new URL(`${base}/checkout/${encodeURIComponent(options.merchantId.trim())}`);
  if (options.code) {
    const digits = normalizePaymentCode(options.code);
    if (digits.length === PAYMENT_CODE_LENGTH) {
      url.searchParams.set("code", formatPaymentCode(digits));
    }
  }
  return url.toString();
}

export interface StartCheckoutOptions {
  code: string;
  merchantId: string;
  baseUrl?: string;
}

export interface StartedCheckout {
  code: string;
  displayCode: string;
  activationId: string;
  checkoutUrl: string | null;
  activation: Awaited<ReturnType<MandateClient["requestActivation"]>>;
}

export async function startCheckout(
  client: MandateClient,
  options: StartCheckoutOptions,
): Promise<StartedCheckout> {
  const code = assertPaymentCode(options.code);
  const merchantId = options.merchantId?.trim();
  if (!merchantId) {
    throw new MandateCheckoutError("invalid_merchant", "merchantId is required.");
  }
  const activation = await client.requestActivation({ code, merchantId });
  return {
    code,
    displayCode: formatPaymentCode(code),
    activationId: activation.activation.id,
    checkoutUrl: options.baseUrl
      ? buildMandateCheckoutUrl({ baseUrl: options.baseUrl, merchantId, code })
      : null,
    activation,
  };
}

export interface ApprovalOptions {
  merchantId?: string;
  accountRef?: string;
}

export interface CheckoutOptions {
  merchantId: string;
  baseUrl?: string;
  defaultMerchantId?: string;
}

/**
 * Merchant-side helper for the MANDATE payment-code checkout flow.
 *
 * 1. `start` accepts the customer's 16-digit code and opens an activation request.
 * 2. The customer approves the billing relationship on the hosted MANDATE checkout.
 * 3. `charge` submits the first charge inside the approved mandate.
 */
export class MandateCheckout {
  private readonly client: MandateClient;
  private readonly merchantId: string;
  private readonly baseUrl?: string;

  constructor(client: MandateClient, options: CheckoutOptions) {
    if (!options.merchantId?.trim()) {
      throw new MandateCheckoutError("invalid_merchant", "merchantId is required.");
    }
    this.client = client;
    this.merchantId = options.merchantId;
    this.baseUrl = options.baseUrl;
  }

  async start(options: StartCheckoutOptions): Promise<StartedCheckout> {
    const merchantId = options.merchantId?.trim() || this.merchantId;
    return startCheckout(this.client, {
      ...options,
      merchantId,
      baseUrl: options.baseUrl ?? this.baseUrl,
    });
  }

  approve(activationId: string, options: ApprovalOptions = {}) {
    return this.client.approveActivation(activationId, {
      merchantId: options.merchantId ?? this.merchantId,
      accountRef: options.accountRef,
    });
  }

  charge(input: Omit<ChargeInput, "merchantId"> & { merchantId?: string }): Promise<ChargeResult> {
    return this.client.createCharge({
      ...input,
      merchantId: input.merchantId ?? this.merchantId,
    });
  }

  createMandate(
    input: Omit<CreateMandateInput, "merchantId"> & { merchantId?: string },
  ) {
    return this.client.createMandate({
      ...input,
      merchantId: input.merchantId ?? this.merchantId,
    });
  }
}

export function createMandateCheckout(
  client: MandateClient,
  options: CheckoutOptions,
): MandateCheckout {
  return new MandateCheckout(client, options);
}

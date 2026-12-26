# @mandate/checkout

Merchant-side helper for the MANDATE payment-code checkout flow.

```ts
import { createMandateClient } from "@mandate/sdk";
import { createMandateCheckout, formatPaymentCode } from "@mandate/checkout";

const client = createMandateClient({
  baseUrl: "https://your-mandate-host",
  apiKey: process.env.MANDATE_API_KEY!,
});

const checkout = createMandateCheckout(client, {
  merchantId: "reelrank",
  baseUrl: "https://your-mandate-host",
});

const started = await checkout.start({
  code: customerEnteredCode, // 16 digits, spaces or hyphens are fine
  merchantId: "reelrank",
});
console.log(formatPaymentCode(started.code), started.activationId);
// Send the customer to started.checkoutUrl (or approve remotely with `checkout.approve`).

await checkout.charge({
  mandateId: started.activation.mandate?.id ?? "mdt_...",
  amount: 15,
  invoiceId: "inv_2026_12",
  description: "ReelRank monthly subscription",
});
```

`normalizePaymentCode`, `formatPaymentCode`, and `isValidPaymentCode` are exported for building
your own code input UI. Codes are 16 digits and may be displayed as `1234 5678 9012 3456`.

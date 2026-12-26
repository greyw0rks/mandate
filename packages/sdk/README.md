# @mandate/sdk

Typed TypeScript client and webhook signature verifier for the MANDATE payment network.

```ts
import { createMandateClient, verifyMandateWebhook } from "@mandate/sdk";

const mandate = createMandateClient({
  baseUrl: "https://your-mandate-host",
  apiKey: process.env.MANDATE_API_KEY!,
});

await mandate.listMandates();
await mandate.createCharge({
  mandateId: "mdt_...",
  merchantId: "reelrank",
  amount: 15,
  invoiceId: "inv_2026_12",
});

// Inside your webhook handler (rawBody must be the unparsed request body):
const verification = await verifyMandateWebhook({
  secret: process.env.MANDATE_WEBHOOK_SECRET!,
  header: request.headers.get("X-Mandate-Signature"),
  body: rawBody,
});
if (!verification.valid) return new Response("invalid signature", { status: 401 });
```

The package is shipped as TypeScript source from this repository (`packages/sdk`). It is not yet
published to the public npm registry; consume it from the repo or pack it locally with
`npm pack ./packages/sdk`.

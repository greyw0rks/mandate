# @mandate/agent

Delegated budget helper for AI agents paying merchants through MANDATE.

```ts
import { createMandateClient } from "@mandate/sdk";
import { provisionMandateAgent } from "@mandate/agent";

const client = createMandateClient({
  baseUrl: process.env.MANDATE_API_URL!,
  apiKey: process.env.MANDATE_API_KEY!,
});

const { agent } = await provisionMandateAgent(client, {
  name: "Dev agent",
  role: "engineering",
  description: "Purchases hosting within a 30 USDC monthly budget",
  monthlyBudget: 30,
  perTransaction: 10,
  approvalThreshold: 15,
  allowlist: ["reelrank"],
  categories: ["hosting"],
  expiresAt: "2027-01-01",
});

await agent.checkBudget(5); // advisory pre-flight; the contract is authoritative
const result = await agent.purchase({ amount: 5, merchantId: "reelrank", description: "Hosting" });
```

`purchase` returns the contract decision. `purchaseWithinBudget` adds a best-effort local
pre-check, but only the Soroban contract can approve or decline a spend.

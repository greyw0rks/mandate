"use client";

import { useState } from "react";
import {
  Bot,
  Braces,
  Check,
  Code2,
  Copy,
  Globe2,
  Webhook,
} from "lucide-react";

type TabId = "sdk" | "typescript" | "javascript" | "rest" | "webhooks" | "agent";

const TABS: {
  id: TabId;
  label: string;
  icon: React.ReactNode;
  filename: string;
  code: string;
}[] = [
  {
    id: "sdk",
    label: "SDK",
    icon: <Braces size={15} />,
    filename: "checkout-sdk.ts",
    code: `import { createMandateClient } from "@mandate/sdk";
import { createMandateCheckout } from "@mandate/checkout";

const client = createMandateClient({
  baseUrl: process.env.MANDATE_API_URL!,
  apiKey: process.env.MANDATE_API_KEY!
});

const checkout = createMandateCheckout(client, {
  merchantId: "reel"
});

// 1. Customer enters their 16-digit payment code
const started = await checkout.start({ code: "1234 5678 9012 3456" });

// 2. After customer approval on MANDATE-hosted checkout
const payment = await checkout.charge({
  mandateId: started.activation.mandate.id,
  invoiceId: "inv_2026_001",
  amount: 15
});

// { ok: true, status: "confirmed", charge: { ... } }`,
  },
  {
    id: "typescript",
    label: "TypeScript",
    icon: <Braces size={15} />,
    filename: "checkout.ts",
    code: `const payment = await fetch("https://your-mandate-host/api/v1/charges", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.MANDATE_API_KEY}\`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    mandateId: "mdt_278193",
    invoiceId: "inv_2026_001",
    amount: 20,
    merchantId: "reel"
  })
}).then((response) => response.json());

// { ok: true, status: "confirmed", charge: { ... } }`,
  },
  {
    id: "javascript",
    label: "JavaScript",
    icon: <Code2 size={15} />,
    filename: "checkout.js",
    code: `const response = await fetch("/api/v1/charges", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.MANDATE_API_KEY}\`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    mandateId: "mdt_278193",
    invoiceId: "inv_2026_001",
    amount: 20,
    merchantId: "reel"
  })
});

const payment = await response.json();
console.log(payment.charge?.txHash);`,
  },
  {
    id: "rest",
    label: "REST",
    icon: <Globe2 size={15} />,
    filename: "POST /v1/charges",
    code: `POST https://your-mandate-host/api/v1/charges
Authorization: Bearer mdt_live_••••••••
Content-Type: application/json

{
  "mandateId": "mdt_278193",
  "invoiceId": "inv_2026_001",
  "amount": 20,
  "merchantId": "reel"
}

// 200 OK
// { "ok": true, "status": "confirmed", "charge": { "id": "chg_8f2a", ... } }`,
  },
  {
    id: "webhooks",
    label: "Webhooks",
    icon: <Webhook size={15} />,
    filename: "charge.confirmed.json",
    code: `{
  "id": "evt_charge_01J9K2",
  "type": "charge.confirmed",
  "livemode": false,
  "data": {
    "chargeId": "chg_8f2a",
    "mandateId": "mdt_278193",
    "invoiceId": "inv_2026_001",
    "amount": "20.00",
    "asset": "USDC",
    "txHash": "9f2c7a4e...d81b"
  }
}`,
  },
  {
    id: "agent",
    label: "Agent API",
    icon: <Bot size={15} />,
    filename: "agent.ts",
    code: `const result = await fetch("/api/v1/agents/agt_kite_01/purchase", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.MANDATE_API_KEY}\`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    merchantId: "stack",
    amount: 5,
    description: "Developer hosting"
  })
}).then((response) => response.json());

// { ok: true, status: "confirmed", budgetRemainingAfter: 45 }`,
  },
];

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function highlightLine(line: string) {
  let html = escapeHtml(line);
  html = html.replace(/(".*?")/g, '<span class="tok-string">$1</span>');
  html = html.replace(
    /\b(import|from|const|await|new|return|export|type|interface|process|console)\b/g,
    '<span class="tok-keyword">$1</span>',
  );
    html = html.replace(/\b(fetch|json|charges|charge)\b/g, '<span class="tok-fn">$1</span>');
  html = html.replace(/(\/\/.*$)/g, '<span class="tok-comment">$1</span>');
  return html;
}

export function DeveloperCode() {
  const [tab, setTab] = useState<TabId>("typescript");
  const [copied, setCopied] = useState(false);
  const active = TABS.find((item) => item.id === tab) ?? TABS[0];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(active.code);
    } catch {
      // Clipboard may be unavailable in embedded previews.
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="developer-panel">
      <div className="dev-tabs" role="tablist" aria-label="Integration examples">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            data-active={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      <div className="dev-editor">
        <div className="dev-editor-bar">
          <span className="dev-file">
            <span className="dev-file-dot" />
            {active.filename}
          </span>
          <button type="button" className="dev-copy" onClick={copy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <pre className="dev-code" role="tabpanel" aria-label={`${active.label} example`}>
          {active.code.split("\n").map((line, index) => (
            <div className="dev-code-line" key={`${active.id}-${index}`}>
              <span className="dev-line-no">{String(index + 1).padStart(2, "0")}</span>
              <code dangerouslySetInnerHTML={{ __html: highlightLine(line) || " " }} />
            </div>
          ))}
        </pre>
      </div>
    </div>
  );
}

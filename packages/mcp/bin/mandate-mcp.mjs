#!/usr/bin/env node
import readline from "node:readline";

const API_URL = (process.env.MANDATE_API_URL ?? "").replace(/\/+$/, "");
const API_KEY = (process.env.MANDATE_API_KEY ?? "").trim();
const PROTOCOL_VERSION = "2024-11-05";

const TOOLS = [
  {
    name: "mandate_me",
    description: "Resolve the MANDATE API key identity, merchant scope and environment.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    request: () => ({ method: "GET", path: "/me" }),
  },
  {
    name: "mandate_list_mandates",
    description: "List payment mandates visible to the current API key.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    request: () => ({ method: "GET", path: "/mandates" }),
  },
  {
    name: "mandate_create_mandate",
    description: "Create a reusable payment mandate with amount, period and expiry limits.",
    inputSchema: {
      type: "object",
      properties: {
        merchantId: { type: "string" },
        type: { type: "string" },
        maxAmount: { type: "number" },
        exactAmount: { type: "number" },
        intervalDays: { type: "number" },
        intervalLabel: { type: "string" },
        expiresAt: { type: "string" },
        autoRenew: { type: "boolean" },
        description: { type: "string" },
      },
      required: ["merchantId", "type", "maxAmount", "intervalDays", "intervalLabel", "expiresAt", "autoRenew"],
      additionalProperties: true,
    },
    request: (args) => ({ method: "POST", path: "/mandates", body: args }),
  },
  {
    name: "mandate_get_mandate",
    description: "Retrieve one mandate and its current permissions.",
    inputSchema: {
      type: "object",
      properties: { mandateId: { type: "string" } },
      required: ["mandateId"],
      additionalProperties: false,
    },
    request: (args) => ({ method: "GET", path: `/mandates/${encodeURIComponent(String(args.mandateId ?? ""))}` }),
  },
  {
    name: "mandate_request_activation",
    description: "Request customer approval to bind a 16-digit payment code to this merchant.",
    inputSchema: {
      type: "object",
      properties: { code: { type: "string" }, merchantId: { type: "string" } },
      required: ["code"],
      additionalProperties: false,
    },
    request: (args) => ({ method: "POST", path: "/activations", body: args }),
  },
  {
    name: "mandate_create_charge",
    description: "Submit a charge against an active mandate. The contract enforces limits, duplicates and billing periods.",
    inputSchema: {
      type: "object",
      properties: {
        mandateId: { type: "string" },
        merchantId: { type: "string" },
        amount: { type: "number" },
        invoiceId: { type: "string" },
        description: { type: "string" },
      },
      required: ["mandateId", "merchantId", "amount"],
      additionalProperties: true,
    },
    request: (args) => ({ method: "POST", path: "/charges", body: args }),
  },
  {
    name: "mandate_get_agent_budget",
    description: "Read an agent's remaining delegated budget.",
    inputSchema: {
      type: "object",
      properties: { agentId: { type: "string" } },
      required: ["agentId"],
      additionalProperties: false,
    },
    request: (args) => ({ method: "GET", path: `/agents/${encodeURIComponent(String(args.agentId ?? ""))}/budget` }),
  },
  {
    name: "mandate_agent_purchase",
    description: "Ask a delegated agent to purchase from an allowlisted merchant within its budget.",
    inputSchema: {
      type: "object",
      properties: {
        agentId: { type: "string" },
        amount: { type: "number" },
        merchantId: { type: "string" },
        description: { type: "string" },
      },
      required: ["agentId", "amount"],
      additionalProperties: false,
    },
    request: (args) => ({
      method: "POST",
      path: `/agents/${encodeURIComponent(String(args.agentId ?? ""))}/purchase`,
      body: { amount: args.amount, merchantId: args.merchantId, description: args.description },
    }),
  },
  {
    name: "mandate_list_webhooks",
    description: "List registered signed webhook endpoints.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    request: () => ({ method: "GET", path: "/webhooks" }),
  },
  {
    name: "mandate_list_webhook_deliveries",
    description: "Inspect recent webhook delivery attempts and retry state.",
    inputSchema: {
      type: "object",
      properties: { limit: { type: "number" } },
      additionalProperties: false,
    },
    request: (args) => ({
      method: "GET",
      path: `/webhooks/deliveries?limit=${encodeURIComponent(String(args.limit ?? 20))}`,
    }),
  },
  {
    name: "mandate_settlement_automation",
    description: "Read automated settlement status and the last scheduled run.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    request: () => ({ method: "GET", path: "/settlements/automation" }),
  },
];

async function callApi(spec, args) {
  if (!API_URL) {
    return { error: "Set MANDATE_API_URL before starting the MCP server." };
  }
  const { method, path, body } = spec.request(args ?? {});
  const headers = { accept: "application/json" };
  if (API_KEY) headers.authorization = `Bearer ${API_KEY}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${API_URL}/api/v1${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }
  if (!response.ok) {
    return {
      error: payload?.error?.message ?? `MANDATE API responded with HTTP ${response.status}.`,
      status: response.status,
      payload,
    };
  }
  return { payload };
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

async function handleRequest(message) {
  const { id, method, params } = message;
  if (id === undefined) return; // notification

  if (method === "initialize") {
    const requested = params?.protocolVersion;
    send({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: typeof requested === "string" ? requested : PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: "mandate-mcp", version: "0.1.0" },
      },
    });
    return;
  }
  if (method === "ping") {
    send({ jsonrpc: "2.0", id, result: {} });
    return;
  }
  if (method === "tools/list") {
    send({
      jsonrpc: "2.0",
      id,
      result: {
        tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
      },
    });
    return;
  }
  if (method === "tools/call") {
    const tool = TOOLS.find((entry) => entry.name === params?.name);
    if (!tool) {
      send({ jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown tool: ${params?.name}` } });
      return;
    }
    try {
      const outcome = await callApi(tool, params?.arguments ?? {});
      if (outcome.error) {
        send({
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [{ type: "text", text: JSON.stringify(outcome, null, 2) }],
          },
        });
        return;
      }
      send({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(outcome.payload, null, 2) }],
        },
      });
    } catch (cause) {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          isError: true,
          content: [{ type: "text", text: cause instanceof Error ? cause.message : String(cause) }],
        },
      });
    }
    return;
  }
  send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let message;
  try {
    message = JSON.parse(trimmed);
  } catch {
    send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Invalid JSON" } });
    return;
  }
  void handleRequest(message);
});

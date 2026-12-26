#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const args = new Set(process.argv.slice(2));
const includeApiKeys = args.has("--include-keys");
const localOnly = args.has("--local");

function readEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  const values = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index <= 0) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

const env = {
  ...readEnvFile(path.join(root, ".env.local")),
  ...process.env,
};

if (localOnly) {
  const file =
    env.MANDATE_JOURNAL_FILE?.trim() || path.join(root, ".mandate-live-state.json");
  if (!fs.existsSync(file)) {
    console.log(JSON.stringify({ ok: true, storage: "file", cleared: false, file }, null, 2));
    process.exit(0);
  }
  const journal = JSON.parse(fs.readFileSync(file, "utf8"));
  if (includeApiKeys) {
    fs.rmSync(file, { force: true });
  } else {
    fs.writeFileSync(
      file,
      `${JSON.stringify(
        {
          version: 1,
          txHashes: {},
          vaultTransactions: [],
          agentActivity: [],
          pendingApprovals: [],
          declinedCharges: [],
          operations: [],
          webhooks: [],
          webhookDeliveries: [],
          apiKeys: Array.isArray(journal.apiKeys) ? journal.apiKeys : [],
        },
        null,
        2,
      )}\n`,
      { mode: 0o600 },
    );
  }
  console.log(
    JSON.stringify(
      {
        ok: true,
        storage: "file",
        cleared: true,
        file,
        preservedApiKeys: includeApiKeys ? 0 : (journal.apiKeys?.length ?? 0),
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

const baseUrl = (
  env.MANDATE_APP_URL?.trim() ||
  env.MANDATE_PUBLIC_URL?.trim() ||
  "http://localhost:3000"
).replace(/\/+$/, "");
const secret = env.MANDATE_MAINTENANCE_SECRET?.trim();
if (!secret) {
  console.error(
    "MANDATE_MAINTENANCE_SECRET is required for remote reset. Pass --local to reset only .mandate-live-state.json.",
  );
  process.exit(1);
}

const response = await fetch(`${baseUrl}/api/v1/maintenance/reset`, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-mandate-maintenance-secret": secret,
    "user-agent": "MANDATE-Reset/1.0",
  },
  body: JSON.stringify({ includeApiKeys }),
});
const payload = await response.json().catch(() => null);
if (!response.ok) {
  console.error(JSON.stringify({ ok: false, status: response.status, payload }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify(payload, null, 2));

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";

const root = process.cwd();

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
const url = env.CONVEX_URL || env.NEXT_PUBLIC_CONVEX_URL;
if (!url) {
  console.error("CONVEX_URL or NEXT_PUBLIC_CONVEX_URL is required.");
  process.exit(1);
}
const journalFile =
  env.MANDATE_JOURNAL_FILE?.trim() || path.join(root, ".mandate-live-state.json");
if (!fs.existsSync(journalFile)) {
  console.error(`No journal file at ${journalFile}. Nothing to migrate.`);
  process.exit(1);
}
const journal = JSON.parse(fs.readFileSync(journalFile, "utf8"));
const client = new ConvexHttpClient(url);
await client.mutation(api.journal.replace, { journal });
const stored = await client.query(api.journal.get, {});
if (!stored) {
  console.error("Convex journal was not written.");
  process.exit(1);
}
console.log(
  JSON.stringify(
    {
      deployment: url,
      txHashes: Object.keys(stored.txHashes ?? {}).length,
      vaultTransactions: stored.vaultTransactions?.length ?? 0,
      agentActivity: stored.agentActivity?.length ?? 0,
      pendingApprovals: stored.pendingApprovals?.length ?? 0,
      declinedCharges: stored.declinedCharges?.length ?? 0,
      operations: stored.operations?.length ?? 0,
      webhooks: stored.webhooks?.length ?? 0,
      webhookDeliveries: stored.webhookDeliveries?.length ?? 0,
    },
    null,
    2,
  ),
);

import { createHash, randomBytes } from "node:crypto";

export function hashApiKey(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateApiKey() {
  const id = `key_${randomBytes(8).toString("hex")}`;
  const key = `mdt_live_${randomBytes(24).toString("base64url")}`;
  return {
    id,
    key,
    secretHash: hashApiKey(key),
    keyHint: `${key.slice(0, 12)}…${key.slice(-4)}`,
  };
}

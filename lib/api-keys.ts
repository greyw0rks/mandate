import { ApiError } from "./stellar/api-error";
import {
  API_SCOPES,
  listEnvironmentApiKeySummaries,
  MERCHANT_DEFAULT_SCOPES,
  uniqueScopes,
} from "./api-auth";
import { generateApiKey } from "./api-key-crypto";
import {
  insertStoredApiKey,
  listStoredApiKeyMetadata,
  revokeStoredApiKey,
  type StoredApiKeyMetadata,
} from "./stellar/journal";
import type { ApiKeySummary } from "./types";

const MERCHANT_IDS = new Set(["reel", "quill", "stack"]);

function storedSummary(key: StoredApiKeyMetadata): ApiKeySummary {
  return {
    id: key.id,
    merchantId: key.merchantId,
    label: key.label,
    scopes: key.scopes,
    keyHint: key.keyHint,
    active: key.active,
    createdAt: key.createdAt,
    createdBy: key.createdBy,
    ...(key.revokedAt ? { revokedAt: key.revokedAt } : {}),
    source: "console",
    revocable: true,
  };
}

export async function listApiKeys(): Promise<ApiKeySummary[]> {
  const stored = await listStoredApiKeyMetadata();
  return [...stored.map(storedSummary), ...listEnvironmentApiKeySummaries()];
}

export async function createApiKey(input: {
  merchantId?: string;
  label?: string;
  scopes?: unknown;
  createdBy: string;
}) {
  const merchantId = (input.merchantId ?? "").trim();
  if (!MERCHANT_IDS.has(merchantId)) {
    throw new ApiError(
      400,
      "invalid_merchant",
      `merchantId must be one of: ${[...MERCHANT_IDS].join(", ")}.`,
    );
  }
  const label = (input.label ?? "").trim() || `${merchantId} integration key`;
  const scopes =
    input.scopes === undefined
      ? [...MERCHANT_DEFAULT_SCOPES]
      : uniqueScopes(input.scopes);
  if (input.scopes !== undefined && scopes.length === 0) {
    throw new ApiError(
      400,
      "invalid_scopes",
      `scopes must include at least one of: ${API_SCOPES.join(", ")}.`,
    );
  }
  const generated = generateApiKey();
  const record = {
    id: generated.id,
    merchantId,
    label,
    scopes,
    secretHash: generated.secretHash,
    keyHint: generated.keyHint,
    active: true,
    createdAt: new Date().toISOString(),
    createdBy: input.createdBy,
  };
  await insertStoredApiKey(record);
  return {
    key: generated.key,
    summary: storedSummary(record),
  };
}

export async function revokeApiKey(keyId: string): Promise<ApiKeySummary> {
  if (keyId.startsWith("env_")) {
    throw new ApiError(
      409,
      "environment_key",
      "Environment-provisioned keys must be removed from MANDATE_API_KEYS on the server.",
    );
  }
  const revoked = await revokeStoredApiKey(keyId);
  if (!revoked) {
    throw new ApiError(404, "not_found", "No API key matches this identifier.");
  }
  return storedSummary(revoked);
}

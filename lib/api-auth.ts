import { timingSafeEqual } from "node:crypto";
import { ApiError } from "./stellar/api-error";
import { hashApiKey } from "./api-key-crypto";
import {
  findStoredApiKeyByHash,
  type StoredApiKeyMetadata,
} from "./stellar/journal";
import type { ApiKeySummary } from "./types";

export const API_SCOPES = [
  "charges:write",
  "charges:read",
  "mandates:read",
  "mandates:write",
  "activations:write",
  "settlements:read",
  "settlements:write",
  "webhooks:read",
  "webhooks:write",
  "agents:read",
  "agents:write",
] as const;

export type ApiScope = (typeof API_SCOPES)[number];

export const MERCHANT_DEFAULT_SCOPES: ApiScope[] = [
  "charges:write",
  "charges:read",
  "mandates:read",
  "activations:write",
  "settlements:read",
  "settlements:write",
  "webhooks:read",
  "webhooks:write",
];

export interface MerchantIdentity {
  kind: "api_key" | "operator";
  merchantId: string | null;
  label: string;
  scopes: string[];
  keyHint: string | null;
}

export interface StoredApiKey {
  key: string;
  merchantId: string;
  label: string;
  scopes: string[];
}

export function uniqueScopes(scopes: unknown): string[] {
  if (!Array.isArray(scopes)) return [...MERCHANT_DEFAULT_SCOPES];
  const allowed = new Set<string>(API_SCOPES);
  const cleaned = scopes
    .filter((scope): scope is string => typeof scope === "string")
    .map((scope) => scope.trim())
    .filter((scope) => allowed.has(scope));
  return [...new Set(cleaned)];
}

function parseKeyList(raw: string): StoredApiKey[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as Array<Record<string, unknown>>;
      if (Array.isArray(parsed)) {
        return parsed
          .filter((entry) => typeof entry.key === "string" && entry.key.length > 0)
          .map((entry) => ({
            key: String(entry.key),
            merchantId:
              typeof entry.merchantId === "string" && entry.merchantId
                ? entry.merchantId
                : "reel",
            label:
              typeof entry.label === "string" && entry.label
                ? entry.label
                : String(entry.merchantId ?? "reel"),
            scopes: uniqueScopes(entry.scopes),
          }));
      }
    } catch {
      // Fall through to the compact key:merchant:scopes format.
    }
  }
  // Compact format: key:merchantId:scope1|scope2;key2:merchantId2:scope3
  // Scopes contain colons, so only the first two separators are significant.
  const records: StoredApiKey[] = [];
  for (const chunk of trimmed.split(";")) {
    const trimmedChunk = chunk.trim();
    if (!trimmedChunk) continue;
    const first = trimmedChunk.indexOf(":");
    const key = first === -1 ? trimmedChunk : trimmedChunk.slice(0, first);
    const rest = first === -1 ? "" : trimmedChunk.slice(first + 1);
    const second = rest.indexOf(":");
    const merchant = (second === -1 ? rest : rest.slice(0, second)).trim() || "reel";
    const scopeList = second === -1 ? "" : rest.slice(second + 1);
    if (!key) continue;
    const scopes = scopeList
      ? uniqueScopes(scopeList.split("|").map((scope) => scope.trim()))
      : [...MERCHANT_DEFAULT_SCOPES];
    records.push({ key: key.trim(), merchantId: merchant, label: merchant, scopes });
  }
  return records;
}

export function loadApiKeys(): StoredApiKey[] {
  const list = parseKeyList(process.env.MANDATE_API_KEYS ?? "");
  if (list.length > 0) return list;
  const single = process.env.MANDATE_API_KEY?.trim();
  if (!single) return [];
  const merchantId = process.env.MANDATE_API_MERCHANT?.trim() || "reel";
  return [
    {
      key: single,
      merchantId,
      label: process.env.MANDATE_API_LABEL?.trim() || `${merchantId} integration key`,
      scopes: [...MERCHANT_DEFAULT_SCOPES],
    },
  ];
}

function constantTimeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function isSameOriginRequest(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "same-origin") return true;
  const host = request.headers.get("host");
  if (!host) return false;
  for (const header of ["origin", "referer"]) {
    const value = request.headers.get(header);
    if (!value) continue;
    try {
      if (new URL(value).host === host) return true;
    } catch {
      // Ignore malformed headers.
    }
  }
  return false;
}

export function hasScope(identity: MerchantIdentity, scope: string): boolean {
  return identity.kind === "operator" || identity.scopes.includes(scope);
}

/**
 * Resolve the caller identity for an API route.
 *
 * - `Authorization: Bearer <key>` is verified against MANDATE_API_KEYS / MANDATE_API_KEY.
 * - Same-origin browser requests without a key act as the bundled demo operator
 *   (the dashboard signs with testnet actor keys held by the server).
 * - All other unauthenticated calls are rejected with 401.
 */
export async function authorizeMerchant(
  request: Request,
  scope?: string,
): Promise<MerchantIdentity> {
  const token = bearerToken(request);
  if (token) {
    const keys = loadApiKeys();
    let record = keys.find((entry) => constantTimeEquals(entry.key, token));
    if (!record) {
      let stored: StoredApiKeyMetadata | null;
      try {
        stored = await findStoredApiKeyByHash(hashApiKey(token));
      } catch {
        throw new ApiError(
          503,
          "auth_unavailable",
          "API key verification is temporarily unavailable.",
        );
      }
      if (stored?.active) {
        record = {
          key: token,
          merchantId: stored.merchantId,
          label: stored.label,
          scopes: stored.scopes,
        };
      }
    }
    if (!record) {
      throw new ApiError(401, "invalid_api_key", "The supplied API key is not recognized.");
    }
    const identity: MerchantIdentity = {
      kind: "api_key",
      merchantId: record.merchantId,
      label: record.label,
      scopes: record.scopes,
      keyHint: `${record.key.slice(0, 11)}…${record.key.slice(-4)}`,
    };
    if (scope && !identity.scopes.includes(scope)) {
      throw new ApiError(
        403,
        "insufficient_scope",
        `This API key is missing the ${scope} scope.`,
      );
    }
    return identity;
  }

  const requireKey = process.env.MANDATE_REQUIRE_API_KEY === "true";
  if (!requireKey && isSameOriginRequest(request)) {
    const identity: MerchantIdentity = {
      kind: "operator",
      merchantId: null,
      label: "Demo operator (same-origin dashboard)",
      scopes: [...API_SCOPES],
      keyHint: null,
    };
    return identity;
  }

  throw new ApiError(
    401,
    "unauthorized",
    "Missing API key. Send Authorization: Bearer <key>.",
  );
}

export function assertMerchantAccess(identity: MerchantIdentity, merchantId: string) {
  if (identity.kind === "operator" || !identity.merchantId) return;
  if (identity.merchantId !== merchantId) {
    throw new ApiError(
      403,
      "merchant_mismatch",
      `This API key belongs to ${identity.merchantId}, not ${merchantId}.`,
    );
  }
}

/**
 * Restrict a route to the same-origin operator session. Merchant API keys are
 * intentionally excluded from customer-side actions such as vault withdrawals
 * and multi-merchant settlement batching.
 */
export async function authorizeOperator(request: Request): Promise<MerchantIdentity> {
  const identity = await authorizeMerchant(request);
  if (identity.kind !== "operator") {
    throw new ApiError(
      403,
      "operator_only",
      "This endpoint is restricted to the same-origin operator session.",
    );
  }
  return identity;
}

export function listEnvironmentApiKeySummaries(): ApiKeySummary[] {
  return loadApiKeys().map((record, index) => ({
    id: `env_${index + 1}`,
    merchantId: record.merchantId,
    label: record.label,
    scopes: record.scopes,
    keyHint: `${record.key.slice(0, 11)}…${record.key.slice(-4)}`,
    active: true,
    createdAt: null,
    createdBy: "environment",
    source: "environment",
    revocable: false,
  }));
}

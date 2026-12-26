"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  Globe2,
  KeyRound,
  Network,
  Plus,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  Webhook,
  XCircle,
  Trash2,
} from "lucide-react";
import { AppShell, DEVELOPER_NAV } from "./AppShell";
import { DeveloperCode } from "./DeveloperCode";
import { useMandate } from "@/lib/store";
import { dateTime, money, shortHash } from "@/lib/format";
import type {
  ApiKeySummary,
  ChargeResult,
  WebhookDelivery,
  WebhookEndpoint,
} from "@/lib/types";

const ENDPOINTS = [
  ["GET", "/api/v1/me", "Resolve key identity and scopes", "any"],
  ["POST", "/api/v1/mandates", "Create a payment mandate", "mandates:write"],
  ["GET", "/api/v1/mandates/:id", "Retrieve mandate permissions", "mandates:read"],
  ["PATCH", "/api/v1/mandates/:id", "Update mandate limits or expiry", "mandates:write"],
  ["POST", "/api/v1/activations", "Request merchant binding", "activations:write"],
  ["POST", "/api/v1/activations/:id/approve", "Customer approves binding", "customer"],
  ["POST", "/api/v1/charges", "Submit an authorized payment", "charges:write"],
  ["GET", "/api/v1/charges/:id", "Retrieve a payment result", "charges:read"],
  ["POST", "/api/v1/mandates/:id/pause", "Pause future collection", "mandates:write"],
  ["POST", "/api/v1/mandates/:id/resume", "Resume paused collection", "mandates:write"],
  ["POST", "/api/v1/mandates/:id/revoke", "Revoke authorization", "mandates:write"],
  ["GET", "/api/v1/settlements", "List merchant payouts", "settlements:read"],
  ["POST", "/api/v1/settlements/claim", "Claim merchant funds", "settlements:write"],
  ["POST", "/api/v1/settlements/batch", "Settle multiple merchants", "operator"],
  ["POST", "/api/v1/agents", "Register a delegated agent", "agents:write"],
  ["GET", "/api/v1/agents/:id/budget", "Retrieve agent budget", "agents:read"],
  ["POST", "/api/v1/agents/:id/purchase", "Submit an agent purchase", "agents:write"],
  ["GET", "/api/v1/webhooks", "List webhook endpoints", "webhooks:read"],
  ["POST", "/api/v1/webhooks", "Register a signed endpoint", "webhooks:write"],
  ["DELETE", "/api/v1/webhooks/:id", "Remove a webhook endpoint", "webhooks:write"],
  ["POST", "/api/v1/webhooks/:id/test", "Deliver a signed test event", "webhooks:write"],
  ["GET", "/api/v1/webhooks/deliveries", "Inspect webhook deliveries", "webhooks:read"],
  ["POST", "/api/v1/webhooks/deliveries/:id/retry", "Re-queue a failed delivery", "webhooks:write"],
  ["GET", "/api/v1/keys", "List managed API keys", "operator"],
  ["POST", "/api/v1/keys", "Create a scoped API key", "operator"],
  ["DELETE", "/api/v1/keys/:id", "Revoke a managed API key", "operator"],
  ["GET", "/api/v1/settlements/automation", "Read automated settlement status", "settlements:read"],
  ["POST", "/api/v1/vault", "Deposit or withdraw customer funds", "operator"],
];

const WEBHOOK_EVENTS = [
  "mandate.created",
  "mandate.activation_requested",
  "mandate.activated",
  "mandate.updated",
  "mandate.paused",
  "mandate.resumed",
  "mandate.revoked",
  "charge.confirmed",
  "charge.declined",
  "settlement.completed",
  "agent.budget_exceeded",
  "webhook.test",
];

const API_SCOPES = [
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
];

const MERCHANT_DEFAULT_SCOPES = [
  "charges:write",
  "charges:read",
  "mandates:read",
  "activations:write",
  "settlements:read",
  "settlements:write",
  "webhooks:read",
  "webhooks:write",
];

const PACKAGES = [
  { name: "charges:write", copy: "Create payments against an active mandate, idempotent by invoiceId.", icon: <Terminal size={18} /> },
  { name: "mandates:read", copy: "Inspect mandate permissions, remaining caps and status.", icon: <Globe2 size={18} /> },
  { name: "activations:write", copy: "Request customer approval for a pending payment code.", icon: <Code2 size={18} /> },
  { name: "webhooks:write", copy: "Register signed HTTPS endpoints and send test events.", icon: <Network size={18} /> },
  { name: "agents:write", copy: "Register agents, submit purchases and manage approvals.", icon: <Sparkles size={18} /> },
];

interface IdentityResponse {
  ok?: boolean;
  account?: {
    type: string;
    merchantId: string | null;
    label: string;
    scopes: string[];
    keyHint?: string | null;
  };
}

function codeBlock(value: string) {
  return value;
}

export function DeveloperClient() {
  const { state, submitCharge, mode, chain } = useMandate();
  const live = mode === "live";
  const customerAddress = chain?.customerAddress ?? "";
  const customerShort = customerAddress
    ? `${customerAddress.slice(0, 4)}…${customerAddress.slice(-4)}`
    : "live";
  const [identity, setIdentity] = useState<IdentityResponse["account"] | null>(null);
  const [identityError, setIdentityError] = useState("");
  const [signingPayload, setSigningPayload] = useState("${timestamp}.${rawBody}");
  const [webhookEndpoints, setWebhookEndpoints] = useState<WebhookEndpoint[]>([]);
  const [webhookDeliveries, setWebhookDeliveries] = useState<WebhookDelivery[]>([]);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [webhookBusy, setWebhookBusy] = useState(false);
  const [webhookError, setWebhookError] = useState("");
  const [webhookNotice, setWebhookNotice] = useState("");
  const [testResult, setTestResult] = useState<ChargeResult | null>(null);
  const [runningTest, setRunningTest] = useState(false);
  const [apiKeys, setApiKeys] = useState<ApiKeySummary[]>([]);
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyError, setKeyError] = useState("");
  const [keyNotice, setKeyNotice] = useState("");
  const [newKeySecret, setNewKeySecret] = useState("");
  const [newKeyMerchant, setNewKeyMerchant] = useState("reel");
  const [newKeyLabel, setNewKeyLabel] = useState("");
  const [newKeyScopes, setNewKeyScopes] = useState<string[]>([...MERCHANT_DEFAULT_SCOPES]);

  const keyHint = identity?.keyHint ?? (identity?.type === "operator" ? "same-origin operator session" : "No active key");

  const recentChargeRequests = useMemo(
    () =>
      state.charges.slice(0, 8).map((charge) => ({
        id: charge.id,
        path: "/api/v1/charges",
        status: charge.status === "confirmed" ? 201 : 422,
        source: charge.source,
        at: charge.createdAt,
      })),
    [state.charges],
  );

  const runTestPayment = async () => {
    setRunningTest(true);
    try {
      const live =
        state.mandates.find(
          (mandate) => mandate.merchantId === "reel" && mandate.status === "active" && !mandate.agentId,
        ) ?? state.mandates.find((mandate) => mandate.status === "active" && !mandate.agentId);
      if (!live) {
        setTestResult({
          ok: false,
          status: "declined",
          code: "invalid",
          title: "No active mandate",
          reason: "Create and activate an authorization before submitting a test payment.",
          balanceAfter: state.vault.available,
          merchantBalanceAfter: 0,
        });
        return;
      }
      const result = await submitCharge({
        mandateId: live.id,
        merchantId: live.merchantId,
        amount: live.exactAmount ?? Math.min(20, live.maxAmount),
        invoiceId: `inv_${mode}_${Date.now().toString(36)}`,
        source: "playground",
        description: "Developer platform test payment",
      });
      setTestResult(result);
    } catch (error) {
      setTestResult({
        ok: false,
        status: "declined",
        code: "invalid",
        title: "Request failed",
        reason: error instanceof Error ? error.message : "The test payment could not be submitted.",
        balanceAfter: state.vault.available,
        merchantBalanceAfter: 0,
      });
    } finally {
      setRunningTest(false);
    }
  };

  const refreshWebhooks = useCallback(async () => {
    try {
      const [meResponse, endpointResponse, deliveryResponse, keyResponse] = await Promise.all([
        fetch("/api/v1/me", { cache: "no-store" }),
        fetch("/api/v1/webhooks", { cache: "no-store" }),
        fetch("/api/v1/webhooks/deliveries?limit=20", { cache: "no-store" }),
        fetch("/api/v1/keys", { cache: "no-store" }),
      ]);
      if (meResponse.ok) {
        const payload = (await meResponse.json()) as IdentityResponse & {
          webhookSigning?: { payload?: string };
        };
        setIdentity(payload.account ?? null);
        if (payload.webhookSigning?.payload) setSigningPayload(payload.webhookSigning.payload);
        setIdentityError("");
      } else {
        setIdentityError("No API key session found. Create a managed key below or send a configured Bearer key.");
      }
      if (endpointResponse.ok) {
        const payload = (await endpointResponse.json()) as { endpoints?: WebhookEndpoint[] };
        setWebhookEndpoints(payload.endpoints ?? []);
      }
      if (deliveryResponse.ok) {
        const payload = (await deliveryResponse.json()) as { deliveries?: WebhookDelivery[] };
        setWebhookDeliveries(payload.deliveries ?? []);
      }
      if (keyResponse.ok) {
        const payload = (await keyResponse.json()) as { keys?: ApiKeySummary[] };
        setApiKeys(payload.keys ?? []);
      }
    } catch {
      // The developer console stays usable when the API is unreachable.
      setIdentityError("The integration API is unreachable.");
    }
  }, []);

  useEffect(() => {
    void refreshWebhooks();
  }, [refreshWebhooks]);

  const saveWebhookEndpoint = async () => {
    setWebhookBusy(true);
    setWebhookError("");
    setWebhookNotice("");
    try {
      const response = await fetch("/api/v1/webhooks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: webhookUrl, events: WEBHOOK_EVENTS }),
      });
      const payload = (await response.json()) as {
        endpoint?: WebhookEndpoint;
        secret?: string;
        error?: { message?: string };
      };
      if (!response.ok || !payload.endpoint) {
        throw new Error(payload.error?.message ?? "The endpoint could not be registered.");
      }
      setWebhookSecret(payload.secret ?? "");
      setWebhookNotice(`Endpoint ${payload.endpoint.id} registered. Copy the signing secret now.`);
      await refreshWebhooks();
    } catch (error) {
      setWebhookError(error instanceof Error ? error.message : "The endpoint could not be registered.");
    } finally {
      setWebhookBusy(false);
    }
  };

  const sendTestWebhook = async (id: string) => {
    setWebhookBusy(true);
    setWebhookError("");
    setWebhookNotice("");
    try {
      const response = await fetch(`/api/v1/webhooks/${id}/test`, { method: "POST" });
      const payload = (await response.json()) as {
        delivery?: WebhookDelivery;
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(payload.error?.message ?? "The test delivery failed.");
      }
      setWebhookNotice(
        payload.delivery?.status === "delivered"
          ? "Signed test event delivered."
          : payload.delivery?.status === "pending"
            ? "Test event queued for delivery. Retries are automatic."
            : `Test delivery failed: ${payload.delivery?.error ?? "no response"}.`,
      );
      await refreshWebhooks();
    } catch (error) {
      setWebhookError(error instanceof Error ? error.message : "The test delivery failed.");
    } finally {
      setWebhookBusy(false);
    }
  };

  const retryDelivery = async (id: string) => {
    setWebhookBusy(true);
    setWebhookError("");
    try {
      const response = await fetch(`/api/v1/webhooks/deliveries/${id}/retry`, {
        method: "POST",
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        throw new Error(payload.error?.message ?? "The delivery could not be retried.");
      }
      setWebhookNotice("Delivery re-queued for another attempt.");
      await refreshWebhooks();
    } catch (error) {
      setWebhookError(error instanceof Error ? error.message : "The delivery could not be retried.");
    } finally {
      setWebhookBusy(false);
    }
  };

  const createManagedKey = async () => {
    setKeyBusy(true);
    setKeyError("");
    setKeyNotice("");
    setNewKeySecret("");
    try {
      const response = await fetch("/api/v1/keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          merchantId: newKeyMerchant,
          label: newKeyLabel,
          scopes: newKeyScopes,
        }),
      });
      const payload = (await response.json()) as {
        key?: string;
        apiKey?: ApiKeySummary;
        error?: { message?: string };
      };
      if (!response.ok || !payload.key || !payload.apiKey) {
        throw new Error(payload.error?.message ?? "The API key could not be created.");
      }
      setNewKeySecret(payload.key);
      setKeyNotice(`Key ${payload.apiKey.id} created. Copy the secret now; it is stored hashed.`);
      setNewKeyLabel("");
      await refreshWebhooks();
    } catch (error) {
      setKeyError(error instanceof Error ? error.message : "The API key could not be created.");
    } finally {
      setKeyBusy(false);
    }
  };

  const revokeManagedKey = async (id: string) => {
    setKeyBusy(true);
    setKeyError("");
    setKeyNotice("");
    try {
      const response = await fetch(`/api/v1/keys/${id}`, { method: "DELETE" });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        throw new Error(payload.error?.message ?? "The API key could not be revoked.");
      }
      setKeyNotice(`Key ${id} revoked.`);
      await refreshWebhooks();
    } catch (error) {
      setKeyError(error instanceof Error ? error.message : "The API key could not be revoked.");
    } finally {
      setKeyBusy(false);
    }
  };

  return (
    <AppShell
      navItems={DEVELOPER_NAV}
      profileName="ReelRank Engineering"
      profileMeta={live ? `${customerShort} · Live testnet` : "Sandbox key · Testnet"}
    >
      <section className="page-head developer-head">
        <div>
          <span className="page-kicker"><i className="online-dot" /> Developer platform · {live ? "Live testnet" : "Sandbox"}</span>
          <h1>Add MANDATE to your checkout.</h1>
          <p>
            Generate scoped credentials, accept payment codes, request customer-approved activation
            and submit charges that the authorization boundary validates before funds move.
          </p>
        </div>
        <div className="page-head-actions">
          <Link href="/docs" className="btn btn-dark-ghost">
            Documentation <ExternalLink size={14} />
          </Link>
          <Link href="/checkout/reel" className="btn btn-lime">
            <Play size={15} /> {live ? "Open live checkout" : "Open sandbox"}
          </Link>
        </div>
      </section>

      <section className="developer-overview-grid">
        <div className="developer-overview-copy">
          <span className="panel-eyebrow"><Code2 size={14} /> Quick start</span>
          <h2>One authorization model. Three surfaces.</h2>
          <p>
            Checkout, recurring billing and agent purchasing all call the same mandate and charge
            endpoints. {live ? "Charges and settlements are signed and broadcast to Stellar testnet." : "Start in sandbox, subscribe to webhooks, then switch the key prefix when your testnet contract integration is live."}
          </p>
          <div className="developer-overview-points">
            <span><Check size={14} /> Idempotent invoice submission</span>
            <span><Check size={14} /> Signed webhook deliveries</span>
            <span><Check size={14} /> Scoped API keys</span>
          </div>
        </div>
        <div className="developer-overview-code">
          <DeveloperCode />
        </div>
      </section>

      <section className="developer-metrics">
        <div>
          <span>Merchant ID</span>
          <strong>{identity?.merchantId ?? (identity?.type === "operator" ? "operator" : "—")}</strong>
          <small>{identity ? "Verified identity" : "No API key session"}</small>
        </div>
        <div><span>Environment</span><strong>{live ? "Live testnet" : "Sandbox"}</strong><small>{live ? chain?.contractId ?? "Soroban contract" : "Local demo ledger"}</small></div>
        <div><span>Webhook deliveries</span><strong>{webhookDeliveries.length}</strong><small>Signed server-side deliveries</small></div>
        <div><span>Recorded charges</span><strong>{state.charges.length}</strong><small>From the current ledger</small></div>
      </section>

      <section className="developer-grid" id="keys">
        <article className="dev-keys-panel">
          <div className="explorer-panel-head">
            <div>
              <span className="panel-eyebrow"><KeyRound size={14} /> Integration credentials</span>
              <h2>API keys &amp; permissions</h2>
            </div>
            <span className="soft-chip"><ShieldCheck size={14} /> Server-side keys</span>
          </div>

          <div className="dev-key-card">
            <div className="dev-key-card-head">
              <div>
                <span>Active caller</span>
                <code>{keyHint}</code>
              </div>
              <span className={`status-pill status-pill--${identity ? "active" : "pending"}`}>
                <span className="status-dot" /> {identity ? "Authorized" : "Not found"}
              </span>
            </div>
            <div className="dev-key-actions">
              <span className="dev-key-meta">
                {identity
                  ? `${identity.type === "operator" ? "Operator session" : "API key"} · merchant ${identity.merchantId ?? "all"} · ${identity.label}`
                  : "Create a managed key below or add one to MANDATE_API_KEYS, then send Authorization: Bearer <key>."}
              </span>
            </div>
          </div>
          {identityError && <p className="dev-key-error" role="status">{identityError}</p>}

          <div className="dev-permissions">
            <div className="dev-permissions-head">
              <strong>Scopes on this caller</strong>
              <small>Configured per env key or managed key record.</small>
            </div>
            <div className="dev-permission-grid">
              {(identity?.scopes ?? []).map((scope) => (
                <div key={scope} className="toggle-row toggle-row--compact">
                  <span>
                    <code>{scope}</code>
                    <small>{scope.endsWith("write") ? "Create or change resources" : "Read-only access"}</small>
                  </span>
                  <Check size={14} />
                </div>
              ))}
              {!identity && (
                <p className="dev-key-empty">
                  No scopes loaded. The dashboard browses as the demo operator; external integrations
                  authenticate with a managed key or an environment key.
                </p>
              )}
            </div>
          </div>

          <div className="dev-keys-manager">
            <div className="dev-permissions-head">
              <strong>Keys on this deployment</strong>
              <small>Managed secrets are stored hashed in Convex; environment keys stay read-only here.</small>
            </div>
            {apiKeys.length > 0 && (
              <div className="dev-keys-list">
                {apiKeys.map((key) => (
                  <div key={key.id} className="dev-keys-row">
                    <div>
                      <strong>{key.label}</strong>
                      <small>
                        {key.merchantId} · {key.keyHint} · {key.source === "environment" ? "MANDATE_API_KEYS" : key.createdBy}
                      </small>
                    </div>
                    <span className={`status-pill status-pill--${key.active ? "active" : "pending"}`}>
                      <span className="status-dot" /> {key.active ? "Active" : "Revoked"}
                    </span>
                    {key.revocable && key.active ? (
                      <button
                        type="button"
                        className="btn btn-dark-ghost btn-small"
                        disabled={keyBusy}
                        onClick={() => void revokeManagedKey(key.id)}
                      >
                        <Trash2 size={12} /> Revoke
                      </button>
                    ) : (
                      <span className="dev-keys-lock">
                        {key.revocable ? "Inactive" : "Env key"}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
            {apiKeys.length === 0 && (
              <p className="dev-key-empty">No keys listed yet. Create one below or configure MANDATE_API_KEYS.</p>
            )}

            <div className="dev-key-create">
              <div className="dev-key-create-row">
                <label>
                  <span>Merchant ID</span>
                  <select
                    value={newKeyMerchant}
                    onChange={(event) => setNewKeyMerchant(event.target.value)}
                  >
                    <option value="reel">reel</option>
                    <option value="quill">quill</option>
                    <option value="stack">stack</option>
                  </select>
                </label>
                <label>
                  <span>Label</span>
                  <input
                    value={newKeyLabel}
                    placeholder="ReelRank production billing"
                    onChange={(event) => setNewKeyLabel(event.target.value)}
                  />
                </label>
              </div>
              <div className="dev-scope-picker">
                {API_SCOPES.map((scope) => (
                  <label key={scope} className="dev-scope-option">
                    <input
                      type="checkbox"
                      checked={newKeyScopes.includes(scope)}
                      onChange={(event) =>
                        setNewKeyScopes((current) =>
                          event.target.checked
                            ? [...current, scope]
                            : current.filter((item) => item !== scope),
                        )
                      }
                    />
                    <code>{scope}</code>
                  </label>
                ))}
              </div>
              <div className="dev-key-create-actions">
                <button
                  type="button"
                  className="btn btn-lime btn-small"
                  disabled={keyBusy || newKeyScopes.length === 0}
                  onClick={() => void createManagedKey()}
                >
                  <Plus size={13} /> {keyBusy ? "Working…" : "Create key"}
                </button>
                <small>Secrets are shown once and stored as SHA-256 hashes.</small>
              </div>
              {newKeySecret && (
                <div className="dev-key-reveal" role="status">
                  <span>New API key — copy it now</span>
                  <code>{newKeySecret}</code>
                </div>
              )}
              {(keyError || keyNotice) && (
                <p className="dev-key-error" role="status">{keyError || keyNotice}</p>
              )}
            </div>
          </div>
        </article>

        <aside className="dev-test-panel">
          <div className="explorer-panel-head">
            <div>
              <span className="panel-eyebrow"><Sparkles size={14} /> Test payment generator</span>
              <h2>{live ? "Submit a live test charge" : "Submit a sandbox charge"}</h2>
            </div>
          </div>
          <p>
            Submits a test charge against an active mandate using a fresh invoice ID. The
            authorization boundary applies the same duplicate, limit, period and balance checks as
            checkout before any USDC moves.
          </p>
          <button type="button" className="btn btn-lime" onClick={runTestPayment} disabled={runningTest}>
            {runningTest ? <RefreshCw size={16} className="spin" /> : <Send size={16} />}
            {runningTest ? "Submitting charge…" : "POST /api/v1/charges"}
          </button>
          {testResult && (
            <div className={`dev-test-result dev-test-result--${testResult.ok ? "approved" : "declined"}`} role="status">
              <span>{testResult.ok ? <CheckCircle2 size={20} /> : <XCircle size={20} />}</span>
              <div>
                <strong>{testResult.title}</strong>
                <p>{testResult.reason}</p>
                <div>
                  <code>status {testResult.ok ? "201" : "422"}</code>
                  <span>Vault {money(testResult.balanceAfter, 2)} USDC</span>
                </div>
              </div>
            </div>
          )}
          <div className="dev-test-note">
            <ShieldCheck size={14} /> {live ? "This request is signed by the configured testnet merchant account and broadcast to Stellar testnet, returning a real transaction hash." : "The sandbox writes to this browser's demonstration ledger and never signs a real Stellar transaction."}
          </div>
        </aside>
      </section>

      <section className="developer-endpoints-panel">
        <div className="explorer-panel-head">
          <div>
            <span className="panel-eyebrow"><Globe2 size={14} /> Core API</span>
            <h2>Endpoints</h2>
            <p>Base path for this deployment: <code>/api/v1</code></p>
          </div>
          <Link href="/docs#api" className="btn btn-dark-ghost btn-small">
            API reference <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="explorer-table-wrap">
          <table className="explorer-table dev-endpoints-table">
            <thead>
              <tr>
                <th>Method</th>
                <th>Endpoint</th>
                <th>Purpose</th>
                <th>Scope</th>
              </tr>
            </thead>
            <tbody>
              {ENDPOINTS.map(([method, path, purpose, scope]) => (
                <tr key={path}>
                  <td><span className={`dev-method-badge dev-method-badge--${method.toLowerCase()}`}>{method}</span></td>
                  <td><code>{path}</code></td>
                  <td>{purpose}</td>
                  <td><code>{scope}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="developer-grid developer-grid--webhooks" id="webhooks">
        <article className="dev-webhook-panel">
          <div className="explorer-panel-head">
            <div>
              <span className="panel-eyebrow"><Webhook size={14} /> Webhook configuration</span>
              <h2>Event delivery</h2>
            </div>
            <span className="soft-chip">Signed · HMAC SHA-256</span>
          </div>
          <div className="dev-webhook-form">
            <label>
              <span>Endpoint URL</span>
              <input
                value={webhookUrl}
                placeholder="https://your-merchant.example/webhooks/mandate"
                onChange={(event) => setWebhookUrl(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="btn btn-lime"
              onClick={() => void saveWebhookEndpoint()}
              disabled={webhookBusy}
            >
              <Webhook size={15} /> {webhookBusy ? "Working…" : "Save endpoint"}
            </button>
          </div>
          {(webhookError || webhookNotice) && (
            <p className="dev-webhook-secret" role="status">
              <small>{webhookError || webhookNotice}</small>
            </p>
          )}
          <div className="dev-webhook-secret">
            <span>Signing secret</span>
            <code>{webhookSecret ? `${webhookSecret.slice(0, 14)}••••••••••••••••` : "Shown once when an endpoint is created"}</code>
            <small>Verify <code>X-Mandate-Signature</code> over <code>{signingPayload}</code> before accepting an event.</small>
          </div>
          {webhookEndpoints.length > 0 && (
            <div className="dev-webhook-policy">
              {webhookEndpoints.map((endpoint) => (
                <div key={endpoint.id}>
                  <strong>{endpoint.url}</strong>
                  <span>
                    {endpoint.id} ·{" "}
                    <button
                      type="button"
                      className="btn btn-dark-ghost btn-small"
                      disabled={webhookBusy}
                      onClick={() => void sendTestWebhook(endpoint.id)}
                    >
                      <Send size={12} /> Send test event
                    </button>
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="dev-event-chips">
            {WEBHOOK_EVENTS.map((event) => (
              <span key={event}><Check size={12} /> {event}</span>
            ))}
          </div>
          <div className="dev-webhook-policy">
            <div><strong>Authentication</strong><span>HMAC SHA-256 signature plus timestamp tolerance.</span></div>
            <div><strong>Retry policy</strong><span>Durable Convex queue: up to 6 attempts on 5xx, 408, 429 or timeout with exponential backoff, plus manual retry.</span></div>
            <div><strong>Deduplication</strong><span>Process each event ID once; retries preserve the same ID.</span></div>
          </div>
        </article>

        <aside className="dev-deliveries-panel">
          <div className="explorer-panel-head">
            <div>
              <span className="panel-eyebrow"><Activity size={14} /> Delivery logs</span>
              <h2>Recent webhooks</h2>
            </div>
          </div>
          <div className="dev-delivery-list">
            {webhookDeliveries.length === 0 && (
              <p className="dev-delivery-empty">
                No deliveries yet. Register an endpoint and send a test event.
              </p>
            )}
            {webhookDeliveries.map((delivery) => (
              <div key={delivery.id} className="dev-delivery-row">
                <span className={`dev-delivery-dot dev-delivery-dot--${delivery.status === "pending" ? "retrying" : delivery.status}`} />
                <div>
                  <strong>{delivery.event}</strong>
                  <small>
                    {delivery.id} · attempt {delivery.attempts}
                    {delivery.maxAttempts ? `/${delivery.maxAttempts}` : ""}
                    {delivery.nextAttemptAt && delivery.status === "pending"
                      ? ` · next ${dateTime(new Date(delivery.nextAttemptAt).toISOString())}`
                      : ""}
                  </small>
                </div>
                <span className={`dev-delivery-status dev-delivery-status--${delivery.status === "pending" ? "retrying" : delivery.status}`}>
                  {delivery.status === "delivered"
                    ? "Delivered"
                    : delivery.status === "pending"
                      ? delivery.attempts > 0
                        ? "Retrying"
                        : "Queued"
                      : "Failed"}
                </span>
                {delivery.status === "delivered" ? (
                  <Check size={15} />
                ) : delivery.status === "pending" ? (
                  <RefreshCw size={15} />
                ) : (
                  <button
                    type="button"
                    className="btn btn-dark-ghost btn-small"
                    disabled={webhookBusy}
                    onClick={() => void retryDelivery(delivery.id)}
                  >
                    <RefreshCw size={11} /> Retry
                  </button>
                )}
              </div>
            ))}
          </div>
        </aside>
      </section>

      <section className="developer-logs-panel">
        <div className="explorer-panel-head">
          <div>
            <span className="panel-eyebrow"><Activity size={14} /> Recent charge requests</span>
            <h2>Derived from the ledger</h2>
          </div>
          <span className="soft-chip">Derived · No secrets</span>
        </div>
        <div className="explorer-table-wrap">
          <table className="explorer-table dev-logs-table">
            <thead>
              <tr>
                <th>Charge</th>
                <th>Endpoint</th>
                <th>Status</th>
                <th>Source</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {recentChargeRequests.map((log) => (
                <tr key={log.id}>
                  <td><code>{log.id}</code></td>
                  <td><span className="dev-method-badge dev-method-badge--post">POST</span> <code>{log.path}</code></td>
                  <td><span className={`dev-http-status dev-http-status--${log.status}`}>{log.status}</span></td>
                  <td><code>{log.source}</code></td>
                  <td>{dateTime(log.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="dev-sdks-panel">
        <div className="explorer-panel-head">
          <div>
            <span className="panel-eyebrow"><Terminal size={14} /> Scopes &amp; auth</span>
            <h2>Grant only what the integration needs.</h2>
          </div>
          <Link href="/docs#api" className="btn btn-dark-ghost btn-small">
            Auth reference <ExternalLink size={14} />
          </Link>
        </div>
        <div className="dev-package-grid">
          {PACKAGES.map((pkg) => (
            <article key={pkg.name}>
              <span>{pkg.icon}</span>
              <code>{pkg.name}</code>
              <p>{pkg.copy}</p>
              <button type="button" aria-label={`Copy scope ${pkg.name}`} onClick={() => navigator.clipboard?.writeText(pkg.name)}>
                Copy scope <Copy size={13} />
              </button>
            </article>
          ))}
        </div>
        <div className="dev-code-strip">
          {codeBlock(`curl -s https://your-mandate-host/api/v1/me -H "Authorization: Bearer $MANDATE_API_KEY"`)}
        </div>
      </section>

      <div className="agent-console-footnote">
        <span><ShieldCheck size={14} /> Merchant API keys are verified server-side and webhooks are signed server-side. {live ? "Mandate and charge operations are broadcast to Stellar testnet." : "No request leaves this browser."}</span>
        <Link href="/docs">Read the integration guide <ArrowRight size={14} /></Link>
      </div>
    </AppShell>
  );
}

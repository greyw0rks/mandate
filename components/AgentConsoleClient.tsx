"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Ban,
  Bot,
  Check,
  CheckCircle2,
  CircleSlash2,
  Clock3,
  ExternalLink,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Store,
  WalletCards,
  X,
  XCircle,
} from "lucide-react";
import { AppShell, CONSUMER_NAV } from "./AppShell";
import { MerchantMark, StatusPill } from "./Brand";
import { useMandate } from "@/lib/store";
import { dateTime, longDate, money, shortHash } from "@/lib/format";
import type { Agent, ChargeResult } from "@/lib/types";

type PlaygroundPreset = {
  label: string;
  sub: string;
  merchantId: string;
  amount: number;
  tone?: "primary" | "danger";
};

const PRESETS: PlaygroundPreset[] = [
  { label: "Buy Stack hosting", sub: "5 USDC · Allowed child mandate", merchantId: "stack", amount: 5, tone: "primary" },
  { label: "Buy Quill studio", sub: "10 USDC · Allowed child mandate", merchantId: "quill", amount: 10 },
  { label: "Try Reel Streaming", sub: "15 USDC · Outside allowlist", merchantId: "reel", amount: 15 },
  { label: "Try Stack annual", sub: "20 USDC · Above per-purchase limit", merchantId: "stack", amount: 20 },
  { label: "Try a 40 USDC purchase", sub: "Above the per-purchase and budget limits", merchantId: "stack", amount: 40, tone: "danger" },
];

function expiryAfterMonths(months: number) {
  const date = new Date();
  date.setMonth(date.getMonth() + months);
  return date.toISOString().slice(0, 10);
}

export function AgentConsoleClient() {
  const {
    state,
    agentPurchase,
    approveAgentActivity,
    declineAgentActivity,
    createAgent,
    revokeAgent,
    mode,
  } = useMandate();
  const [selectedId, setSelectedId] = useState(state.agents[0]?.id ?? "");
  const [result, setResult] = useState<ChargeResult | null>(null);
  const [notice, setNotice] = useState("");
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [activityFilter, setActivityFilter] = useState<
    "all" | "confirmed" | "declined" | "pending"
  >("all");
  const [customMerchant, setCustomMerchant] = useState("stack");
  const [customAmount, setCustomAmount] = useState("5");
  const [customDescription, setCustomDescription] = useState("Purchase requested by agent");

  const [draftName, setDraftName] = useState("Atlas");
  const [draftRole, setDraftRole] = useState("Research agent");
  const [draftDescription, setDraftDescription] = useState("Buys approved research tools and hosting inside an owner-defined budget.");
  const [draftBudget, setDraftBudget] = useState("30");
  const [draftPerTx, setDraftPerTx] = useState("10");
  const [draftApproval, setDraftApproval] = useState("10");
  const [draftAllowlist, setDraftAllowlist] = useState<string[]>(["stack"]);
  const [draftError, setDraftError] = useState("");

  const selectedAgent = state.agents.find((agent) => agent.id === selectedId) ?? state.agents[0];

  useEffect(() => {
    if (selectedAgent && selectedAgent.id !== selectedId) setSelectedId(selectedAgent.id);
  }, [selectedAgent, selectedId]);

  const childMandates = useMemo(
    () => (selectedAgent ? state.mandates.filter((mandate) => mandate.agentId === selectedAgent.id) : []),
    [selectedAgent, state.mandates],
  );
  const activities = useMemo(
    () =>
      selectedAgent
        ? state.agentActivity
            .filter((activity) => activity.agentId === selectedAgent.id)
            .filter((activity) => activityFilter === "all" || activity.status === activityFilter)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        : [],
    [selectedAgent, state.agentActivity, activityFilter],
  );

  const remaining = selectedAgent
    ? Math.max(0, selectedAgent.monthlyBudget - selectedAgent.spent)
    : 0;
  const usedPercent = selectedAgent
    ? Math.min(100, Math.round((selectedAgent.spent / selectedAgent.monthlyBudget) * 100))
    : 0;
  const totalBudget = state.agents.reduce((sum, agent) => sum + agent.monthlyBudget, 0);
  const totalSpent = state.agents.reduce((sum, agent) => sum + agent.spent, 0);
  const pendingApprovals = selectedAgent
    ? state.agentActivity.filter(
        (activity) => activity.agentId === selectedAgent.id && activity.status === "pending",
      ).length
    : 0;
  const isRevoked = selectedAgent?.status === "revoked";

  const runPurchase = async (merchantId: string, amount: number, description: string) => {
    if (!selectedAgent) return;
    const next = await agentPurchase(selectedAgent.id, merchantId, amount, description);
    setResult(next);
    setNotice("");
  };

  const runCustom = async () => {
    const amount = Number(customAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setResult({
        ok: false,
        status: "declined",
        code: "invalid",
        title: "Invalid amount",
        reason: "Enter a purchase amount greater than zero.",
        balanceAfter: state.vault.available,
        merchantBalanceAfter: 0,
      });
      return;
    }
    await runPurchase(customMerchant, amount, customDescription.trim() || "Agent purchase request");
  };

  const approveRequest = async (activityId: string) => {
    setResult(await approveAgentActivity(activityId));
    setNotice("");
  };

  const declineRequest = async (activityId: string) => {
    const outcome = await declineAgentActivity(activityId);
    setResult(null);
    setNotice(outcome.ok ? "Request declined. No funds moved." : outcome.error ?? "The request could not be declined.");
  };

  const submitRegistration = async () => {
    const budget = Number(draftBudget);
    const perTx = Number(draftPerTx);
    const approval = Number(draftApproval);
    if (!draftName.trim()) return setDraftError("Give the agent a name.");
    if (!Number.isFinite(budget) || budget <= 0) return setDraftError("Set a monthly budget greater than zero.");
    if (!Number.isFinite(perTx) || perTx <= 0) return setDraftError("Set a per-transaction limit greater than zero.");
    if (perTx > budget) return setDraftError("Per-transaction limit cannot exceed the monthly budget.");
    if (!Number.isFinite(approval) || approval < 0) return setDraftError("Set an approval threshold of zero or more.");
    if (draftAllowlist.length === 0) return setDraftError("Choose at least one allowed merchant.");
    const categories = Array.from(
      new Set(
        state.merchants
          .filter((merchant) => draftAllowlist.includes(merchant.id))
          .map((merchant) => merchant.category),
      ),
    );
    try {
      const agent = await createAgent({
        name: draftName,
        role: draftRole,
        description: draftDescription,
        monthlyBudget: budget,
        perTransaction: perTx,
        approvalThreshold: Number.isFinite(approval) ? approval : perTx,
        allowlist: draftAllowlist,
        categories,
        expiresAt: expiryAfterMonths(3),
      });
      setSelectedId(agent.id);
      setRegisterOpen(false);
      setDraftError("");
      setResult(null);
      setNotice(`${agent.name} registered with a ${money(agent.monthlyBudget, 2)} USDC monthly budget and ${agent.childMandateIds.length} child mandates.`);
    } catch (error) {
      setDraftError(error instanceof Error ? error.message : "The agent could not be registered.");
    }
  };

  const toggleAllowlist = (merchantId: string) => {
    setDraftAllowlist((items) =>
      items.includes(merchantId)
        ? items.filter((item) => item !== merchantId)
        : [...items, merchantId],
    );
  };

  return (
    <AppShell navItems={CONSUMER_NAV}>
      <section className="page-head agents-console-head">
        <div>
          <span className="page-kicker"><i className="online-dot" /> Delegated authority</span>
          <h1>Agent console</h1>
          <p>
            Give an AI agent a bounded budget, a merchant allowlist and a clear expiry. Every attempt
            is checked against the parent authorization before funds can move.
          </p>
        </div>
        <div className="page-head-actions">
          <Link href="/docs#agents" className="btn btn-dark-ghost">
            Agent SDK <ExternalLink size={14} />
          </Link>
          <button type="button" className="btn btn-lime" onClick={() => setRegisterOpen((value) => !value)}>
            {registerOpen ? <X size={16} /> : <Plus size={16} />}
            {registerOpen ? "Close form" : "Register agent"}
          </button>
        </div>
      </section>

      {notice && (
        <div className="explorer-notice" role="status">
          <CheckCircle2 size={17} />
          <span>{notice}</span>
          <button type="button" className="icon-close" onClick={() => setNotice("")} aria-label="Dismiss notice">×</button>
        </div>
      )}

      {registerOpen && (
        <section className="agent-register-panel">
          <div className="agent-register-head">
            <div>
              <span className="panel-eyebrow"><Bot size={14} /> New delegated identity</span>
              <h2>Register an agent</h2>
              <p>Generate a scoped identity and child mandates. Agents can never withdraw from your vault.</p>
            </div>
            <span className="soft-chip"><KeyRound size={14} /> Credential generated locally</span>
          </div>
          <div className="agent-register-grid">
            <label>
              <span>Agent name</span>
              <input value={draftName} onChange={(event) => setDraftName(event.target.value)} placeholder="Atlas" />
            </label>
            <label>
              <span>Role</span>
              <input value={draftRole} onChange={(event) => setDraftRole(event.target.value)} placeholder="Research agent" />
            </label>
            <label className="agent-register-wide">
              <span>Description</span>
              <input value={draftDescription} onChange={(event) => setDraftDescription(event.target.value)} />
            </label>
            <label>
              <span>Monthly budget (USDC)</span>
              <input type="number" min="1" value={draftBudget} onChange={(event) => setDraftBudget(event.target.value)} />
            </label>
            <label>
              <span>Per transaction (USDC)</span>
              <input type="number" min="1" value={draftPerTx} onChange={(event) => setDraftPerTx(event.target.value)} />
            </label>
            <label>
              <span>Approval threshold (USDC)</span>
              <input type="number" min="0" value={draftApproval} onChange={(event) => setDraftApproval(event.target.value)} />
            </label>
            <div className="agent-register-allowlist">
              <span>Merchant allowlist</span>
              <div>
                {state.merchants.map((merchant) => (
                  <button
                    key={merchant.id}
                    type="button"
                    data-active={draftAllowlist.includes(merchant.id)}
                    onClick={() => toggleAllowlist(merchant.id)}
                  >
                    <MerchantMark merchantId={merchant.id} size="sm" />
                    <span>{merchant.name}</span>
                    {draftAllowlist.includes(merchant.id) && <Check size={14} />}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {draftError && <div className="form-error" role="alert">{draftError}</div>}
          <div className="agent-register-actions">
            <button type="button" className="btn btn-dark-ghost" onClick={() => setRegisterOpen(false)}>Cancel</button>
            <button type="button" className="btn btn-lime" onClick={submitRegistration}>
              <Sparkles size={16} /> Generate credential &amp; child mandates
            </button>
          </div>
        </section>
      )}

      <section className="agent-console-metrics">
        <div className="agent-console-metric agent-console-metric--cream">
          <span>Registered agents</span>
          <strong>{state.agents.length}</strong>
          <small>{state.agents.filter((agent) => agent.status === "active").length} active</small>
        </div>
        <div className="agent-console-metric agent-console-metric--black">
          <span>Delegated monthly budgets</span>
          <strong>{money(totalBudget, 0)} <small>USDC</small></strong>
          <small>{money(totalSpent, 0)} USDC spent this month</small>
        </div>
        <div className="agent-console-metric agent-console-metric--moss">
          <span>Child mandates</span>
          <strong>{state.mandates.filter((mandate) => mandate.agentId).length}</strong>
          <small>Cannot exceed parent authorization</small>
        </div>
        <div className="agent-console-metric agent-console-metric--cream">
          <span>Pending approvals</span>
          <strong>{pendingApprovals}</strong>
          <small>Above threshold or awaiting owner</small>
        </div>
      </section>

      <div className="agent-switcher" aria-label="Select an agent">
        {state.agents.map((agent) => (
          <button
            key={agent.id}
            type="button"
            className="agent-switch"
            data-active={agent.id === selectedAgent.id}
            onClick={() => {
              setSelectedId(agent.id);
              setResult(null);
              setConfirmRevoke(false);
            }}
          >
            <span className="agent-switch-avatar" style={{ background: agent.avatarTone }}>
              <Bot size={17} />
            </span>
            <span>
              <strong>{agent.name}</strong>
              <small>{agent.role}</small>
            </span>
            <i className={`agent-switch-dot ${agent.status === "active" ? "is-active" : "is-revoked"}`} />
          </button>
        ))}
      </div>

      {!selectedAgent ? (
        <section className="dashboard-empty">
          <span className="empty-icon">
            <Bot size={22} />
          </span>
          <h2>No agents registered yet.</h2>
          <p>
            Register a delegated identity to give an AI agent a bounded monthly budget, a merchant
            allowlist and an expiry. Agents can never withdraw from your vault.
          </p>
          <div className="empty-actions">
            <button type="button" className="btn btn-lime" onClick={() => setRegisterOpen(true)}>
              <Plus size={16} /> Register agent
            </button>
            <Link href="/docs#agents" className="btn btn-dark-ghost">
              Read delegation rules
            </Link>
          </div>
        </section>
      ) : (
        <>
      <section className="agent-hero-grid">
        <article className="agent-budget-panel">
          <div className="agent-budget-panel-head">
            <div className="agent-identity">
              <span className="agent-avatar-lg" style={{ background: selectedAgent.avatarTone }}>
                <Bot size={25} />
              </span>
              <div>
                <div className="agent-name-row">
                  <h2>{selectedAgent.name}</h2>
                  <StatusPill status={selectedAgent.status === "active" ? "active" : "revoked"} />
                </div>
                <p>{selectedAgent.role} · <code>{selectedAgent.publicKey}</code></p>
              </div>
            </div>
            <div
              className="agent-budget-ring"
              style={{ "--progress": `${usedPercent * 3.6}deg` } as React.CSSProperties}
              aria-label={`${usedPercent}% of monthly budget used`}
            >
              <div>
                <strong>{usedPercent}%</strong>
                <span>used</span>
              </div>
            </div>
          </div>

          <p className="agent-description">{selectedAgent.description}</p>

          <div className="agent-budget-summary">
            <div>
              <span>Monthly budget</span>
              <strong>{money(selectedAgent.monthlyBudget, 2)} <small>USDC</small></strong>
            </div>
            <div>
              <span>Spent this month</span>
              <strong>{money(selectedAgent.spent, 2)} <small>USDC</small></strong>
            </div>
            <div>
              <span>Remaining</span>
              <strong>{money(remaining, 2)} <small>USDC</small></strong>
            </div>
          </div>

          <div className="agent-budget-progress">
            <span style={{ width: `${usedPercent}%` }} />
          </div>
          <div className="agent-budget-scale">
            <span>{money(selectedAgent.spent, 2)} spent</span>
            <span>{money(selectedAgent.monthlyBudget, 2)} limit</span>
          </div>

          <div className="agent-child-strip">
            <div className="agent-child-strip-head">
              <span><WalletCards size={14} /> Nested child mandates</span>
              <small>Combined spending must stay inside the parent budget</small>
            </div>
            <div className="agent-child-list">
              {childMandates.map((mandate) => {
                const merchant = state.merchants.find((item) => item.id === mandate.merchantId);
                return (
                  <div key={mandate.id} className="agent-child-row">
                    <MerchantMark merchantId={mandate.merchantId} size="sm" />
                    <div>
                      <strong>{merchant?.name ?? mandate.merchantId}</strong>
                      <small>{mandate.maxAmount.toFixed(2)} USDC cap · {mandate.intervalLabel}</small>
                    </div>
                    <span>{money(mandate.totalSpent, 2)} spent</span>
                    <StatusPill status={mandate.status} />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="agent-budget-foot">
            <span><Clock3 size={14} /> Expires {longDate(selectedAgent.expiresAt)}</span>
            <span><ShieldCheck size={14} /> Withdrawals disabled</span>
            <span><RefreshCw size={14} /> Last active {dateTime(selectedAgent.lastActive)}</span>
          </div>
        </article>

        <aside className="agent-permissions-panel">
          <div className="agent-permissions-head">
            <span className="panel-eyebrow"><ShieldCheck size={14} /> Permission envelope</span>
            <h3>What {selectedAgent.name} can do</h3>
          </div>
          <dl className="agent-permission-grid">
            <div><dt>Monthly budget</dt><dd>{money(selectedAgent.monthlyBudget, 2)} USDC</dd></div>
            <div><dt>Individual transaction</dt><dd>{money(selectedAgent.perTransaction, 2)} USDC</dd></div>
            <div><dt>Approval threshold</dt><dd>{money(selectedAgent.approvalThreshold, 2)} USDC</dd></div>
            <div><dt>Active mandates</dt><dd>{childMandates.length} of 5</dd></div>
            <div><dt>Merchant allowlist</dt><dd>{selectedAgent.allowlist.map((id) => state.merchants.find((merchant) => merchant.id === id)?.name ?? id).join(", ")}</dd></div>
            <div><dt>Merchant categories</dt><dd>{selectedAgent.categories.join(", ")}</dd></div>
            <div><dt>Expiration</dt><dd>{longDate(selectedAgent.expiresAt)}</dd></div>
            <div><dt>Withdrawals</dt><dd className="is-blocked">Disabled</dd></div>
            <div><dt>Permission delegation</dt><dd className="is-blocked">Disabled</dd></div>
            <div><dt>Owner relationship</dt><dd>Anshika Khola · Primary vault</dd></div>
          </dl>

          <div className="agent-tree">
            <div className="agent-tree-node agent-tree-node--owner">
              <span>Owner vault</span>
              <strong>Unrestricted withdrawal</strong>
            </div>
            <span className="agent-tree-line" />
            <div className="agent-tree-node agent-tree-node--budget">
              <span>Agent budget</span>
              <strong>{money(selectedAgent.monthlyBudget, 0)} USDC / month</strong>
            </div>
            <span className="agent-tree-line" />
            <div className="agent-tree-children">
              {childMandates.map((mandate) => (
                <div key={mandate.id} className="agent-tree-node">
                  <span>{state.merchants.find((merchant) => merchant.id === mandate.merchantId)?.name ?? mandate.merchantId}</span>
                  <strong>{money(mandate.maxAmount, 0)} USDC max</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="agent-revoke-box">
            {!confirmRevoke && !isRevoked && (
              <button type="button" className="btn btn-danger-ghost" onClick={() => setConfirmRevoke(true)}>
                <CircleSlash2 size={15} /> Revoke agent access
              </button>
            )}
            {isRevoked && (
              <div className="agent-revoked-note">
                <CircleSlash2 size={16} />
                <span>Authority revoked. Every child mandate is blocked from future charges.</span>
              </div>
            )}
            {confirmRevoke && !isRevoked && (
              <div className="agent-revoke-confirm">
                <span>Revoke {selectedAgent.name} and all child mandates? This cannot be undone.</span>
                <div>
                  <button type="button" className="btn btn-quiet btn-small" onClick={() => setConfirmRevoke(false)}>Keep active</button>
                  <button
                    type="button"
                    className="btn btn-danger btn-small"
                    onClick={async () => {
                      try {
                        await revokeAgent(selectedAgent.id);
                        setConfirmRevoke(false);
                        setResult(null);
                        setNotice(`${selectedAgent.name} and its child mandates were revoked.`);
                      } catch (error) {
                        setNotice(error instanceof Error ? error.message : "The agent could not be revoked.");
                      }
                    }}
                  >
                    Revoke permanently
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      </section>

      <section className="agent-playground-grid">
        <div className="agent-playground-panel">
          <div className="explorer-panel-head">
            <div>
              <span className="panel-eyebrow"><Sparkles size={14} /> Agent playground</span>
              <h2>Send a purchase request</h2>
              <p>Each request runs through the same allowance, allowlist, per-transaction and budget checks as the contract boundary.</p>
            </div>
            <span className="soft-chip"><ShieldCheck size={14} /> {mode === "live" ? "Live testnet ledger" : "Demo ledger"}</span>
          </div>

          <div className="agent-playground-actions">
            {PRESETS.map((preset) => {
              const merchant = state.merchants.find((item) => item.id === preset.merchantId);
              return (
                <button
                  key={preset.label}
                  type="button"
                  className={`agent-play-action ${preset.tone === "primary" ? "agent-play-action--primary" : preset.tone === "danger" ? "agent-play-action--danger" : ""}`}
                  onClick={() => runPurchase(preset.merchantId, preset.amount, `${preset.label} · ${merchant?.name ?? preset.merchantId}`)}
                >
                  {preset.tone === "primary" ? <CheckCircle2 size={17} /> : preset.tone === "danger" ? <Ban size={17} /> : <ShieldAlert size={17} />}
                  <span>
                    <strong>{preset.label}</strong>
                    <small>{preset.sub}</small>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="agent-custom-request">
            <label>
              <span>Merchant</span>
              <select value={customMerchant} onChange={(event) => setCustomMerchant(event.target.value)}>
                {state.merchants.map((merchant) => (
                  <option key={merchant.id} value={merchant.id}>{merchant.name} · {merchant.category}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Amount (USDC)</span>
              <input type="number" min="1" step="1" value={customAmount} onChange={(event) => setCustomAmount(event.target.value)} />
            </label>
            <label className="agent-custom-description">
              <span>Description</span>
              <input value={customDescription} onChange={(event) => setCustomDescription(event.target.value)} />
            </label>
            <button type="button" className="btn btn-black" onClick={runCustom}>
              Send request <ArrowUpRight size={15} />
            </button>
          </div>

          {result && (
            <div className={`agent-play-result agent-play-result--${result.ok ? "approved" : result.code === "agent_approval" ? "pending" : "declined"}`} role="status">
              <span>{result.ok ? <CheckCircle2 size={22} /> : result.code === "agent_approval" ? <Clock3 size={22} /> : <XCircle size={22} />}</span>
              <div>
                <strong>{result.title}</strong>
                <p>{result.reason}</p>
                <div>
                  <span>Vault: <strong>{money(result.balanceAfter, 2)} USDC</strong></span>
                  {result.budgetRemainingAfter !== undefined && (
                    <span>Budget left: <strong>{money(result.budgetRemainingAfter, 2)} USDC</strong></span>
                  )}
                  {result.charge?.txHash && <code>{shortHash(result.charge.txHash)}</code>}
                </div>
              </div>
            </div>
          )}
        </div>

        <aside className="agent-activity-panel">
          <div className="explorer-panel-head">
            <div>
              <span className="panel-eyebrow"><Clock3 size={14} /> Agent activity</span>
              <h2>Delegated ledger</h2>
            </div>
            <Link href="/app/activity" className="circle-button circle-button--ghost" aria-label="Open activity">
              <ArrowUpRight size={15} />
            </Link>
          </div>
          <div className="mini-tabs agent-activity-tabs">
            {(["all", "confirmed", "declined", "pending"] as const).map((item) => (
              <button
                key={item}
                type="button"
                data-active={activityFilter === item}
                onClick={() => setActivityFilter(item)}
              >
                {item === "all"
                  ? "All"
                  : item === "confirmed"
                    ? "Approved"
                    : item === "pending"
                      ? "Pending"
                      : "Declined"}
              </button>
            ))}
          </div>
          <div className="agent-activity-list">
            {activities.length === 0 ? (
              <div className="agent-activity-empty">
                <Bot size={22} />
                <span>No agent activity in this view yet.</span>
              </div>
            ) : (
              activities.slice(0, 10).map((activity) => (
                <div key={activity.id} className="agent-activity-row">
                  <span className={`agent-activity-icon agent-activity-icon--${activity.status}`}>
                    {activity.status === "confirmed" ? <Check size={15} /> : activity.status === "pending" ? <Clock3 size={15} /> : <X size={15} />}
                  </span>
                  <div>
                    <strong>{activity.title}</strong>
                    <small>{activity.detail}</small>
                    <em>{dateTime(activity.createdAt)}{activity.txHash ? ` · ${shortHash(activity.txHash)}` : ""}</em>
                    {activity.status === "pending" && (
                      <div className="agent-approval-actions">
                        <button
                          type="button"
                          className="btn btn-lime btn-small"
                          onClick={() => approveRequest(activity.id)}
                        >
                          <Check size={13} /> Approve
                        </button>
                        <button
                          type="button"
                          className="btn btn-quiet btn-small"
                          onClick={() => declineRequest(activity.id)}
                        >
                          <X size={13} /> Decline
                        </button>
                      </div>
                    )}
                  </div>
                  {activity.amount !== undefined && (
                    <span className="agent-activity-amount">{money(activity.amount, 2)} USDC</span>
                  )}
                </div>
              ))
            )}
          </div>
        </aside>
      </section>

        </>
      )}

      <div className="agent-console-footnote">
        <span><ShieldCheck size={14} /> Parent revocation blocks every child mandate. Child mandates can never exceed the parent budget.</span>
        <Link href="/docs#agents">Read delegated spending rules <ArrowUpRight size={14} /></Link>
      </div>
    </AppShell>
  );
}

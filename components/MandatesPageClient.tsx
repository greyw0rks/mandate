"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  CircleSlash2,
  Copy,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AppShell, ShellNotice } from "./AppShell";
import { MerchantMark, StatusPill } from "./Brand";
import { useMandate } from "@/lib/store";
import { openMandateDrawer } from "@/lib/events";
import { longDate, money, shortDate } from "@/lib/format";
import type { Mandate, MandateStatus } from "@/lib/types";

type StatusFilter = "All" | "Active" | "Paused" | "Pending" | "Inactive";

const FILTERS: StatusFilter[] = ["All", "Active", "Paused", "Pending", "Inactive"];

function matchesStatus(mandate: Mandate, filter: StatusFilter) {
  if (filter === "All") return true;
  if (filter === "Active") return mandate.status === "active";
  if (filter === "Paused") return mandate.status === "paused";
  if (filter === "Pending") return mandate.status === "pending_activation";
  return mandate.status === "revoked" || mandate.status === "expired" || mandate.status === "completed";
}

export function MandatesPageClient() {
  const {
    state,
    pauseMandate,
    resumeMandate,
    revokeMandate,
  } = useMandate();
  const [filter, setFilter] = useState<StatusFilter>("All");
  const [notice, setNotice] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const mandates = useMemo(
    () =>
      state.mandates
        .filter((mandate) => matchesStatus(mandate, filter))
        .sort((a, b) => {
          const rank: Record<MandateStatus, number> = {
            active: 0,
            pending_activation: 1,
            paused: 2,
            revoked: 3,
            expired: 4,
            completed: 5,
          };
          return rank[a.status] - rank[b.status] || b.createdAt.localeCompare(a.createdAt);
        }),
    [state.mandates, filter],
  );

  const activeCount = state.mandates.filter((mandate) => mandate.status === "active").length;
  const pendingCount = state.mandates.filter((mandate) => mandate.status === "pending_activation").length;
  const pausedCount = state.mandates.filter((mandate) => mandate.status === "paused").length;
  const inactiveCount = state.mandates.filter(
    (mandate) => mandate.status === "revoked" || mandate.status === "expired",
  ).length;

  const copyCode = async (mandate: Mandate) => {
    try {
      await navigator.clipboard.writeText(mandate.code);
    } catch {
      // Clipboard may be unavailable.
    }
    setCopiedId(mandate.id);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <AppShell>
      <section className="page-head">
        <div>
          <h1>Payment mandates</h1>
          <p>
            Every active agreement, its permissions and its current standing. Pause, resume, revoke
            or inspect a mandate without touching the merchant checkout.
          </p>
        </div>
        <button type="button" className="btn btn-lime" onClick={openMandateDrawer}>
          <Plus size={16} /> New payment code
        </button>
      </section>

      <section className="summary-strip" aria-label="Mandate summary">
        <div>
          <span>Active</span>
          <strong>{activeCount}</strong>
        </div>
        <div>
          <span>Monthly commitments</span>
          <strong>{money(state.metrics.monthlyCommitments, 0)} <small>USDC</small></strong>
        </div>
        <div>
          <span>Awaiting activation</span>
          <strong>{pendingCount}</strong>
        </div>
        <div>
          <span>Paused</span>
          <strong>{pausedCount}</strong>
        </div>
        <div>
          <span>Revoked / expired</span>
          <strong>{inactiveCount}</strong>
        </div>
      </section>

      <div className="page-filter-row">
        <div className="filter-pills">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              className="filter-pill"
              data-active={filter === item}
              onClick={() => setFilter(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <span className="page-count">{mandates.length} mandates</span>
      </div>

      {notice && <ShellNotice onDismiss={() => setNotice("")}>{notice}</ShellNotice>}

      {mandates.length === 0 ? (
        <section className="dashboard-empty">
          <span className="empty-icon"><ShieldCheck size={22} /></span>
          <h2>No mandates match this status.</h2>
          <p>Create a new payment code, or switch back to all mandates.</p>
          <div className="empty-actions">
            <button type="button" className="btn btn-lime" onClick={openMandateDrawer}>
              <Plus size={16} /> Create payment code
            </button>
            <button type="button" className="btn btn-dark-ghost" onClick={() => setFilter("All")}>
              View all
            </button>
          </div>
        </section>
      ) : (
        <div className="mandate-list">
          {mandates.map((mandate) => {
            const merchant = state.merchants.find((item) => item.id === mandate.merchantId);
            const agent = mandate.agentId
              ? state.agents.find((item) => item.id === mandate.agentId)
              : undefined;
            const agentName = agent?.name;
            return (
              <article key={mandate.id} className="mandate-row-card">
                <div className="mandate-row-main">
                  <div className="mandate-row-identity">
                    <MerchantMark merchantId={mandate.merchantId} size="md" tone="dark" />
                    <div>
                      <div className="mandate-row-title">
                        <h2>{merchant?.name ?? mandate.merchantId}</h2>
                        <StatusPill status={mandate.status} />
                      </div>
                      <p>
                        {merchant?.product ?? mandate.category} ·{" "}
                        {agentName ? `${agentName} agent` : mandate.description ?? mandate.category}
                      </p>
                    </div>
                  </div>

                  <div className="mandate-row-grid">
                    <div>
                      <span>Maximum charge</span>
                      <strong>{money(mandate.maxAmount, 2)} USDC</strong>
                    </div>
                    <div>
                      <span>Billing</span>
                      <strong>{mandate.intervalLabel}</strong>
                    </div>
                    <div>
                      <span>Next charge</span>
                      <strong>{mandate.intervalDays === 0 ? "On demand" : shortDate(mandate.nextCharge)}</strong>
                    </div>
                    <div>
                      <span>Expires</span>
                      <strong>{longDate(mandate.expiresAt)}</strong>
                    </div>
                    <div className="mandate-code-cell">
                      <span>Payment code</span>
                      <button type="button" onClick={() => copyCode(mandate)}>
                        <code>{mandate.code}</code>
                        {copiedId === mandate.id ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mandate-row-actions">
                  {mandate.status === "pending_activation" ? (
                    <Link href={`/checkout/${mandate.merchantId}`} className="btn btn-lime btn-small">
                      Activate <ArrowUpRight size={14} />
                    </Link>
                  ) : mandate.status === "active" ? (
                    <button
                      type="button"
                      className="btn btn-dark-ghost btn-small"
                      onClick={async () => {
                        try {
                          await pauseMandate(mandate.id);
                          setNotice(`${merchant?.name ?? "Merchant"} future charges are paused.`);
                        } catch (error) {
                          setNotice(error instanceof Error ? error.message : "Could not pause this mandate.");
                        }
                      }}
                    >
                      <Pause size={14} /> Pause
                    </button>
                  ) : mandate.status === "paused" ? (
                    <button
                      type="button"
                      className="btn btn-lime btn-small"
                      onClick={async () => {
                        try {
                          await resumeMandate(mandate.id);
                          setNotice(`${merchant?.name ?? "Merchant"} payments resumed.`);
                        } catch (error) {
                          setNotice(error instanceof Error ? error.message : "Could not resume this mandate.");
                        }
                      }}
                    >
                      <Play size={14} /> Resume
                    </button>
                  ) : null}

                  {mandate.agentId ? (
                    <Link href="/agents" className="btn btn-dark-ghost btn-small">
                      <Sparkles size={14} /> Agent console
                    </Link>
                  ) : (
                    <Link
                      href={
                        mandate.status === "paused"
                          ? `/app?filter=Paused&focus=${mandate.id}`
                          : `/app?focus=${mandate.id}`
                      }
                      className="btn btn-dark-ghost btn-small"
                    >
                      Inspect
                    </Link>
                  )}

                  {mandate.status !== "revoked" && mandate.status !== "completed" && (
                    <button
                      type="button"
                      className="btn btn-dark-ghost btn-small btn-danger-ghost"
                      onClick={async () => {
                        try {
                          await revokeMandate(mandate.id);
                          setNotice(`${merchant?.name ?? "Merchant"} authorization revoked. Future charges are blocked.`);
                        } catch (error) {
                          setNotice(error instanceof Error ? error.message : "Could not revoke this mandate.");
                        }
                      }}
                    >
                      <CircleSlash2 size={14} /> Revoke
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}

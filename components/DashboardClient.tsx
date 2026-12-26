"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Download,
  Grid2X2,
  Pause,
  Play,
  Plus,
  Settings2,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { AppShell, ShellNotice } from "./AppShell";
import { FinancialFigure, MerchantMark, StatusPill } from "./Brand";
import { MandateInspector } from "./MandateInspector";
import { useMandate } from "@/lib/store";
import { openMandateDrawer } from "@/lib/events";
import { money, shortDate } from "@/lib/format";
import type { Mandate } from "@/lib/types";

const FILTERS = [
  "All",
  "Entertainment",
  "Software",
  "Infrastructure",
  "Business",
  "Agents",
  "Paused",
] as const;

type Filter = (typeof FILTERS)[number];

function ordinal(value: number) {
  const suffix = value % 10 === 1 && value % 100 !== 11 ? "st" : value % 10 === 2 && value % 100 !== 12 ? "nd" : value % 10 === 3 && value % 100 !== 13 ? "rd" : "th";
  return `${value}${suffix}`;
}

function matchesFilter(mandate: Mandate, filter: Filter) {
  if (filter === "All") {
    return !mandate.agentId && mandate.id !== "mdt_quill_annual";
  }
  if (filter === "Agents") return Boolean(mandate.agentId);
  if (filter === "Paused") return mandate.status === "paused";
  if (filter === "Business") {
    return !mandate.agentId && (mandate.intervalDays >= 90 || mandate.maxAmount >= 100);
  }
  return !mandate.agentId && mandate.category === filter;
}

export function DashboardClient() {
  const {
    state,
    pauseMandate,
    resumeMandate,
    mode,
  } = useMandate();
  const live = mode === "live";
  const [filter, setFilter] = useState<Filter>("All");
  const [selectedId, setSelectedId] = useState("mdt_reel_01");
  const [dense, setDense] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exported, setExported] = useState(false);
  const [notice, setNotice] = useState("");
  const settingsRef = useRef<HTMLDivElement>(null);

  const matching = useMemo(
    () =>
      state.mandates
        .filter((mandate) => matchesFilter(mandate, filter))
        .sort((a, b) => {
          const order = ["mdt_reel_01", "mdt_quill_01", "mdt_stack_01"];
          const aIndex = order.indexOf(a.id);
          const bIndex = order.indexOf(b.id);
          if (aIndex !== -1 || bIndex !== -1) {
            return (aIndex === -1 ? 99 : aIndex) - (bIndex === -1 ? 99 : bIndex);
          }
          return b.createdAt.localeCompare(a.createdAt);
        }),
    [state.mandates, filter],
  );

  useEffect(() => {
    if (!matching.some((mandate) => mandate.id === selectedId)) {
      setSelectedId(matching[0]?.id ?? "");
    }
  }, [matching, selectedId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const focus = params.get("focus");
    const filterParam = params.get("filter");
    if (focus) setSelectedId(focus);
    if (filterParam && (FILTERS as readonly string[]).includes(filterParam)) {
      setFilter(filterParam as Filter);
    }
    if (params.get("create") === "1") {
      openMandateDrawer();
    }
    if (params.get("create") || focus || filterParam) {
      window.history.replaceState({}, "", "/app");
    }
  }, []);

  useEffect(() => {
    if (!settingsOpen) return;
    const close = (event: MouseEvent) => {
      if (!settingsRef.current?.contains(event.target as Node)) setSettingsOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [settingsOpen]);

  const selectedMandate =
    matching.find((mandate) => mandate.id === selectedId) ?? matching[0];
  const selectedMerchant = selectedMandate
    ? state.merchants.find((merchant) => merchant.id === selectedMandate.merchantId)
    : undefined;

  const committedBase = state.vault.available + state.metrics.monthlyCommitments;
  const utilization =
    committedBase > 0
      ? Math.min(100, Math.round((state.metrics.monthlyCommitments / committedBase) * 100))
      : 0;

  const exportCsv = () => {
    const rows = [
      ["id", "merchant", "amount_usdc", "status", "invoice", "reason", "tx_hash", "created_at"],
      ...state.charges
        .filter((charge) => charge.customerId === "me")
        .map((charge) => [
          charge.id,
          state.merchants.find((merchant) => merchant.id === charge.merchantId)?.name ?? charge.merchantId,
          charge.amount.toFixed(2),
          charge.status,
          charge.invoiceId,
          charge.reason ?? "",
          charge.txHash,
          charge.createdAt,
        ]),
    ];
    const csv = rows
      .map((row) =>
        row
          .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
          .join(","),
      )
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "mandate-payment-activity.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    setExported(true);
    window.setTimeout(() => setExported(false), 2000);
  };

  return (
    <AppShell>
      {notice && <ShellNotice onDismiss={() => setNotice("")}>{notice}</ShellNotice>}
      <section className="dashboard-head">
        <div className="dashboard-title-wrap">
          <h1>
            Automatic
            <br />
            Payments
          </h1>
          <div
            className="utilization-ring"
            style={{ "--progress": `${utilization * 3.6}deg` } as React.CSSProperties}
            aria-label={`${utilization}% of vault funds committed to monthly payments`}
          >
            <div className="utilization-ring__inner">
              <strong>{utilization}%</strong>
              <span>committed</span>
            </div>
          </div>
        </div>

        <div className="dashboard-metrics">
          <div className="metric">
            <span className="metric-label">Available balance</span>
            <FinancialFigure
              value={state.vault.available}
              className="metric-figure"
              showCurrency={false}
            />
          </div>
          <div className="metric">
            <span className="metric-label">Monthly commitments</span>
            <FinancialFigure
              value={state.metrics.monthlyCommitments}
              className="metric-figure"
              showCurrency={false}
            />
          </div>
          <div className="metric">
            <span className="metric-label">Paid this month</span>
            <FinancialFigure
              value={state.metrics.paidThisMonth}
              className="metric-figure"
              showCurrency={false}
            />
          </div>
        </div>
      </section>

      <section className="filter-row" aria-label="Mandate filters">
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
              {item === "Agents" && <span className="pill-count">{state.agents.length}</span>}
            </button>
          ))}
          <button
            type="button"
            className="filter-add"
            aria-label="Create a new payment code"
            onClick={openMandateDrawer}
          >
            <Plus size={17} />
          </button>
        </div>

        <div className="filter-actions">
          {exported && <span className="export-toast">CSV exported</span>}
          <button
            type="button"
            className="circle-button circle-button--outline"
            onClick={exportCsv}
            aria-label="Export payment activity as CSV"
            title="Export CSV"
          >
            <Download size={17} />
          </button>
          <div className="display-menu-wrap" ref={settingsRef}>
            <button
              type="button"
              className="circle-button circle-button--outline"
              onClick={() => setSettingsOpen((value) => !value)}
              aria-label="Display settings"
              aria-expanded={settingsOpen}
              title="Display settings"
            >
              <Settings2 size={17} />
            </button>
            {settingsOpen && (
              <div className="display-menu">
                <div className="display-menu__head">
                  <SlidersHorizontal size={14} />
                  <span>Display</span>
                </div>
                <button
                  type="button"
                  className="display-menu__row"
                  onClick={() => setDense((value) => !value)}
                >
                  <span>
                    <strong>Compact cards</strong>
                    <small>Tighter merchant stack</small>
                  </span>
                  <i className={`mini-switch ${dense ? "is-on" : ""}`} aria-hidden="true" />
                </button>
                <div className="display-menu__theme">
                  <span>Theme</span>
                  <strong>Botanical Glass</strong>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {selectedMandate && selectedMerchant ? (
        <section className={`dashboard-grid ${dense ? "is-dense" : ""}`}>
          <div className="inspector-column">
            <MandateInspector
              mandate={selectedMandate}
              merchant={selectedMerchant}
              dense={dense}
            />
          </div>

          <aside className="merchant-card-stack" aria-label="Merchant mandates">
            {matching.map((mandate) => {
              const merchant = state.merchants.find((item) => item.id === mandate.merchantId);
              if (!merchant) return null;
              const selected = selectedMandate.id === mandate.id;
              const day = mandate.billingDay ?? new Date(`${mandate.nextCharge}T12:00:00`).getDate();
              const caption =
                mandate.intervalLabel === "Monthly"
                  ? `Monthly, every ${ordinal(day)}`
                  : mandate.intervalLabel === "Yearly"
                    ? `Yearly, ${shortDate(mandate.nextCharge)}`
                    : mandate.intervalLabel === "Per purchase"
                      ? `Agent-delegated · ${shortDate(mandate.expiresAt)}`
                      : "One-time authorization";
              return (
                <article
                  key={mandate.id}
                  className={`merchant-card ${selected ? "is-selected" : ""}`}
                  onClick={() => setSelectedId(mandate.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedId(mandate.id);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-pressed={selected}
                  aria-label={`Inspect ${merchant.name} mandate`}
                >
                  <header className="merchant-card__head">
                    <MerchantMark merchantId={merchant.id} size="md" />
                    <div>
                      <strong>{merchant.name}</strong>
                      <span>{merchant.product}</span>
                    </div>
                    <button
                      type="button"
                      className="card-edit"
                      aria-label={`Edit ${merchant.name} mandate`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedId(mandate.id);
                        if (typeof window !== "undefined") {
                          window.dispatchEvent(
                            new CustomEvent("mandate:open-edit", { detail: { id: mandate.id } }),
                          );
                        }
                      }}
                    >
                      <Sparkles size={15} />
                    </button>
                  </header>

                  <div className="merchant-card__body">
                    <span className="card-caption">
                      {mandate.status === "paused"
                        ? `Paused · next ${shortDate(mandate.nextCharge)}`
                        : caption}
                    </span>
                    <FinancialFigure
                      value={mandate.maxAmount}
                      decimals={2}
                      className="card-figure"
                      showCurrency={false}
                    />
                  </div>

                  <footer className="merchant-card__foot">
                    <StatusPill status={mandate.status} />
                    <div className="card-actions">
                      {mandate.status === "active" && (
                        <button
                          type="button"
                          className="card-text-action"
                          onClick={async (event) => {
                            event.stopPropagation();
                            try {
                              await pauseMandate(mandate.id);
                              setNotice(`${merchant.name} future charges are paused.`);
                            } catch (error) {
                              setNotice(error instanceof Error ? error.message : "Could not pause this mandate.");
                            }
                          }}
                        >
                          <Pause size={13} /> Pause
                        </button>
                      )}
                      {mandate.status === "paused" && (
                        <button
                          type="button"
                          className="card-text-action"
                          onClick={async (event) => {
                            event.stopPropagation();
                            try {
                              await resumeMandate(mandate.id);
                              setNotice(`${merchant.name} payments resumed.`);
                            } catch (error) {
                              setNotice(error instanceof Error ? error.message : "Could not resume this mandate.");
                            }
                          }}
                        >
                          <Play size={13} /> Resume
                        </button>
                      )}
                      {mandate.status === "pending_activation" && (
                        <Link
                          href={`/checkout/${merchant.id}`}
                          className="card-text-action"
                          onClick={(event) => event.stopPropagation()}
                        >
                          Activate <ArrowUpRight size={13} />
                        </Link>
                      )}
                      <button
                        type="button"
                        className={`card-check ${selected ? "is-active" : ""}`}
                        aria-label={`Select ${merchant.name} mandate`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedId(mandate.id);
                        }}
                      >
                        <Check size={17} strokeWidth={2.8} />
                      </button>
                    </div>
                  </footer>
                </article>
              );
            })}
          </aside>
        </section>
      ) : (
        <section className="dashboard-empty">
          <span className="empty-icon">
            <Grid2X2 size={22} />
          </span>
          <h2>No mandates in this view.</h2>
          <p>Create a payment code for a verified merchant, or switch back to all active mandates.</p>
          <div className="empty-actions">
            <button type="button" className="btn btn-lime" onClick={openMandateDrawer}>
              <Plus size={16} /> Create payment code
            </button>
            <button type="button" className="btn btn-dark-ghost" onClick={() => setFilter("All")}>
              View all mandates
            </button>
          </div>
        </section>
      )}

      <section className="dashboard-footline">
        <span>
          <i className="online-dot" /> {live ? "Stellar testnet ledger" : "Stellar testnet demo ledger"}
        </span>
        <span>
          {state.mandates.filter((mandate) => mandate.status === "active").length} active mandates ·{" "}
          {money(state.vault.available, 2)} USDC available
        </span>
      </section>
    </AppShell>
  );
}

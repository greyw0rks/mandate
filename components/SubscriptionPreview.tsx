"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Check } from "lucide-react";
import { Avatar, FinancialFigure, MandateLogo, MerchantMark, StatusPill } from "./Brand";
import { MandateInspector } from "./MandateInspector";
import { useMandate } from "@/lib/store";
import { useWallet } from "@/lib/wallet";
import { money, shortAddress, shortDate } from "@/lib/format";

const PREVIEW_IDS = ["mdt_reel_01", "mdt_quill_01", "mdt_stack_01"];

export function SubscriptionPreview() {
  const { state, mode, chain } = useMandate();
  const { wallet } = useWallet();
  const [selectedId, setSelectedId] = useState("mdt_reel_01");
  const preferred = PREVIEW_IDS.map((id) => state.mandates.find((item) => item.id === id)).filter(
    (item): item is NonNullable<typeof item> => Boolean(item),
  );
  const nonAgent = state.mandates.filter((item) => !item.agentId);
  const mandates = preferred.length > 0 ? preferred : (nonAgent.length > 0 ? nonAgent : state.mandates).slice(0, 3);
  const selected = mandates.find((item) => item.id === selectedId) ?? mandates[0];
  const selectedMerchant = state.merchants.find((item) => item.id === selected?.merchantId);
  const utilization = Math.min(99, Math.round((state.metrics.monthlyCommitments / 2500) * 100));
  const customerShort =
    wallet
      ? shortAddress(wallet.address)
      : mode === "live" && chain?.customerAddress
        ? shortAddress(chain.customerAddress)
        : "GAY7…4K2P";

  if (!selected || !selectedMerchant) return null;

  return (
    <div className="preview-wrap">
      <div className="preview-shell">
        <header className="preview-topbar">
          <MandateLogo href="" compact className="preview-logo" />
          <nav className="preview-nav" aria-hidden="true">
            <span data-active="true">Overview</span>
            <span>Mandates</span>
            <span>Activity</span>
            <span>Vault</span>
            <span>Agents</span>
            <span>Settlements</span>
          </nav>
          <div className="preview-profile">
            <Avatar size={34} />
            <span>
              <strong>Anshika Khola</strong>
              <small>{customerShort} · Testnet</small>
            </span>
          </div>
        </header>

        <div className="preview-head">
          <div className="preview-title-wrap">
            <h3>
              Automatic
              <br />
              Payments
            </h3>
            <div
              className="utilization-ring utilization-ring--small"
              style={{ "--progress": `${utilization * 3.6}deg` } as React.CSSProperties}
            >
              <div className="utilization-ring__inner">
                <strong>{utilization}%</strong>
                <span>committed</span>
              </div>
            </div>
          </div>
          <div className="preview-metrics">
            <div>
              <span>Available balance</span>
              <FinancialFigure value={state.vault.available} showCurrency={false} />
            </div>
            <div>
              <span>Monthly commitments</span>
              <FinancialFigure value={state.metrics.monthlyCommitments} showCurrency={false} />
            </div>
            <div>
              <span>Paid this month</span>
              <FinancialFigure value={state.metrics.paidThisMonth} showCurrency={false} />
            </div>
          </div>
        </div>

        <div className="preview-filter-row">
          <div className="preview-pills" aria-hidden="true">
            <span data-active="true">All</span>
            <span>Entertainment</span>
            <span>Software</span>
            <span>Infrastructure</span>
            <span>Agents</span>
            <span>Paused</span>
          </div>
          <Link href="/app" className="preview-open">
            Open full dashboard <ArrowUpRight size={14} />
          </Link>
        </div>

        <div className="preview-grid">
          <MandateInspector mandate={selected} merchant={selectedMerchant} dense />
          <div className="preview-cards">
            {mandates.map((mandate) => {
              const merchant = state.merchants.find((item) => item.id === mandate.merchantId);
              if (!merchant) return null;
              const active = mandate.id === selected.id;
              return (
                <button
                  key={mandate.id}
                  type="button"
                  className={`preview-card ${active ? "is-selected" : ""}`}
                  onClick={() => setSelectedId(mandate.id)}
                  aria-pressed={active}
                >
                  <span className="preview-card-head">
                    <MerchantMark merchantId={merchant.id} size="md" />
                    <span>
                      <strong>{merchant.name}</strong>
                      <small>{merchant.product}</small>
                    </span>
                    <span className={`preview-check ${active ? "is-active" : ""}`}>
                      <Check size={14} strokeWidth={3} />
                    </span>
                  </span>
                  <span className="preview-card-caption">
                    {mandate.intervalLabel}, every {shortDate(mandate.nextCharge)}
                  </span>
                  <span className="preview-card-foot">
                    <FinancialFigure value={mandate.maxAmount} decimals={2} showCurrency={false} />
                    <StatusPill status={mandate.status} />
                  </span>
                </button>
              );
            })}
            <div className="preview-card-note">
              <span>
                <i className="online-dot" /> Live preview
              </span>
              <small>
                {money(state.vault.available, 2)} USDC available across your vault.
              </small>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

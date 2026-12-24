"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleDollarSign,
  Layers3,
  Play,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { MerchantMark } from "./Brand";
import { demoHash } from "@/lib/data";
import { money, shortHash } from "@/lib/format";

const GROUPS = [
  { merchantId: "reel", name: "ReelRank", count: 25, amount: 375, per: 15 },
  { merchantId: "quill", name: "Quill", count: 15, amount: 225, per: 15 },
  { merchantId: "stack", name: "Stack", count: 10, amount: 150, per: 15 },
];

type Phase = "stacked" | "settling" | "settled";

export function SettlementDemo() {
  const [phase, setPhase] = useState<Phase>("stacked");
  const [runKey, setRunKey] = useState(0);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const consolidate = () => {
    if (timer.current) window.clearTimeout(timer.current);
    if (phase === "settled") {
      setPhase("stacked");
      setRunKey((value) => value + 1);
      return;
    }
    setPhase("settling");
    timer.current = window.setTimeout(() => setPhase("settled"), 1050);
  };

  const replay = () => {
    if (timer.current) window.clearTimeout(timer.current);
    setPhase("stacked");
    setRunKey((value) => value + 1);
  };

  const batchHash = demoHash("settlement:0042", 64);

  return (
    <div className="settlement-demo">
      <div className="settlement-stage" data-phase={phase}>
        <div className="settlement-stage-head">
          <div>
            <span className="settlement-stage-kicker">
              <i className="online-dot" /> Illustrative batch #0042
            </span>
            <strong>
              {phase === "settled"
                ? "750.00 USDC distributed in one payout transaction"
                : phase === "settling"
                  ? "Consolidating 50 confirmed charges into 3 payouts"
                  : "50 confirmed charges gathering into 3 merchant stacks"}
            </strong>
          </div>
          <button
            type="button"
            className="settlement-replay"
            onClick={replay}
            aria-label="Replay settlement accumulation"
          >
            <RefreshCw size={14} /> Replay
          </button>
        </div>

        <div className="settlement-tiles" key={runKey} aria-hidden="true">
          {GROUPS.map((group, groupIndex) => (
            <div className="receipt-column" key={group.merchantId}>
              <div className="receipt-stack">
                {Array.from({ length: group.count }).map((_, index) => {
                  const drift = ((index * 13 + groupIndex * 7) % 21) - 10;
                  const scatterX = ((index * 37 + groupIndex * 53) % 240) - 120;
                  const scatterY = 40 + ((index * 29 + groupIndex * 19) % 130);
                  const rotation = ((index * 17 + groupIndex * 11) % 16) - 8;
                  return (
                    <span
                      key={index}
                      className="receipt-tile"
                      style={
                        {
                          "--i": index,
                          "--dx": `${drift}px`,
                          "--sx": `${scatterX}px`,
                          "--sy": `${scatterY}px`,
                          "--rot": `${rotation}deg`,
                          "--delay": `${Math.min(index * 0.025 + groupIndex * 0.08, 0.88)}s`,
                        } as React.CSSProperties
                      }
                    >
                      <strong>{group.per}</strong>
                      <small>{group.name.slice(0, 2).toUpperCase()}</small>
                    </span>
                  );
                })}
              </div>
              <div className="receipt-column-label">
                <span className="receipt-column-mark">
                  <MerchantMark merchantId={group.merchantId} size="sm" />
                </span>
                <div>
                  <strong>{group.name}</strong>
                  <small>{group.count} receipts · {group.amount} USDC</small>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="settlement-payout-card" aria-hidden={phase !== "settled"}>
          <div className="payout-card-top">
            <span className="payout-icon">
              <Check size={18} strokeWidth={3} />
            </span>
            <div>
              <span>Consolidated settlement</span>
              <strong>Batch #0042 · paid</strong>
            </div>
            <span className="payout-status">Settled</span>
          </div>
          <div className="payout-card-amount">
            <span>Total paid value</span>
            <strong>
              750.00 <small>USDC</small>
            </strong>
          </div>
          <div className="payout-card-grid">
            {GROUPS.map((group) => (
              <div key={group.merchantId}>
                <span>{group.name}</span>
                <strong>{group.amount} USDC</strong>
              </div>
            ))}
            <div>
              <span>Payout transactions</span>
              <strong>1</strong>
            </div>
            <div>
              <span>Merchants paid</span>
              <strong>3</strong>
            </div>
            <div>
              <span>Adjustments</span>
              <strong>0 USDC</strong>
            </div>
          </div>
          <div className="payout-card-foot">
            <code>tx {shortHash(batchHash)}</code>
            <span>
              <ShieldCheck size={13} /> Verified against confirmed obligations
            </span>
          </div>
        </div>
      </div>

      <aside className="settlement-side">
        <div className="settlement-table-wrap">
          <table className="settlement-table">
            <thead>
              <tr>
                <th>Merchant</th>
                <th>Payments</th>
                <th>Outstanding</th>
              </tr>
            </thead>
            <tbody>
              {GROUPS.map((group) => (
                <tr key={group.merchantId}>
                  <td>
                    <span className="settlement-merchant-cell">
                      <MerchantMark merchantId={group.merchantId} size="sm" />
                      <strong>{group.name}</strong>
                    </span>
                  </td>
                  <td>{group.count}</td>
                  <td>{group.amount} USDC</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td>50</td>
                <td>750 USDC</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <p className="settlement-copy">
          Every payment is independently verified. Merchant balances can be paid out together
          according to an agreed settlement schedule.
        </p>

        <div className="settlement-distinction">
          <div>
            <span className="distinction-icon"><CircleDollarSign size={16} /></span>
            <p>
              <strong>Charge transactions</strong>
              Debit a customer&apos;s vault and credit one merchant entitlement.
            </p>
          </div>
          <ArrowRight size={16} className="distinction-arrow" />
          <div>
            <span className="distinction-icon distinction-icon--lime"><Layers3 size={16} /></span>
            <p>
              <strong>Payout transactions</strong>
              Move consolidated merchant entitlements to registered settlement addresses.
            </p>
          </div>
        </div>

        <div className="settlement-actions">
          <button
            type="button"
            className="btn btn-lime"
            onClick={consolidate}
          >
            {phase === "settled" ? (
              <>
                <Play size={16} /> Replay consolidation
              </>
            ) : phase === "settling" ? (
              <>
                <RefreshCw size={16} /> Consolidating…
              </>
            ) : (
              <>
                <Layers3 size={16} /> Preview consolidation
              </>
            )}
          </button>
          <Link href="/settlement" className="btn btn-dark-ghost">
            Open Settlement Explorer <ArrowUpRight size={16} />
          </Link>
        </div>
        <span className="settlement-note">
          Illustrative landing preview. The Settlement Explorer derives every amount from the live
          active ledger.
        </span>
      </aside>
    </div>
  );
}

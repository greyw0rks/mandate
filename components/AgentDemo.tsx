"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowUpRight,
  Ban,
  Bot,
  CheckCircle2,
  CircleSlash2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { money } from "@/lib/format";

type DemoObject = {
  id: number;
  label: string;
  amount: number;
  tone: "cream" | "lime" | "sage";
};

type DemoResult = {
  status: "approved" | "declined" | "idle";
  title: string;
  reason: string;
};

const BUDGET = 50;
const PER_TX = 15;

const INITIAL_OBJECTS: DemoObject[] = [
  { id: 1, label: "Stack", amount: 5, tone: "lime" },
  { id: 2, label: "Quill", amount: 10, tone: "cream" },
];

export function AgentDemo() {
  const [objects, setObjects] = useState<DemoObject[]>(INITIAL_OBJECTS);
  const [spent, setSpent] = useState(15);
  const [revoked, setRevoked] = useState(false);
  const [blocked, setBlocked] = useState<{ label: string; amount: number } | null>(null);
  const [result, setResult] = useState<DemoResult>({
    status: "idle",
    title: "Agent is ready",
    reason:
      "Run a purchase to see the budget enclosure accept it or stop it at the boundary.",
  });

  const remaining = BUDGET - spent;

  const purchase = (merchant: "Stack" | "Quill" | "ReelRank", amount: number) => {
    setBlocked(null);
    if (revoked) {
      setResult({
        status: "declined",
        title: "Agent authority revoked",
        reason: "The owner revoked this agent. No new purchase can be authorized.",
      });
      return;
    }
    if (merchant === "ReelRank") {
      setBlocked({ label: "ReelRank", amount });
      setResult({
        status: "declined",
        title: "Merchant outside the allowlist",
        reason: "ReelRank is not one of the categories or merchants this agent may use.",
      });
      return;
    }
    if (amount > remaining) {
      setBlocked({ label: merchant, amount });
      setResult({
        status: "declined",
        title: "Monthly budget would be exceeded",
        reason: `Only ${money(remaining, 2)} USDC remains this month. The request for ${money(amount, 2)} USDC stopped at the enclosure boundary.`,
      });
      return;
    }
    if (amount > PER_TX) {
      setBlocked({ label: merchant, amount });
      setResult({
        status: "declined",
        title: "Per-transaction limit exceeded",
        reason: `${money(amount, 2)} USDC is above this agent's ${money(PER_TX, 2)} USDC individual limit.`,
      });
      return;
    }
    const tone: DemoObject["tone"] = merchant === "Stack" ? "lime" : "cream";
    setObjects((items) => [
      ...items,
      { id: Date.now(), label: merchant, amount, tone },
    ]);
    setSpent((value) => value + amount);
    setResult({
      status: "approved",
      title: "Purchase approved",
      reason: `${merchant} was paid ${money(amount, 2)} USDC inside the ${money(BUDGET, 2)} USDC monthly budget.`,
    });
  };

  const revoke = () => {
    setRevoked(true);
    setBlocked(null);
    setResult({
      status: "declined",
      title: "Delegated authority revoked",
      reason: "The agent and every child mandate are now blocked from future charges.",
    });
  };

  const reset = () => {
    setObjects(INITIAL_OBJECTS);
    setSpent(15);
    setRevoked(false);
    setBlocked(null);
    setResult({
      status: "idle",
      title: "Agent is ready",
      reason:
        "Run a purchase to see the budget enclosure accept it or stop it at the boundary.",
    });
  };

  return (
    <div className="agent-demo">
      <div className="agent-demo-copy">
        <div className="agent-permission-card">
          <span className="agent-permission-icon">
            <ShieldCheck size={18} />
          </span>
          <p>
            Allow my coding agent to spend up to <strong>50 USDC monthly</strong> on hosting,
            storage and development tools. Require approval for purchases above{" "}
            <strong>15 USDC</strong>.
          </p>
          <span className="agent-permission-foot">
            <Bot size={15} /> Kite · Coding agent · GA7K…Q2LM
          </span>
        </div>

        <div className="agent-budget-line">
          <div className="agent-budget-copy">
            <span>Monthly budget</span>
            <strong>
              {money(spent, 0)} <small>/ {money(BUDGET, 0)} USDC</small>
            </strong>
          </div>
          <div className="agent-budget-bar">
            <span style={{ width: `${Math.min(100, (spent / BUDGET) * 100)}%` }} />
          </div>
          <span className="agent-budget-remaining">
            {revoked ? "Blocked" : `${money(remaining, 0)} USDC remaining`}
          </span>
        </div>

        <div className="agent-demo-actions">
          <button
            type="button"
            className="agent-action agent-action--primary"
            onClick={() => purchase("Stack", 5)}
            disabled={revoked}
          >
            <CheckCircle2 size={16} />
            <span>
              <strong>Buy Stack hosting</strong>
              <small>5 USDC · Approved merchant</small>
            </span>
          </button>
          <button
            type="button"
            className="agent-action"
            onClick={() => purchase("ReelRank", 15)}
            disabled={revoked}
          >
            <Ban size={16} />
            <span>
              <strong>Try ReelRank Plus</strong>
              <small>15 USDC · Unauthorized merchant</small>
            </span>
          </button>
          <button
            type="button"
            className="agent-action"
            onClick={() => purchase("Stack", 20)}
            disabled={revoked}
          >
            <ShieldAlert size={16} />
            <span>
              <strong>Try Stack annual</strong>
              <small>20 USDC · Above individual limit</small>
            </span>
          </button>
          <button
            type="button"
            className="agent-action"
            onClick={() => purchase("Stack", 40)}
            disabled={revoked}
          >
            <XCircle size={16} />
            <span>
              <strong>Exceed monthly budget</strong>
              <small>40 USDC · Outside total budget</small>
            </span>
          </button>
          <button
            type="button"
            className="agent-action agent-action--danger"
            onClick={revoke}
            disabled={revoked}
          >
            <CircleSlash2 size={16} />
            <span>
              <strong>{revoked ? "Agent revoked" : "Revoke agent"}</strong>
              <small>{revoked ? "No future charges" : "Disable all child mandates"}</small>
            </span>
          </button>
          {revoked && (
            <button type="button" className="agent-reset" onClick={reset}>
              Reset demonstration
            </button>
          )}
        </div>

        <p className="agent-scripted-note">
          Scripted demonstration. The full agent console uses the same enforcement logic against
          the active ledger.
        </p>
        <div className="agent-demo-links">
          <Link href="/agents" className="btn btn-lime">
            Open agent console <ArrowUpRight size={16} />
          </Link>
          <Link href="/docs#agents" className="btn btn-dark-ghost">
            Agent SDK
          </Link>
        </div>
      </div>

      <div className="agent-stage">
        <div className="agent-stage-head">
          <span>
            <i className="online-dot" /> Permission boundary
          </span>
          <span className="agent-stage-mode">3D rule visualization</span>
        </div>
        <div className="agent-cage-scene">
          <div className={`agent-cage ${revoked ? "is-revoked" : ""}`}>
            <span className="cage-face cage-back" />
            <span className="cage-face cage-left" />
            <span className="cage-face cage-right" />
            <span className="cage-face cage-bottom" />
            <span className="cage-face cage-top" />
            {objects.map((object, index) => (
              <span
                key={object.id}
                className={`agent-block agent-block--${object.tone}`}
                style={
                  {
                    "--bx": `${-58 + ((index * 47) % 118)}px`,
                    "--bz": `${-32 + ((index * 29) % 64)}px`,
                    "--by": `${Math.floor(index / 3) * -22}px`,
                    "--delay": `${(index % 4) * 0.04}s`,
                  } as React.CSSProperties
                }
                title={`${object.label} · ${object.amount} USDC`}
              >
                <strong>{object.label.slice(0, 4)}</strong>
                <small>{object.amount}</small>
              </span>
            ))}
            {blocked && (
              <span className="agent-block agent-block--blocked" title={`Blocked: ${blocked.label}`}>
                <strong>Stop</strong>
                <small>{blocked.amount}</small>
              </span>
            )}
          </div>
          <div className="agent-stage-floor" aria-hidden="true" />
        </div>

        <div className={`agent-result agent-result--${result.status}`} role="status" aria-live="polite">
          <span className="agent-result-icon">
            {result.status === "approved" ? (
              <CheckCircle2 size={20} />
            ) : result.status === "declined" ? (
              <XCircle size={20} />
            ) : (
              <Bot size={20} />
            )}
          </span>
          <div>
            <strong>{result.title}</strong>
            <p>{result.reason}</p>
          </div>
        </div>

        <div className="agent-ledger-strip">
          <div>
            <span>Budget used</span>
            <strong>{Math.round((spent / BUDGET) * 100)}%</strong>
          </div>
          <div>
            <span>Remaining</span>
            <strong>{money(remaining, 2)} USDC</strong>
          </div>
          <div>
            <span>Approvals</span>
            <strong>{objects.length}</strong>
          </div>
          <div>
            <span>Status</span>
            <strong>{revoked ? "Revoked" : "Active"}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

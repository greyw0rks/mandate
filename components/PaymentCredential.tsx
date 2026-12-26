"use client";

import { useEffect, useRef, useState } from "react";
import { Check, LockKeyhole, ShieldCheck } from "lucide-react";
import { MandateMark } from "./Brand";
import { longDate } from "@/lib/format";

function expiryLabel(value: string) {
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

function Barcode({ seed }: { seed: string }) {
  const digits = seed.replace(/\D/g, "").padEnd(16, "0");
  const bars: { x: number; width: number }[] = [];
  let x = 0;
  for (let i = 0; i < 44; i += 1) {
    const digit = Number(digits[i % digits.length]);
    const width = 1 + ((digit + i * 3) % 3);
    bars.push({ x, width });
    x += width + 1 + ((digit + i) % 2);
  }
  return (
    <svg
      className="credential-barcode"
      viewBox={`0 0 ${Math.max(x, 1)} 24`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {bars.map((bar, index) => (
        <rect
          key={`${bar.x}-${index}`}
          x={bar.x}
          y={index % 7 === 0 ? 2 : 0}
          width={bar.width}
          height={index % 7 === 0 ? 22 : 24}
          rx=".35"
          fill="currentColor"
        />
      ))}
    </svg>
  );
}

export function CredentialVisual({
  code = "8392 7192 4821 9302",
  merchantName = "ReelRank Plus",
  category = "Entertainment",
  amount = 15,
  intervalLabel = "Monthly",
  expiresAt = "2036-12-31",
  active = true,
  revealed = true,
  compact = false,
  tone = "cream",
}: {
  code?: string;
  merchantName?: string;
  category?: string;
  amount?: number;
  intervalLabel?: string;
  expiresAt?: string;
  active?: boolean;
  revealed?: boolean;
  compact?: boolean;
  tone?: "cream" | "olive";
}) {
  const shownCode = revealed
    ? code
    : code
        .split(" ")
        .map((chunk) => "••••")
        .join(" ");
  return (
    <div
      className={`credential-card credential-card--${tone} ${compact ? "credential-card--compact" : ""}`}
    >
      <div className="credential-edge" aria-hidden="true" />
      <div className="credential-grain" aria-hidden="true" />
      <div className="credential-top">
        <div className="credential-brand">
          <span className="credential-logo">
            <MandateMark size={27} />
          </span>
          <span>MANDATE</span>
        </div>
        <span className={`credential-status ${active ? "is-active" : "is-inactive"}`}>
          <i />
          {active ? "Active" : "Inactive"}
        </span>
      </div>

      <div className="credential-merchant">
        <span className="credential-category">{category}</span>
        <h3>{merchantName}</h3>
        <span className="credential-interval">{intervalLabel}</span>
      </div>

      <div className="credential-number-wrap">
        <span className="credential-caption">Payment code</span>
        <div className={`credential-number ${!revealed ? "is-masked" : ""}`}>
          {shownCode}
        </div>
      </div>

      <div className="credential-meta">
        <div>
          <span>Maximum charge</span>
          <strong>
            {amount.toFixed(2)} <small>USDC</small>
          </strong>
        </div>
        <div>
          <span>Valid until</span>
          <strong>{expiryLabel(expiresAt)}</strong>
        </div>
      </div>

      {!compact && (
        <div className="credential-strip">
          <div className="credential-perforation" aria-hidden="true" />
          <div className="credential-strip-copy">
            <span className="credential-strip-label">
              <ShieldCheck size={14} /> Authorization strip
            </span>
            <Barcode seed={code} />
          </div>
          <div className="credential-strip-note">
            <LockKeyhole size={13} />
            <span>Customer approval required at activation</span>
          </div>
        </div>
      )}

      <div className="credential-seal" aria-hidden="true">
        <span className="seal-ring seal-ring--one" />
        <span className="seal-ring seal-ring--two" />
        <MandateMark size={34} />
        <span className="seal-check">
          <Check size={11} strokeWidth={3} />
        </span>
      </div>
    </div>
  );
}

export function HeroCredential() {
  const frameRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const handleMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || event.pointerType === "touch") return;
    const bounds = frameRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    setTilt({ x: y * -5.2, y: x * 7.5 });
  };

  return (
    <div
      ref={frameRef}
      className="credential-stage"
      onPointerMove={handleMove}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}
      style={
        {
          "--tilt-x": `${tilt.x}deg`,
          "--tilt-y": `${tilt.y}deg`,
        } as React.CSSProperties
      }
    >
      <div className="credential-aura" aria-hidden="true" />
      <div className="credential-shadow" aria-hidden="true" />
      <div ref={cardRef} className="credential-tilt">
        <CredentialVisual />
      </div>
      <div className="credential-float-note credential-float-note--top">
        <span className="float-note-icon">
          <ShieldCheck size={15} />
        </span>
        <span>
          <strong>No charge without permission</strong>
          <small>Enforced by the mandate</small>
        </span>
      </div>
      <div className="credential-float-note credential-float-note--bottom">
        <span className="float-note-dot" />
        <span>
          <strong>15.00 USDC cap</strong>
          <small>Renews monthly · 2036</small>
        </span>
      </div>
    </div>
  );
}

export function ExpiryText({ value }: { value: string }) {
  return <span>{longDate(value)}</span>;
}

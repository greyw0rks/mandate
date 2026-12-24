"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { MandateStatus } from "@/lib/types";

export function MandateMark({ className = "", size = 34 }: { className?: string; size?: number }) {
  return (
    <svg
      className={className}
      width={size}
      height={size * 0.82}
      viewBox="0 0 44 36"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5.5 30V16.2C5.5 9.3 12.7 6.5 17.5 11.2L22 15.7L26.5 11.2C31.3 6.5 38.5 9.3 38.5 16.2V30"
        stroke="currentColor"
        strokeWidth="3.3"
        strokeLinecap="round"
      />
      <path
        d="M5.5 30V20.5C5.5 14.9 12.2 12.3 16.4 16.4L22 22L27.6 16.4C31.8 12.3 38.5 14.9 38.5 20.5V30"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity=".55"
      />
      <circle cx="5.5" cy="30" r="2.4" fill="currentColor" />
      <circle cx="22" cy="22" r="2.4" fill="currentColor" />
      <circle cx="38.5" cy="30" r="2.4" fill="currentColor" />
    </svg>
  );
}

export function MandateLogo({
  tone = "light",
  href = "/",
  compact = false,
  className = "",
}: {
  tone?: "light" | "dark";
  href?: string;
  compact?: boolean;
  className?: string;
}) {
  const content = (
    <>
      <span className={`brand-mark brand-mark--${tone}`}>
        <MandateMark size={30} />
      </span>
      {!compact && <span className="brand-word">mandate</span>}
    </>
  );
  if (!href) {
    return <span className={`brand ${className}`}>{content}</span>;
  }
  return (
    <Link href={href} className={`brand ${className}`} aria-label="MANDATE home">
      {content}
    </Link>
  );
}

export function MerchantMark({
  merchantId,
  size = "md",
  tone = "light",
}: {
  merchantId: string;
  size?: "sm" | "md" | "lg";
  tone?: "light" | "dark";
}) {
  const icon =
    merchantId === "reel" ? (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect x="5" y="7" width="22" height="18" rx="4" stroke="currentColor" strokeWidth="2" />
        <path d="M13.5 11.7V20.3L20.2 16L13.5 11.7Z" fill="currentColor" />
        <path d="M5 12.5H9M5 19.5H9M23 12.5H27M23 19.5H27" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    ) : merchantId === "quill" ? (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M24.7 6.8C18 7.5 12.2 11.6 10.2 17.2C9.1 20.4 10 23.4 12 25.2L20.8 16.4"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M10.2 17.2C13.4 17.5 16.4 16.8 18.7 15.3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M9 26.2L7 28.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ) : (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path d="M6 9.5L16 5L26 9.5L16 14L6 9.5Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
        <path d="M6 15.5L16 20L26 15.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M6 21L16 25.5L26 21" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="16" cy="19.7" r="2.2" fill="currentColor" />
      </svg>
    );
  const label =
    merchantId === "reel" ? "ReelRank" : merchantId === "quill" ? "Quill" : "Stack";
  return (
    <span
      className={`merchant-mark merchant-mark--${size} merchant-mark--${tone} merchant-mark--${merchantId}`}
      aria-label={label}
    >
      {icon}
    </span>
  );
}

export function Avatar({
  name = "Anshika Khola",
  size = 42,
  className = "",
}: {
  name?: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={`avatar ${className}`}
      style={{ width: size, height: size }}
      aria-label={name}
      title={name}
    >
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <linearGradient id="avatar-bg" x1="8" y1="2" x2="58" y2="64" gradientUnits="userSpaceOnUse">
            <stop stopColor="#E9E6D7" />
            <stop offset="1" stopColor="#9DB083" />
          </linearGradient>
          <linearGradient id="avatar-skin" x1="25" y1="16" x2="43" y2="43" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F2CFAC" />
            <stop offset="1" stopColor="#C88F6B" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="32" fill="url(#avatar-bg)" />
        <path d="M9 64C10 50 18 43 32 43C46 43 54 50 55 64" fill="#1F3325" />
        <path d="M21 43C22 38 25 35 32 35C39 35 42 38 43 43L41 56H23L21 43Z" fill="#F4EEDC" />
        <path d="M23 22C23 14 29 10 34 10C42 10 45 17 44 25C43 34 38 40 32 40C26 40 22 34 22 27L23 22Z" fill="url(#avatar-skin)" />
        <path d="M19 28C17 16 24 8 34 8C44 8 49 16 46 28C44 24 43 19 40 17C35 14 30 15 26 18C24 20 22 24 21 29L19 28Z" fill="#251A16" />
        <path d="M19 28C18 34 19 39 22 42C20 36 21 31 23 27L19 28Z" fill="#251A16" />
        <path d="M45 27C47 33 46 39 43 42C45 36 44 31 42 26L45 27Z" fill="#251A16" />
        <path d="M27 26.5C28.5 25.7 30.5 25.7 32 26.5M35 26.5C36.5 25.7 38.5 25.7 40 26.5" stroke="#4A2B20" strokeWidth="1.3" strokeLinecap="round" />
        <path d="M29 32C31 33.4 34 33.4 36 32" stroke="#A55F52" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function FinancialFigure({
  value,
  decimals = 0,
  currency = "USDC",
  className = "",
  showCurrency = true,
}: {
  value: number;
  decimals?: number;
  currency?: string;
  className?: string;
  showCurrency?: boolean;
}) {
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
  return (
    <span className={`financial-figure ${className}`}>
      <span className="financial-number">{formatted}</span>
      <span className="financial-currency">$</span>
      {showCurrency && <span className="financial-code">{currency}</span>}
    </span>
  );
}

export function StatusPill({
  status,
  children,
}: {
  status: MandateStatus | "settled" | "pending settlement" | "pending" | "failed";
  children?: ReactNode;
}) {
  const label =
    children ??
    ({
      active: "Active",
      paused: "Paused",
      pending_activation: "Awaiting activation",
      revoked: "Revoked",
      expired: "Expired",
      completed: "Completed",
      settled: "Settled",
      pending: "Pending",
      "pending settlement": "Pending settlement",
      failed: "Failed",
    }[status] ??
      status);
  return (
    <span className={`status-pill status-pill--${String(status).replace(/\s+/g, "-")}`}>
      <span className="status-dot" />
      {label}
    </span>
  );
}

export function SectionTitle({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <h2 className={`section-title ${className}`}>{children}</h2>;
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowUpRight,
  Bot,
  ChevronDown,
  CircleDollarSign,
  Copy,
  CreditCard,
  Home,
  Layers,
  LayoutDashboard,
  Network,
  Plus,
  ReceiptText,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Sparkles,
  UserRound,
  Vault as VaultIcon,
  WalletCards,
  X,
} from "lucide-react";
import { Avatar, MandateLogo } from "./Brand";
import { OPEN_CREATE_EVENT } from "@/lib/events";
import { useMandate } from "@/lib/store";
import { MandateDrawer } from "./MandateDrawer";

export interface ShellNavItem {
  label: string;
  href: string;
  icon?: ReactNode;
}

export const CONSUMER_NAV: ShellNavItem[] = [
  { label: "Overview", href: "/app", icon: <LayoutDashboard size={16} /> },
  { label: "Mandates", href: "/app/mandates", icon: <WalletCards size={16} /> },
  { label: "Activity", href: "/app/activity", icon: <Activity size={16} /> },
  { label: "Vault", href: "/app/vault", icon: <VaultIcon size={16} /> },
  { label: "Agents", href: "/agents", icon: <Bot size={16} /> },
  { label: "Settlements", href: "/settlement", icon: <CircleDollarSign size={16} /> },
];

export const MERCHANT_NAV: ShellNavItem[] = [
  { label: "Overview", href: "/merchant", icon: <LayoutDashboard size={16} /> },
  { label: "Payments", href: "/merchant#payments", icon: <ReceiptText size={16} /> },
  { label: "Checkout", href: "/checkout/reel", icon: <CreditCard size={16} /> },
  { label: "Settlements", href: "/settlement", icon: <CircleDollarSign size={16} /> },
  { label: "Developers", href: "/developers", icon: <Layers size={16} /> },
];

export const DEVELOPER_NAV: ShellNavItem[] = [
  { label: "Overview", href: "/developers", icon: <LayoutDashboard size={16} /> },
  { label: "API keys", href: "/developers#keys", icon: <ShieldCheck size={16} /> },
  { label: "Webhooks", href: "/developers#webhooks", icon: <Network size={16} /> },
  { label: "Checkout", href: "/checkout/reel", icon: <CreditCard size={16} /> },
  { label: "Settlement", href: "/settlement", icon: <CircleDollarSign size={16} /> },
];

export function AppShell({
  children,
  navItems = CONSUMER_NAV,
  profileName = "Anshika Khola",
  profileMeta,
  showBottomNav = true,
  className = "",
}: {
  children: ReactNode;
  navItems?: ShellNavItem[];
  profileName?: string;
  profileMeta?: string;
  showBottomNav?: boolean;
  className?: string;
}) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { resetDemo, mode, chain } = useMandate();
  const live = mode === "live";
  const customerAddress = chain?.customerAddress ?? "";
  const shortCustomer = customerAddress
    ? `${customerAddress.slice(0, 4)}…${customerAddress.slice(-4)}`
    : null;
  const displayedMeta =
    profileMeta ?? (live && shortCustomer ? `${shortCustomer} · Testnet` : "GAY7…4K2P · Testnet");
  const copyAddress = live ? customerAddress : "GAY7MANDATE4K2P";

  useEffect(() => {
    const open = () => setDrawerOpen(true);
    window.addEventListener(OPEN_CREATE_EVENT, open);
    return () => window.removeEventListener(OPEN_CREATE_EVENT, open);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);

  const isActive = (href: string) => {
    const clean = href.split("#")[0];
    if (clean === "/app") return pathname === "/app";
    if (clean === "/merchant") return pathname === "/merchant";
    if (clean === "/developers") return pathname === "/developers";
    return pathname === clean || pathname.startsWith(`${clean}/`);
  };

  return (
    <div className={`forest-stage ${className}`}>
      <div className="forest-orb forest-orb--a" aria-hidden="true" />
      <div className="forest-orb forest-orb--b" aria-hidden="true" />
      <div className="app-shell app-shell--dashboard">
        <header className="app-topbar">
          <MandateLogo href={showBottomNav ? "/app" : "/"} className="app-logo" />

          <nav className="app-nav" aria-label="Application">
            {navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="app-nav-link"
                  data-active={active}
                  aria-current={active ? "page" : undefined}
                >
                  {item.icon && <span className="app-nav-icon">{item.icon}</span>}
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="profile-wrap" ref={menuRef}>
            <div className="profile-cluster">
              <Avatar size={42} />
              <div className="profile-copy">
                <strong>{profileName}</strong>
                <span>
                  <i className="online-dot" />
                  {displayedMeta}
                </span>
              </div>
            </div>
            <button
              className="circle-button circle-button--ghost"
              type="button"
              aria-label="Account and display settings"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((value) => !value)}
            >
              <Settings2 size={18} />
            </button>
            {menuOpen && (
              <div className="profile-menu" role="menu">
                <div className="profile-menu__head">
                  <span className="menu-avatar">
                    <Avatar size={34} />
                  </span>
                  <div>
                    <strong>{profileName}</strong>
                    <span>{live ? "Stellar testnet customer" : "Demo ledger account"}</span>
                  </div>
                </div>
                <div className="profile-menu__row">
                  <span>Network</span>
                  <span className="menu-network">
                    <i className="online-dot" /> {live ? "Live testnet" : "Demo"}
                  </span>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    if (copyAddress) void navigator.clipboard?.writeText(copyAddress);
                  }}
                >
                  <Copy size={15} /> {live ? "Copy customer address" : "Copy wallet address"}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    window.dispatchEvent(new Event(OPEN_CREATE_EVENT));
                    setMenuOpen(false);
                  }}
                >
                  <Sparkles size={15} /> Create payment code
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={async () => {
                    await resetDemo();
                    setMenuOpen(false);
                  }}
                >
                  <RotateCcw size={15} /> {live ? "Refresh live ledger" : "Reset demo ledger"}
                </button>
                <Link href="/" role="menuitem" onClick={() => setMenuOpen(false)}>
                  <ArrowUpRight size={15} /> Back to landing page
                </Link>
              </div>
            )}
          </div>
        </header>

        <main className={`app-content ${className ? `${className}-content` : ""}`}>
          {children}
        </main>

        {showBottomNav && (
          <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
            <Link href="/app" className="mobile-nav-item" data-active={pathname === "/app"}>
              <Home size={19} />
              <span>Home</span>
            </Link>
            <Link href="/app/mandates" className="mobile-nav-item" data-active={pathname === "/app/mandates"}>
              <WalletCards size={19} />
              <span>Mandates</span>
            </Link>
            <button
              type="button"
              className="mobile-create"
              aria-label="Create a payment code"
              onClick={() => setDrawerOpen(true)}
            >
              <Plus size={24} />
            </button>
            <Link href="/app/activity" className="mobile-nav-item" data-active={pathname === "/app/activity"}>
              <Activity size={19} />
              <span>Activity</span>
            </Link>
            <button
              type="button"
              className="mobile-nav-item"
              onClick={() => setMenuOpen((value) => !value)}
            >
              <UserRound size={19} />
              <span>Profile</span>
            </button>
          </nav>
        )}
      </div>
      <MandateDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}

export function ShellNotice({
  children,
  onDismiss,
}: {
  children: ReactNode;
  onDismiss?: () => void;
}) {
  return (
    <div className="shell-notice" role="status">
      <span>{children}</span>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss notice">
          <X size={15} />
        </button>
      )}
    </div>
  );
}

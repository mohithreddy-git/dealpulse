"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  Brain,
  Briefcase,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { DealPulseWordmark } from "@/components/layout/wordmark";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  matchPrefix?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/workspace", label: "Sales Chat", icon: LayoutDashboard },
  { href: "/deals", label: "Deals", icon: Briefcase, matchPrefix: true },
  { href: "/interactions", label: "Interactions", icon: MessageSquarePlus },
  { href: "/intelligence", label: "Before / After", icon: Sparkles },
  { href: "/memory", label: "Memory", icon: Brain },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function WorkspaceShell({
  title,
  subtitle,
  hindsightConfigured,
  hindsightReachable,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  hindsightConfigured: boolean;
  hindsightReachable?: boolean;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setLoggingOut(false);
      router.replace("/login");
      router.refresh();
    }
  }

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const isCurrent = (item: NavItem) => {
    if (item.matchPrefix) {
      return pathname === item.href || pathname.startsWith(`${item.href}/`);
    }
    return pathname === item.href;
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F7F7F2] text-[#171916]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col border-r border-[#DDE0D7] bg-[#F7F7F2]">
        <div className="h-14 px-5 flex items-center border-b border-[#DDE0D7]">
          <DealPulseWordmark href="/" compact />
        </div>

        <nav aria-label="Primary" className="flex-1 px-3 py-4">
          <ul className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const active = isCurrent(item);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-2.5 px-3 py-2 text-sm rounded-xs border-l-2 transition-colors ${
                      active
                        ? "border-l-[#171916] bg-[#EAECE5] font-semibold text-[#171916]"
                        : "border-l-transparent text-[#595F56] hover:bg-[#EAECE5]/60 hover:text-[#171916]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="p-4 border-t border-[#DDE0D7] space-y-2.5">
          <div className="border border-[#DDE0D7] bg-[#EAECE5]/70 p-3 rounded-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#595F56]">
                Hindsight Engine
              </span>
              <span
                className={`h-2 w-2 rounded-full ${
                  hindsightReachable
                    ? "bg-[#237A52]"
                    : hindsightConfigured
                      ? "bg-[#9A6314]"
                      : "bg-[#C34B43]"
                }`}
                aria-hidden="true"
              />
            </div>
            <p className="mt-1 text-xs font-medium text-[#171916]">
              {hindsightReachable
                ? "Live Cloud Connected"
                : hindsightConfigured
                  ? "Configured (Unverified)"
                  : "Credentials Missing"}
            </p>
            <Link
              href="/settings"
              className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] underline underline-offset-2 text-[#171916]"
            >
              <Activity className="h-3 w-3" aria-hidden="true" />
              Inspect status
            </Link>
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 border-b border-[#DDE0D7] bg-[#F7F7F2]/95 backdrop-blur-xs px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-workspace-nav"
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              className="lg:hidden inline-flex items-center justify-center h-9 w-9 border border-[#DDE0D7] bg-[#EAECE5] text-[#171916] rounded-xs"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <div className="lg:hidden">
              <DealPulseWordmark href="/" compact />
            </div>
            <div className="hidden lg:block min-w-0">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#595F56] truncate">
                DealPulse Workspace / {title}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {actions}
            <button
              type="button"
              onClick={() => void logout()}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 border border-[#DDE0D7] bg-white px-2.5 py-1.5 text-xs font-medium rounded-xs hover:bg-[#EAECE5] disabled:opacity-55"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Logout</span>
            </button>
            <Link
              href="/interactions"
              className="inline-flex items-center gap-1.5 border border-[#171916] bg-[#C7F36B] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#171916] rounded-xs hover:bg-[#b8e858] transition-colors whitespace-nowrap"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xs:inline sm:inline">Log Interaction</span>
              <span className="sm:hidden">Log</span>
            </Link>
          </div>
        </header>

        {mobileOpen && (
          <nav
            id="mobile-workspace-nav"
            aria-label="Mobile Primary"
            className="lg:hidden border-b border-[#DDE0D7] bg-[#EAECE5] px-4 py-3"
          >
            <ul className="grid grid-cols-2 gap-1.5">
              {NAV_ITEMS.map((item) => {
                const active = isCurrent(item);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-2 px-3 py-2 text-sm rounded-xs border ${
                        active
                          ? "border-[#171916] bg-[#C7F36B] font-semibold text-[#171916]"
                          : "border-[#DDE0D7] bg-[#F7F7F2] text-[#171916]"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}

        <main id="main-content" className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          <div className="mb-6 pb-4 border-b border-[#DDE0D7] flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#171916]">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1 text-sm text-[#595F56] max-w-3xl">{subtitle}</p>
              )}
            </div>
            {!hindsightReachable && (
              <div className="border border-[#9A6314]/35 bg-[#9A6314]/10 px-3 py-1.5 rounded-xs text-xs text-[#7E4F0E] flex items-center gap-2">
                <span className="font-mono uppercase tracking-wider font-semibold">
                  {hindsightConfigured ? "Hindsight Check Needed" : "Hindsight Unconfigured"}
                </span>
                <Link href="/settings" className="underline font-medium">
                  Configure in Settings
                </Link>
              </div>
            )}
          </div>

          {children}
        </main>
      </div>
    </div>
  );
}

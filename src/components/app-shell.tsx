"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AlarmClock, Archive, Building2, Handshake, LayoutDashboard, LogOut, Menu, X } from "lucide-react";
import { cn } from "./ui";
import { api } from "./api-client";

type ShellUser = { name: string; email: string; role: "MANAGER" | "REP" };

export function AppShell({ user, alertCount, children }: { user: ShellUser; alertCount: number; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isManager = user.role === "MANAGER";

  const nav = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard, match: (p: string) => p === "/" },
    { href: "/deals", label: isManager ? "All deals" : "My deals", icon: Handshake, match: (p: string) => p.startsWith("/deals") },
    { href: "/companies", label: "Companies", icon: Building2, match: (p: string) => p.startsWith("/companies") && !p.startsWith("/companies/archived") },
    { href: "/alerts", label: "Overdue alerts", icon: AlarmClock, match: (p: string) => p.startsWith("/alerts"), badge: alertCount },
    // Shown only to managers for convenience; the server rejects reps regardless.
    ...(isManager ? [{ href: "/companies/archived", label: "Archived companies", icon: Archive, match: (p: string) => p.startsWith("/companies/archived") }] : []),
  ];

  async function logout() {
    await api("/api/auth/logout", { body: {} }).catch(() => undefined);
    window.location.href = "/login";
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2.5 px-5">
        <div className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white">P</div>
        <span className="font-semibold tracking-tight">Pipeline CRM</span>
      </div>
      <nav className="flex-1 space-y-0.5 px-3 py-2">
        {nav.map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{item.label}</span>
              {item.badge ? (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] leading-none font-semibold text-white tabular" aria-label={`${item.badge} overdue`}>
                  {item.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-slate-200 p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">
            {user.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{user.name}</div>
            <div className="truncate text-xs text-slate-500">{isManager ? "Sales manager" : "Sales rep"}</div>
          </div>
          <button onClick={logout} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900" title="Sign out" aria-label="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-slate-200 bg-white lg:block">{sidebar}</aside>

      {/* Mobile top bar + drawer */}
      <div className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
        <button onClick={() => setOpen(true)} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100" aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <span className="font-semibold">Pipeline CRM</span>
        <Link href="/alerts" className="relative rounded-md p-1.5 text-slate-600" aria-label="Overdue alerts">
          <AlarmClock className="h-5 w-5" />
          {alertCount > 0 && <span className="absolute -top-0.5 -right-0.5 rounded-full bg-rose-600 px-1 text-[10px] font-semibold text-white">{alertCount}</span>}
        </Link>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-white shadow-xl">
            <button onClick={() => setOpen(false)} className="absolute top-4 right-3 rounded-md p-1.5 text-slate-500" aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <main className="lg:pl-60">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </main>
    </div>
  );
}

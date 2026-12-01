"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AlarmClock, Archive, Building2, Handshake, LayoutDashboard, LogOut, Menu, ShieldCheck, X } from "lucide-react";
import { Avatar, cn } from "./ui";
import { api } from "./api-client";

type ShellUser = { name: string; email: string; role: "MANAGER" | "REP" };
type NavItem = { href: string; label: string; icon: typeof LayoutDashboard; match: (p: string) => boolean; badge?: number };

export function AppShell({ user, alertCount, children }: { user: ShellUser; alertCount: number; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isManager = user.role === "MANAGER";

  const sections: { title: string; items: NavItem[] }[] = [
    {
      title: "Pipeline",
      items: [
        { href: "/", label: "Dashboard", icon: LayoutDashboard, match: (p) => p === "/" },
        { href: "/deals", label: isManager ? "All deals" : "My deals", icon: Handshake, match: (p) => p.startsWith("/deals") },
        { href: "/companies", label: "Companies", icon: Building2, match: (p) => p.startsWith("/companies") && !p.startsWith("/companies/archived") },
      ],
    },
    {
      title: "Needs attention",
      items: [{ href: "/alerts", label: "Overdue deals", icon: AlarmClock, match: (p) => p.startsWith("/alerts"), badge: alertCount }],
    },
    // Shown only to managers for convenience; the server rejects reps regardless.
    ...(isManager
      ? [{ title: "Manager", items: [{ href: "/companies/archived", label: "Archived companies", icon: Archive, match: (p: string) => p.startsWith("/companies/archived") }] }]
      : []),
  ];

  async function logout() {
    await api("/api/auth/logout", { body: {} }).catch(() => undefined);
    window.location.href = "/login";
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link href="/" className="flex h-14 items-center gap-2.5 px-4" onClick={() => setOpen(false)}>
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-b from-brand-500 to-brand-700 text-[13px] font-bold text-white shadow-sm">P</span>
        <span className="text-[15px] font-semibold tracking-tight">Pipeline</span>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">CRM</span>
      </Link>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
        {sections.map((section) => (
          <div key={section.title}>
            <div className="mb-1 px-2 text-[11px] font-medium tracking-wide text-slate-400 uppercase">{section.title}</div>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const active = item.match(pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "group flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] font-medium transition-colors",
                      active ? "bg-white text-slate-900 shadow-[0_1px_2px_rgba(16,24,40,0.06)] ring-1 ring-slate-200/80" : "text-slate-600 hover:bg-slate-200/50 hover:text-slate-900",
                    )}
                  >
                    <item.icon className={cn("h-4 w-4 shrink-0", active ? "text-brand-600" : "text-slate-400 group-hover:text-slate-600")} />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge ? (
                      <span className="min-w-5 rounded-full bg-rose-500 px-1.5 text-center text-[11px] leading-5 font-semibold text-white tabular" aria-label={`${item.badge} overdue`}>
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Who am I and what can I see: the role rules (goal 1) in one sentence. */}
      <div className="mx-3 mb-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-brand-600" /> Your access
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          {isManager
            ? "Sales manager: sees every company and deal, can reassign, reopen, archive and run bulk actions."
            : "Sales rep: sees only the deals you own or collaborate on, and their companies."}
        </p>
      </div>
      <div className="flex items-center gap-2.5 border-t border-slate-200 px-4 py-3">
        <Avatar name={user.name} size="md" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium">{user.name}</div>
          <div className="truncate text-xs text-slate-500">{isManager ? "Sales manager" : "Sales rep"}</div>
        </div>
        <button onClick={logout} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-900" title="Sign out" aria-label="Sign out">
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-slate-200/80 bg-[#f3f4f7] lg:block">{sidebar}</aside>

      {/* Mobile / tablet top bar + drawer */}
      <div className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100" aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <span className="flex items-center gap-2 font-semibold">
          <span className="grid h-6 w-6 place-items-center rounded-md bg-brand-600 text-xs font-bold text-white">P</span> Pipeline
        </span>
        <Link href="/alerts" className="relative rounded-md p-1.5 text-slate-600" aria-label="Overdue deals">
          <AlarmClock className="h-5 w-5" />
          {alertCount > 0 && <span className="absolute -top-0.5 -right-0.5 rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">{alertCount}</span>}
        </Link>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-[1px]" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-[#f3f4f7] shadow-xl">
            <button onClick={() => setOpen(false)} className="absolute top-3.5 right-3 rounded-md p-1.5 text-slate-500" aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <main className="lg:pl-60">
        <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">{children}</div>
      </main>
    </div>
  );
}

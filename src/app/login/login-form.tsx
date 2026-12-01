"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Avatar, Button, ErrorBanner, Field } from "@/components/ui";
import { api } from "@/components/api-client";

/**
 * Demo shortcuts: shown only when NEXT_PUBLIC_DEMO_PASSWORD is set (the public
 * demo deployment), so a reviewer can try each role in one click. These are the
 * same seeded accounts listed in SUBMISSION.md; a real deployment leaves it unset.
 */
const DEMO_PASSWORD = process.env.NEXT_PUBLIC_DEMO_PASSWORD;
const DEMO_ACCOUNTS = [
  { name: "Meera Kapoor", role: "Sales manager", hint: "Sees everything, bulk actions", email: "manager@crm.example" },
  { name: "Ravi Sharma", role: "Sales rep", hint: "Sees only the deals they own or collaborate on", email: "ravi@crm.example" },
  { name: "Asha Nair", role: "Sales rep", hint: "Collaborates on Ravi's deals", email: "asha@crm.example" },
  { name: "Kiran Patel", role: "Sales rep", hint: "Sees only the deals they own or collaborate on", email: "kiran@crm.example" },
];

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  async function signIn(email: unknown, password: unknown, key: string) {
    setPending(key);
    setError(null);
    try {
      await api("/api/auth/login", { body: { email, password } });
      window.location.href = "/";
    } catch (err) {
      setError((err as Error).message);
      setPending(null);
    }
  }

  return (
    <div className="mt-8 space-y-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          signIn(form.get("email"), form.get("password"), "form");
        }}
        className="space-y-4"
      >
        <ErrorBanner message={error} />
        <Field label="Email" htmlFor="email">
          <input id="email" name="email" type="email" autoComplete="username" required className="input" placeholder="you@company.in" />
        </Field>
        <Field label="Password" htmlFor="password">
          <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
        </Field>
        <Button type="submit" variant="primary" className="w-full" disabled={pending !== null}>
          {pending === "form" ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      {DEMO_PASSWORD && (
        <div>
          <div className="mb-3 flex items-center gap-3 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
            <span className="h-px flex-1 bg-slate-200" /> Or try a demo account <span className="h-px flex-1 bg-slate-200" />
          </div>
          <ul className="space-y-1.5">
            {DEMO_ACCOUNTS.map((a) => (
              <li key={a.email}>
                <button
                  type="button"
                  disabled={pending !== null}
                  onClick={() => signIn(a.email, DEMO_PASSWORD, a.email)}
                  className="group flex w-full items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-left transition-colors hover:border-brand-200 hover:bg-brand-50/50 disabled:opacity-60"
                >
                  <Avatar name={a.name} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-slate-900">
                      {a.name} <span className="font-normal text-slate-500">· {a.role}</span>
                    </span>
                    <span className="block truncate text-xs text-slate-500">{a.hint}</span>
                  </span>
                  <span className="text-xs text-slate-400 group-hover:text-brand-600">
                    {pending === a.email ? "Signing in…" : <ArrowRight className="h-4 w-4" />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

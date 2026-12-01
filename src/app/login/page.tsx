import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white">P</div>
            <span className="text-lg font-semibold tracking-tight">Pipeline CRM</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-1 text-sm text-slate-500">Use your work email and password.</p>
          <LoginForm />
          <p className="mt-6 text-xs text-slate-500">
            Demo accounts are listed in <code className="rounded bg-slate-100 px-1 py-0.5">SUBMISSION.md</code>. There is no public sign-up: accounts are created by the team.
          </p>
        </div>
      </section>
      <section className="hidden bg-slate-900 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="text-sm font-medium text-slate-400">Sales pipeline</div>
        <div className="max-w-md">
          <p className="text-2xl leading-snug font-medium text-white">
            One pipeline, one set of stages, and a history nobody can quietly rewrite.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-slate-300">
            <li>• Deals move New → Qualified → Proposal → Negotiation → Won / Lost, one step at a time.</li>
            <li>• Weighted pipeline value, computed from real deals, always current.</li>
            <li>• Overdue deals surface on their own.</li>
          </ul>
        </div>
        <div className="text-xs text-slate-500">Amounts in INR · Dates in IST</div>
      </section>
    </main>
  );
}

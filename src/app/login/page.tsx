import type { Metadata } from "next";
import { CircleCheck, Lock, TrendingUp } from "lucide-react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[1fr_1.1fr]">
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[380px]">
          <div className="mb-10 flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-b from-brand-500 to-brand-700 text-sm font-bold text-white shadow-sm">P</span>
            <span className="text-[17px] font-semibold tracking-tight">Pipeline</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">CRM</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
          <p className="mt-1 text-[13px] text-slate-500">Sign in with your work email. Accounts are created by the team; there's no public sign-up.</p>
          <LoginForm />
        </div>
      </section>
      <section className="relative hidden overflow-hidden bg-slate-950 lg:flex lg:flex-col lg:justify-center lg:px-16">
        <div className="pointer-events-none absolute -top-40 -right-40 h-[480px] w-[480px] rounded-full bg-brand-600/30 blur-3xl" />
        <div className="relative max-w-md">
          <p className="text-[13px] font-medium text-brand-200">Sales CRM</p>
          <h2 className="mt-2 text-[28px] leading-snug font-semibold tracking-tight text-white">One place for every deal, with rules nobody can quietly bend.</h2>
          <ul className="mt-10 space-y-5">
            <Feature icon={<TrendingUp className="h-4 w-4" />} title="Know what the pipeline is worth" text="Each deal's value × its chance of winning, added up live." />
            <Feature icon={<CircleCheck className="h-4 w-4" />} title="A clear path for every deal" text="New → Qualified → Proposal → Negotiation → Won or Lost, one step at a time." />
            <Feature icon={<Lock className="h-4 w-4" />} title="History you can trust" text="Every change is logged with who and when, and can't be edited later." />
          </ul>
        </div>
      </section>
    </main>
  );
}

function Feature({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <li className="flex gap-3.5">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10 text-brand-200 ring-1 ring-white/10">{icon}</span>
      <div>
        <div className="text-[14px] font-medium text-white">{title}</div>
        <div className="mt-0.5 text-[13px] text-slate-400">{text}</div>
      </div>
    </li>
  );
}

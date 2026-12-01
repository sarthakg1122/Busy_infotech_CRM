"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, ErrorBanner, Field, LinkButton } from "../ui";
import { api } from "../api-client";

export function DealForm({ companies, reps, isManager, defaultCompanyId }: { companies: { id: string; name: string }[]; reps: { id: string; name: string }[]; isManager: boolean; defaultCompanyId?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body: Record<string, unknown> = { companyId: f.get("companyId"), title: f.get("title"), value: f.get("value"), expectedCloseDate: f.get("expectedCloseDate") };
    if (isManager) body.ownerId = f.get("ownerId");
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ id: string }>("/api/deals", { body });
      router.push(`/deals/${res.id}`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Card className="max-w-2xl">
      <form onSubmit={submit} className="space-y-5 p-6">
        <ErrorBanner message={error} />
        <Field label="Company" htmlFor="companyId" hint={companies.length === 0 ? "You need a company first." : undefined}>
          <select id="companyId" name="companyId" required defaultValue={defaultCompanyId ?? ""} className="input">
            <option value="" disabled>Choose a company…</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Deal title" htmlFor="title"><input id="title" name="title" required maxLength={200} className="input" placeholder="e.g. Annual support contract" /></Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Value (₹)" htmlFor="value" hint="Exact amount, up to 2 decimals.">
            <input id="value" name="value" required inputMode="decimal" className="input tabular" placeholder="500000" />
          </Field>
          <Field label="Expected close date" htmlFor="expectedCloseDate"><input id="expectedCloseDate" name="expectedCloseDate" type="date" required className="input" /></Field>
        </div>
        {isManager ? (
          <Field label="Owning sales rep" htmlFor="ownerId">
            <select id="ownerId" name="ownerId" required defaultValue="" className="input">
              <option value="" disabled>Choose a rep…</option>
              {reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </Field>
        ) : (
          <p className="text-sm text-slate-500">You will own this deal. New deals start in the <b>New</b> stage.</p>
        )}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-5">
          <LinkButton href="/deals">Cancel</LinkButton>
          <Button type="submit" variant="primary" disabled={busy}>{busy ? "Creating…" : "Create deal"}</Button>
        </div>
      </form>
    </Card>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, ErrorBanner, Field, LinkButton } from "../ui";
import { api } from "../api-client";

type Initial = { id?: string; name: string; industry: string; website: string | null; ownerId: string };

export function CompanyForm({ initial, reps, canChooseOwner }: { initial: Initial; reps: { id: string; name: string }[]; canChooseOwner: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const editing = Boolean(initial.id);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body: Record<string, unknown> = { name: f.get("name"), industry: f.get("industry"), website: f.get("website") };
    if (canChooseOwner) body.ownerId = f.get("ownerId");
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ id: string }>(editing ? `/api/companies/${initial.id}` : "/api/companies", { method: editing ? "PATCH" : "POST", body });
      router.push(`/companies/${res.id}`);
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
        <Field label="Company name" htmlFor="name"><input id="name" name="name" required maxLength={200} defaultValue={initial.name} className="input" /></Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Industry" htmlFor="industry"><input id="industry" name="industry" required maxLength={100} defaultValue={initial.industry} className="input" placeholder="e.g. Manufacturing" /></Field>
          <Field label="Website" htmlFor="website" hint="Optional. https:// is added if missing."><input id="website" name="website" maxLength={300} defaultValue={initial.website ?? ""} className="input" placeholder="example.com" /></Field>
        </div>
        {canChooseOwner ? (
          <Field label="Owning sales rep" htmlFor="ownerId">
            <select id="ownerId" name="ownerId" required defaultValue={initial.ownerId} className="input">
              <option value="" disabled>Choose a rep…</option>
              {reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </Field>
        ) : (
          <p className="text-sm text-slate-500">{editing ? "Only a sales manager can change the owner." : "You will own this company."}</p>
        )}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-5">
          <LinkButton href={editing ? `/companies/${initial.id}` : "/companies"}>Cancel</LinkButton>
          <Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Create company"}</Button>
        </div>
      </form>
    </Card>
  );
}

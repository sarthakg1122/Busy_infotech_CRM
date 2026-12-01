"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, CardHeader, ErrorBanner } from "../ui";
import { api } from "../api-client";

export function OwnerPanel({ dealId, owner, canReassign, reps }: { dealId: string; owner: { id: string; name: string }; canReassign: boolean; reps: { id: string; name: string }[] }) {
  const router = useRouter();
  const [ownerId, setOwnerId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function reassign() {
    const name = reps.find((r) => r.id === ownerId)?.name;
    if (!ownerId || !window.confirm(`Reassign this deal from ${owner.name} to ${name}?`)) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/deals/${dealId}/owner`, { body: { ownerId } });
      setOwnerId("");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Owner" />
      <div className="space-y-3 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <Avatar name={owner.name} />
          <span className="text-sm font-medium">{owner.name}</span>
        </div>
        {canReassign && (
          <>
            <ErrorBanner message={error} />
            <div className="flex gap-2">
              <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="input py-1.5" aria-label="New owner">
                <option value="">Reassign to…</option>
                {reps.filter((r) => r.id !== owner.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              <Button size="sm" variant="primary" disabled={!ownerId || busy} onClick={reassign}>Reassign</Button>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

export function Avatar({ name }: { name: string }) {
  return (
    <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-200 text-[11px] font-semibold text-slate-700">
      {name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
    </div>
  );
}

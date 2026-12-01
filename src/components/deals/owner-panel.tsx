"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar, Button, Card, CardHeader, ErrorBanner, InfoNote } from "../ui";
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
      <CardHeader title="Owner" subtitle="Every deal has exactly one owner." />
      <div className="space-y-3 px-5 pb-4">
        <div className="flex items-center gap-2.5">
          <Avatar name={owner.name} size="md" />
          <span className="text-[13px] font-medium">{owner.name}</span>
        </div>
        {canReassign ? (
          <>
            <ErrorBanner message={error} />
            <div className="flex gap-2">
              <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="input h-8" aria-label="New owner">
                <option value="">Reassign to…</option>
                {reps.filter((r) => r.id !== owner.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              <Button size="sm" variant="secondary" className="h-8" disabled={!ownerId || busy} onClick={reassign}>Reassign</Button>
            </div>
          </>
        ) : (
          <InfoNote>Only a sales manager can reassign a deal.</InfoNote>
        )}
      </div>
    </Card>
  );
}

export { Avatar };

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { UserMinus, UserPlus } from "lucide-react";
import { Button, Card, CardHeader, ErrorBanner } from "../ui";
import { api } from "../api-client";
import { Avatar } from "./owner-panel";

type Collaborator = { id: string; name: string; addedBy: string; addedAt: string };

export function CollaboratorsPanel({ dealId, ownerId, collaborators, canManage, reps }: { dealId: string; ownerId: string; collaborators: Collaborator[]; canManage: boolean; reps: { id: string; name: string }[] }) {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const candidates = reps.filter((r) => r.id !== ownerId && !collaborators.some((c) => c.id === r.id));

  async function call(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setUserId("");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Collaborators" subtitle="Can view and update this deal" />
      <div className="space-y-3 px-5 py-4">
        {collaborators.length === 0 ? (
          <p className="text-sm text-slate-500">No collaborators yet.</p>
        ) : (
          <ul className="space-y-2">
            {collaborators.map((c) => (
              <li key={c.id} className="flex items-center gap-2.5">
                <Avatar name={c.name} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{c.name}</div>
                  <div className="truncate text-xs text-slate-500">added by {c.addedBy}</div>
                </div>
                {canManage && (
                  <button
                    disabled={busy}
                    onClick={() => window.confirm(`Remove ${c.name} from this deal?`) && call(() => api(`/api/deals/${dealId}/collaborators/${c.id}`, { method: "DELETE" }))}
                    className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`Remove ${c.name}`}
                    title="Remove collaborator"
                  >
                    <UserMinus className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {canManage && (
          <>
            <ErrorBanner message={error} />
            <div className="flex gap-2">
              <select value={userId} onChange={(e) => setUserId(e.target.value)} className="input py-1.5" aria-label="Add collaborator">
                <option value="">{candidates.length ? "Add a sales rep…" : "No one else to add"}</option>
                {candidates.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              <Button size="sm" variant="secondary" disabled={!userId || busy} onClick={() => call(() => api(`/api/deals/${dealId}/collaborators`, { body: { userId } }))}>
                <UserPlus className="h-4 w-4" /> Add
              </Button>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

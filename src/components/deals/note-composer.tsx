"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ErrorBanner } from "../ui";
import { api } from "../api-client";

export function NoteComposer({ dealId }: { dealId: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/api/deals/${dealId}/notes`, { body: { note } });
      setNote("");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <ErrorBanner message={error} />
      <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={2000} className="input" placeholder="Write a note: call summary, next step, why it slipped…" aria-label="Note" />
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-400">Notes become part of the permanent history.</span>
        <Button type="submit" size="sm" variant="primary" disabled={busy || note.trim() === ""}>{busy ? "Adding…" : "Add note"}</Button>
      </div>
    </form>
  );
}

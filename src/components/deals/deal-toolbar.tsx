"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button, ErrorBanner, Field } from "../ui";
import { Modal } from "../modal";
import { api } from "../api-client";

export function DealToolbar({ deal, canEdit, canDelete }: { deal: { id: string; title: string; value: string; expectedCloseDate: string }; canEdit: boolean; canDelete: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api(`/api/deals/${deal.id}`, { method: "PATCH", body: { title: f.get("title"), value: f.get("value"), expectedCloseDate: f.get("expectedCloseDate") } });
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete "${deal.title}"? It disappears from lists and reports; its history is kept.`)) return;
    try {
      await api(`/api/deals/${deal.id}`, { method: "DELETE" });
      router.push("/deals");
      router.refresh();
    } catch (err) {
      window.alert((err as Error).message);
    }
  }

  return (
    <>
      {canEdit && <Button onClick={() => setOpen(true)}><Pencil className="h-4 w-4" /> Edit</Button>}
      {canDelete && <Button variant="danger" onClick={remove}><Trash2 className="h-4 w-4" /> Delete</Button>}
      <Modal open={open} onClose={() => setOpen(false)} title="Edit deal" description="Changes are recorded in the deal's history.">
        <form onSubmit={save} className="space-y-4">
          <ErrorBanner message={error} />
          <Field label="Title" htmlFor="title"><input id="title" name="title" defaultValue={deal.title} required maxLength={200} className="input" /></Field>
          <Field label="Value (₹)" htmlFor="value" hint="Exact amount, up to 2 decimal places.">
            <input id="value" name="value" defaultValue={deal.value} required inputMode="decimal" className="input tabular" />
          </Field>
          <Field label="Expected close date" htmlFor="expectedCloseDate" hint="Changing the date re-arms the overdue alert for the new date.">
            <input id="expectedCloseDate" name="expectedCloseDate" type="date" defaultValue={deal.expectedCloseDate} required className="input" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

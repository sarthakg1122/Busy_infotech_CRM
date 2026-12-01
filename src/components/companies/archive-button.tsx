"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, ArchiveRestore } from "lucide-react";
import { Button } from "../ui";
import { api } from "../api-client";

export function ArchiveButton({ companyId, archived }: { companyId: string; archived: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function go() {
    const msg = archived ? "Restore this company to the active list?" : "Archive this company? It will be hidden from lists. Its deals are kept.";
    if (!window.confirm(msg)) return;
    setBusy(true);
    try {
      await api(`/api/companies/${companyId}/${archived ? "restore" : "archive"}`, { body: {} });
      router.refresh();
    } catch (e) {
      window.alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button onClick={go} disabled={busy}>
      {archived ? <><ArchiveRestore className="h-4 w-4" /> Restore</> : <><Archive className="h-4 w-4" /> Archive</>}
    </Button>
  );
}

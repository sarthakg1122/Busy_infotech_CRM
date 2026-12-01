"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BellOff } from "lucide-react";
import { Button } from "../ui";
import { api } from "../api-client";

export function DismissAlertButton({ dealId, size = "md" }: { dealId: string; size?: "sm" | "md" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size={size}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await api(`/api/deals/${dealId}/alert-dismissal`, { body: {} });
          router.refresh();
        } catch (e) {
          window.alert((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <BellOff className="h-4 w-4" /> Dismiss alert
    </Button>
  );
}

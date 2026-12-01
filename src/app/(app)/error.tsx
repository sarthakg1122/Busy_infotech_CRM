"use client";

import { AlertTriangle } from "lucide-react";
import { Button, Card, EmptyState } from "@/components/ui";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card>
      <EmptyState
        icon={<AlertTriangle className="h-5 w-5" />}
        title="This page could not load"
        description="Something went wrong on our side. Try again; if it keeps happening, the database may be waking up (free tier) — wait a few seconds."
        action={<Button variant="primary" onClick={reset}>Try again</Button>}
      />
    </Card>
  );
}

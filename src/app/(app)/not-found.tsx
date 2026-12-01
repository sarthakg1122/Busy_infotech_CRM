import { SearchX } from "lucide-react";
import { Card, EmptyState, LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <Card>
      <EmptyState
        icon={<SearchX className="h-5 w-5" />}
        title="Not found"
        description="It doesn't exist, or you don't have access to it."
        action={<LinkButton href="/deals">Back to deals</LinkButton>}
      />
    </Card>
  );
}

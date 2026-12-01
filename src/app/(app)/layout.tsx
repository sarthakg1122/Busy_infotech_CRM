import { requirePageUser } from "@/server/auth/current-user";
import { countActiveAlerts } from "@/server/services/alerts";
import { AppShell } from "@/components/app-shell";

// Every page under here reads the session cookie, so never prerender statically.
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const alertCount = await countActiveAlerts(user);
  return (
    <AppShell user={{ name: user.name, email: user.email, role: user.role }} alertCount={alertCount}>
      {children}
    </AppShell>
  );
}

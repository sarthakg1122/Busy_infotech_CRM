import type { Metadata } from "next";
import { requirePageUser } from "@/server/auth/current-user";
import { companyOptionsForNewDeal } from "@/server/services/companies";
import { listActiveReps } from "@/server/services/users";
import { PageHeader } from "@/components/ui";
import { DealForm } from "@/components/deals/deal-form";

export const metadata: Metadata = { title: "New deal" };

export default async function NewDealPage({ searchParams }: { searchParams: Promise<{ companyId?: string }> }) {
  const user = await requirePageUser();
  const [companies, reps] = await Promise.all([companyOptionsForNewDeal(user), listActiveReps(user)]);
  const { companyId } = await searchParams;
  return (
    <>
      <PageHeader title="New deal" />
      <DealForm companies={companies} reps={reps} isManager={user.role === "MANAGER"} defaultCompanyId={companies.some((c) => c.id === companyId) ? companyId : undefined} />
    </>
  );
}

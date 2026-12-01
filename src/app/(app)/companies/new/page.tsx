import type { Metadata } from "next";
import { requirePageUser } from "@/server/auth/current-user";
import { listActiveReps } from "@/server/services/users";
import { PageHeader } from "@/components/ui";
import { CompanyForm } from "@/components/companies/company-form";

export const metadata: Metadata = { title: "New company" };

export default async function NewCompanyPage() {
  const user = await requirePageUser();
  const reps = await listActiveReps(user);
  const isManager = user.role === "MANAGER";
  return (
    <>
      <PageHeader title="New company" />
      <CompanyForm initial={{ name: "", industry: "", website: null, ownerId: isManager ? "" : user.id }} reps={reps} canChooseOwner={isManager} />
    </>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePageUser } from "@/server/auth/current-user";
import { getCompany } from "@/server/services/companies";
import { listActiveReps } from "@/server/services/users";
import { AppError } from "@/server/errors";
import { ErrorBanner, PageHeader } from "@/components/ui";
import { CompanyForm } from "@/components/companies/company-form";

export const metadata: Metadata = { title: "Edit company" };

export default async function EditCompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageUser();
  let c;
  try {
    c = await getCompany(user, id);
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }
  if (!c.permissions.canEdit) {
    return (<><PageHeader title={`Edit ${c.name}`} /><ErrorBanner message="Only the company's owner or a sales manager can edit it." /></>);
  }
  const reps = await listActiveReps(user);
  return (
    <>
      <PageHeader title={`Edit ${c.name}`} />
      <CompanyForm initial={{ id: c.id, name: c.name, industry: c.industry, website: c.website, ownerId: c.owner.id }} reps={reps} canChooseOwner={user.role === "MANAGER"} />
    </>
  );
}

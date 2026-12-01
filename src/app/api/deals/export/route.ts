import { apiRoute } from "@/server/http";
import { exportPipelineCsv } from "@/server/services/export";
import { businessDate } from "@/domain/business-time";

export const GET = apiRoute(async ({ user }) => {
  const csv = await exportPipelineCsv(user);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="open-pipeline-${businessDate(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});

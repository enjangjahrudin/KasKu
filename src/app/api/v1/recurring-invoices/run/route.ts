import { appConfig } from "@/server/config/env";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { runDueRecurringInvoices } from "@/server/modules/recurring/service";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const cronHeader = req.headers.get("x-cron-secret")?.trim();
    if (cronHeader && appConfig.cronSecret && cronHeader === appConfig.cronSecret) {
      const result = await runDueRecurringInvoices();
      return okResponse(result);
    }

    // Jika bukan cron secret, wajib user OWNER / FINANCE terautentikasi
    const ctx = await requireBusinessContext(req, "invoices:void");
    if (ctx.role !== "OWNER" && ctx.role !== "FINANCE") {
      throw new AppError("FORBIDDEN", "Hanya OWNER atau FINANCE yang dapat menjalankan jadwal.", 403);
    }
    const result = await runDueRecurringInvoices({
      businessId: ctx.business.id,
      actorUserId: ctx.user.id,
    });
    return okResponse(result);
  } catch (error) {
    return handleApiError(error);
  }
}

import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { RecurringClient } from "./RecurringClient";

export const dynamic = "force-dynamic";

export default async function RecurringInvoicesPage() {
  const { business } = await requireBusinessContext();
  const [schedules, contacts] = await Promise.all([
    prisma.recurringInvoice.findMany({
      where: { businessId: business.id },
      include: {
        contact: { select: { name: true, companyName: true } },
      },
      orderBy: [{ isActive: "desc" }, { nextRunDate: "asc" }],
    }),
    prisma.contact.findMany({
      where: {
        businessId: business.id,
        isActive: true,
        type: { in: ["CUSTOMER", "BOTH"] },
      },
      select: { id: true, name: true, companyName: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <RecurringClient
      contacts={contacts}
      initialSchedules={schedules.map((s) => ({
        id: s.id,
        title: s.title,
        frequency: s.frequency,
        nextRunDate: s.nextRunDate.toISOString().slice(0, 10),
        lastRunDate: s.lastRunDate ? s.lastRunDate.toISOString().slice(0, 10) : null,
        endDate: s.endDate ? s.endDate.toISOString().slice(0, 10) : null,
        autoIssue: s.autoIssue,
        isActive: s.isActive,
        contact: s.contact,
      }))}
    />
  );
}

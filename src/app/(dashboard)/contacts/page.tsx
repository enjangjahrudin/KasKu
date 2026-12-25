import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { ContactsClient } from "./ContactsClient";

export const dynamic = "force-dynamic";

export default async function ContactsPage() {
  const { business } = await requireBusinessContext();
  const contacts = await prisma.contact.findMany({
    where: { businessId: business.id, isActive: true },
    orderBy: { name: "asc" },
  });

  return <ContactsClient initialContacts={contacts} />;
}

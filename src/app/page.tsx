import { redirect } from "next/navigation";
import { prisma } from "@/server/db";
import { getSessionFromRequest } from "@/server/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getSessionFromRequest();
  if (!session) {
    redirect("/login");
  }

  const membership = await prisma.businessMember.findFirst({
    where: { userId: session.sub, status: "ACTIVE" },
    select: { businessId: true },
  });

  if (!membership) {
    redirect("/onboarding");
  }

  redirect("/dashboard");
}

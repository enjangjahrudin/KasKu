import { redirect } from "next/navigation";
import { getSessionFromRequest } from "@/server/lib/auth";
import { OnboardingWizard } from "./OnboardingWizard";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const session = await getSessionFromRequest();
  if (!session) {
    redirect("/login");
  }

  return <OnboardingWizard userName={session.fullName || session.email} />;
}

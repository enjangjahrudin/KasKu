import { redirect } from "next/navigation";
import { appConfig } from "@/server/config/env";
import { prisma } from "@/server/db";
import { getSessionFromRequest } from "@/server/lib/auth";
import { RegisterForm } from "./RegisterForm";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const session = await getSessionFromRequest();
  if (session) {
    redirect("/dashboard");
  }

  let isInitialSetup = false;
  try {
    isInitialSetup = (await prisma.user.count()) === 0;
  } catch {
    // Fallback
  }

  return (
    <RegisterForm
      appName={appConfig.appName}
      signupEnabled={appConfig.allowPublicSignup || isInitialSetup}
    />
  );
}

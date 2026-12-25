import { redirect } from "next/navigation";
import { appConfig } from "@/server/config/env";
import { prisma } from "@/server/db";
import { getSessionFromRequest } from "@/server/lib/auth";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const session = await getSessionFromRequest();
  if (session) {
    redirect("/dashboard");
  }

  let isInitialSetup = false;
  try {
    isInitialSetup = (await prisma.user.count()) === 0;
  } catch {
    // Biarkan halaman tetap render jika DB belum menyala saat preview
  }

  const showRegisterLink = appConfig.allowPublicSignup || isInitialSetup;

  return (
    <LoginForm
      appName={appConfig.appName}
      showRegisterLink={showRegisterLink}
      appMode={appConfig.appMode}
    />
  );
}

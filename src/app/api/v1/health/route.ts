import { NextResponse } from "next/server";
import { appConfig } from "@/server/config/env";
import { prisma } from "@/server/db";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbStatus: "ok" | "error" = "ok";
  let dbError: string | undefined;

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    dbStatus = "error";
    dbError = err instanceof Error ? err.message : "Database unreachable";
  }

  return NextResponse.json(
    {
      ok: dbStatus === "ok",
      data: {
        appName: appConfig.appName,
        appMode: appConfig.appMode,
        database: dbStatus,
        ...(dbError ? { dbError } : {}),
        timestamp: new Date().toISOString(),
      },
    },
    { status: dbStatus === "ok" ? 200 : 503 }
  );
}

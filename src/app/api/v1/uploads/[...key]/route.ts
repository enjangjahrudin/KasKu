import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { appConfig } from "@/server/config/env";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError } from "@/server/lib/errors";

export const dynamic = "force-dynamic";

const MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

export async function GET(
  req: Request,
  context: { params: Promise<{ key: string[] }> }
) {
  try {
    const { key } = await context.params;
    const ctx = await requireBusinessContext(req);
    const relPath = key.join("/");

    // Cegah akses lintas tenant maupun path traversal
    if (!key[0] || key[0] !== ctx.business.id || relPath.includes("..")) {
      throw new AppError("FORBIDDEN", "Akses file tidak diizinkan.", 403);
    }

    const fullPath = path.resolve(appConfig.localUploadDir, ...key);
    const baseDir = path.resolve(appConfig.localUploadDir);
    if (!fullPath.startsWith(baseDir)) {
      throw new AppError("FORBIDDEN", "Path file tidak valid.", 403);
    }

    const data = await fs.readFile(fullPath).catch(() => {
      throw new AppError("NOT_FOUND", "File tidak ditemukan.", 404);
    });

    const ext = path.extname(fullPath).toLowerCase();
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": MIME_MAP[ext] || "application/octet-stream",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

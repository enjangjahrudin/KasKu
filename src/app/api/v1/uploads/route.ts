import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { getStorageProvider } from "@/server/lib/storage";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);
const ALLOWED_FOLDERS = new Set(["receipts", "logos", "signatures", "payments"]);
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req);
    const formData = await req.formData();
    const file = formData.get("file");
    const folderRaw = String(formData.get("folder") || "receipts");
    const folder = (
      ALLOWED_FOLDERS.has(folderRaw) ? folderRaw : "receipts"
    ) as "receipts" | "logos" | "signatures" | "payments";

    if (!(file instanceof File)) {
      throw new AppError("FILE_REQUIRED", "File unggahan wajib disertakan.", 400);
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      throw new AppError(
        "INVALID_FILE_TYPE",
        "Format file harus JPG, PNG, WebP, atau PDF.",
        400
      );
    }
    if (file.size > MAX_SIZE_BYTES) {
      throw new AppError("FILE_TOO_LARGE", "Ukuran file maksimal 5 MB.", 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const storage = getStorageProvider();
    const saved = await storage.save({
      businessId: ctx.business.id,
      folder,
      fileName: file.name || "upload.bin",
      mimeType: file.type,
      buffer,
    });

    return okResponse(saved, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

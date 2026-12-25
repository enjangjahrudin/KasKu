import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { extractReceiptDraft } from "@/server/modules/ocr/adapter";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    await requireBusinessContext(req, "expenses:write");
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      const file = fd.get("file");
      const rawText = String(fd.get("rawText") || "");
      if (file instanceof File) {
        if (file.size > 5 * 1024 * 1024) {
          throw new AppError("FILE_TOO_LARGE", "Ukuran gambar struk maksimal 5 MB.", 400);
        }
        const buf = Buffer.from(await file.arrayBuffer());
        const draft = await extractReceiptDraft({
          imageBuffer: buf,
          mimeType: file.type || "image/jpeg",
          rawText,
        });
        return okResponse(draft);
      }
      return okResponse(await extractReceiptDraft({ rawText }));
    }

    const body = (await req.json()) as { rawText?: string };
    return okResponse(await extractReceiptDraft({ rawText: body.rawText || "" }));
  } catch (error) {
    return handleApiError(error);
  }
}

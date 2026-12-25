import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { appConfig } from "../../config/env";

export interface SaveFileInput {
  businessId: string;
  folder: "receipts" | "logos" | "signatures" | "payments";
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}

export interface StoredFile {
  storageKey: string;
  publicUrl: string;
}

export interface StorageProvider {
  save(input: SaveFileInput): Promise<StoredFile>;
  delete(storageKey: string): Promise<void>;
  getPublicUrl(storageKey: string): string;
}

class LocalStorageProvider implements StorageProvider {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
  }

  async save(input: SaveFileInput): Promise<StoredFile> {
    const ext = path.extname(input.fileName).toLowerCase().replace(/[^a-z0-9.]/g, "");
    const safeName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
    const relKey = path.posix.join(input.businessId, input.folder, safeName);
    const fullPath = path.join(this.baseDir, relKey);

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, input.buffer);

    return {
      storageKey: relKey,
      publicUrl: this.getPublicUrl(relKey),
    };
  }

  async delete(storageKey: string): Promise<void> {
    const safeKey = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, "");
    const fullPath = path.join(this.baseDir, safeKey);
    await fs.rm(fullPath, { force: true });
  }

  getPublicUrl(storageKey: string): string {
    return `/api/v1/uploads/${storageKey}`;
  }
}

let cachedProvider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (cachedProvider) return cachedProvider;
  // Phase 2: tambahkan S3StorageProvider saat STORAGE_DRIVER === "s3"
  cachedProvider = new LocalStorageProvider(appConfig.localUploadDir);
  return cachedProvider;
}

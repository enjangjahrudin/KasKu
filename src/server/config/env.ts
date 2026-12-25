export type AppMode = "single_tenant" | "saas";
export type StorageDriver = "local" | "s3";
export type PaymentGatewayMode = "MOCK" | "XENDIT" | "MIDTRANS";

function parseAppMode(value: string | undefined): AppMode {
  return value?.toLowerCase() === "saas" ? "saas" : "single_tenant";
}

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value.toLowerCase() === "true" || value === "1";
}

function parseGatewayProvider(value: string | undefined): PaymentGatewayMode {
  const upper = value?.toUpperCase();
  if (upper === "XENDIT") return "XENDIT";
  if (upper === "MIDTRANS") return "MIDTRANS";
  return "MOCK";
}

export const appConfig = {
  get appMode(): AppMode {
    return parseAppMode(process.env.APP_MODE);
  },
  get allowPublicSignup(): boolean {
    const fallback = parseAppMode(process.env.APP_MODE) === "saas";
    return parseBool(process.env.ALLOW_PUBLIC_SIGNUP, fallback);
  },
  get appName(): string {
    return process.env.APP_NAME?.trim() || "Kasku";
  },
  get appPrimaryColor(): string {
    const color = process.env.APP_PRIMARY_COLOR?.trim() || "#0F766E";
    return /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#0F766E";
  },
  get storageDriver(): StorageDriver {
    return process.env.STORAGE_DRIVER === "s3" ? "s3" : "local";
  },
  get localUploadDir(): string {
    return process.env.LOCAL_UPLOAD_DIR?.trim() || "./uploads";
  },
  get paymentGatewayProvider(): PaymentGatewayMode {
    return parseGatewayProvider(process.env.PAYMENT_GATEWAY_PROVIDER);
  },
  get xenditSecretKey(): string {
    return process.env.XENDIT_SECRET_KEY?.trim() || "";
  },
  get xenditWebhookToken(): string {
    return process.env.XENDIT_WEBHOOK_TOKEN?.trim() || "";
  },
  get midtransServerKey(): string {
    return process.env.MIDTRANS_SERVER_KEY?.trim() || "";
  },
  get midtransIsProduction(): boolean {
    return parseBool(process.env.MIDTRANS_IS_PRODUCTION, false);
  },
  get cronSecret(): string {
    return process.env.CRON_SECRET?.trim() || "";
  },
  get emeteraiProvider(): "MOCK" | "PERURI" {
    return process.env.EMETERAI_PROVIDER?.toUpperCase() === "PERURI"
      ? "PERURI"
      : "MOCK";
  },
  get peruriApiUrl(): string {
    return process.env.PERURI_API_URL?.trim() || "";
  },
  get peruriApiKey(): string {
    return process.env.PERURI_API_KEY?.trim() || "";
  },
  get geminiApiKey(): string {
    return process.env.GEMINI_API_KEY?.trim() || "";
  },
  get authSecret(): string {
    const secret = process.env.AUTH_SECRET?.trim();
    if (secret && secret.length >= 16) return secret;
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "AUTH_SECRET wajib diatur minimal 16 karakter pada environment produksi."
      );
    }
    return "dev-only-kasku-secret-change-in-production-32";
  },
};

export function getPublicAppConfig() {
  return {
    appMode: appConfig.appMode,
    allowPublicSignup: appConfig.allowPublicSignup,
    appName: appConfig.appName,
    appPrimaryColor: appConfig.appPrimaryColor,
    paymentGatewayProvider: appConfig.paymentGatewayProvider,
  };
}

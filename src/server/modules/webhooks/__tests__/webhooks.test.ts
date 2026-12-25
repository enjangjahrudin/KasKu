import { describe, expect, it } from "vitest";
import { isWithinPlanLimit } from "@/shared/constants/plans";
import {
  generateApiKey,
  hashApiKey,
  signWebhookPayload,
  verifyWebhookPayload,
} from "../dispatcher";

describe("API keys, outbound webhook signatures, and SaaS plan limits", () => {
  it("generates hashed ksk_live_ API keys without storing plaintext", () => {
    const { rawKey, keyPrefix, keyHash } = generateApiKey();
    expect(rawKey.startsWith("ksk_live_")).toBe(true);
    expect(keyPrefix).toBe(rawKey.slice(0, 14));
    expect(keyHash).toBe(hashApiKey(rawKey));
    expect(keyHash).not.toBe(rawKey);
  });

  it("signs and verifies outbound webhook payloads with HMAC-SHA256", () => {
    const payload = JSON.stringify({ event: "invoice.issued", total: "500000.00" });
    const secret = "whsec_test_12345";
    const sig = signWebhookPayload(payload, secret);

    expect(verifyWebhookPayload(payload, secret, sig)).toBe(true);
    expect(verifyWebhookPayload(payload, secret, "bad-sig")).toBe(false);
    expect(verifyWebhookPayload(payload, "wrong-secret", sig)).toBe(false);
  });

  it("always allows unlimited features in single_tenant mode and enforces limits in saas FREE plan", () => {
    expect(
      isWithinPlanLimit({
        appMode: "single_tenant",
        planCode: "FREE",
        resource: "apiAccess",
      }).allowed
    ).toBe(true);

    expect(
      isWithinPlanLimit({
        appMode: "saas",
        planCode: "FREE",
        resource: "apiAccess",
      }).allowed
    ).toBe(false);

    expect(
      isWithinPlanLimit({
        appMode: "saas",
        planCode: "FREE",
        resource: "invoicesPerMonth",
        currentCount: 30,
      }).allowed
    ).toBe(false);

    expect(
      isWithinPlanLimit({
        appMode: "saas",
        planCode: "PRO",
        resource: "apiAccess",
      }).allowed
    ).toBe(true);
  });
});

import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  signMockWebhook,
  verifyMidtransSignature,
  verifyMockSignature,
  verifyXenditWebhook,
} from "../adapter";

describe("payment gateway webhook signature verification", () => {
  it("verifies Xendit callback token securely", () => {
    expect(verifyXenditWebhook("secret-token-123", "secret-token-123")).toBe(true);
    expect(verifyXenditWebhook("wrong-token", "secret-token-123")).toBe(false);
    expect(verifyXenditWebhook(null, "secret-token-123")).toBe(false);
  });

  it("verifies Midtrans SHA-512 signature", () => {
    const orderId = "kasku-order-1";
    const statusCode = "200";
    const grossAmount = "5500000.00";
    const serverKey = "SB-Mid-server-TESTKEY";
    const validSig = crypto
      .createHash("sha512")
      .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
      .digest("hex");

    expect(
      verifyMidtransSignature({
        orderId,
        statusCode,
        grossAmount,
        signatureKey: validSig,
        serverKey,
      })
    ).toBe(true);

    expect(
      verifyMidtransSignature({
        orderId,
        statusCode,
        grossAmount,
        signatureKey: "bad-sig",
        serverKey,
      })
    ).toBe(false);
  });

  it("verifies Mock HMAC-SHA256 webhook signature", () => {
    const externalId = "kasku-mock-001";
    const secret = "test-secret-key-123456";
    const sig = signMockWebhook(externalId, secret);
    expect(verifyMockSignature(sig, externalId, secret)).toBe(true);
    expect(verifyMockSignature("invalid", externalId, secret)).toBe(false);
  });
});

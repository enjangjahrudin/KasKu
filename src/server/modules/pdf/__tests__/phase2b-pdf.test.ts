import { describe, expect, it } from "vitest";
import {
  generateDeliveryNotePdf,
  generatePurchaseOrderPdf,
} from "../generator";

describe("Phase 2B PDF generators", () => {
  it("generates a valid Purchase Order PDF", async () => {
    const bytes = await generatePurchaseOrderPdf(
      {
        poNo: "PO/2026/12/0001",
        status: "SENT",
        orderDate: "2026-12-25",
        expectedDate: "2026-12-30",
        subtotal: "1000000.00",
        taxAmount: "110000.00",
        totalAmount: "1110000.00",
        notes: "Kirim ke gudang utama.",
        supplier: {
          name: "Pak Hendra",
          companyName: "CV Sumber Makmur",
          address: "Surabaya",
          phone: "62811111111",
        },
        items: [
          {
            itemName: "Kertas A4 Rim",
            quantity: "20",
            unit: "rim",
            unitPrice: "50000.00",
            lineTotal: "1000000.00",
          },
        ],
      },
      { name: "Toko Kasku", brandColor: "#0F766E" }
    );
    expect(bytes.length).toBeGreaterThan(500);
    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
  });

  it("generates a valid Surat Jalan (Delivery Note) PDF", async () => {
    const bytes = await generateDeliveryNotePdf(
      {
        deliveryNo: "SJ/2026/12/0001",
        deliveryDate: "2026-12-25",
        invoiceNo: "INV/2026/12/0001",
        driverName: "Agus",
        vehicleNo: "B 1234 XYZ",
        shippingAddress: "Jl. Sudirman No. 1, Jakarta",
        recipient: { name: "Budi", companyName: "PT Nusantara" },
        items: [
          { itemName: "Kertas A4 Rim", quantity: "10", unit: "rim", notes: "Dus tersegel" },
        ],
      },
      { name: "Toko Kasku", brandColor: "#0F766E" }
    );
    expect(bytes.length).toBeGreaterThan(500);
    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
  });
});
